"""API REST du module Ménage (calendrier, familles, affectations, import .ods)."""

from datetime import datetime

from django.core.exceptions import ValidationError
from django.db import IntegrityError

from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from cleaning.models import (
    CleaningCampaign,
    CleaningSlot,
    CleaningSlotType,
    Family,
    FamilyCleaningAssignment,
)
from cleaning.services import (
    InvalidOdsFile,
    assign_family,
    import_slots_from_ods,
    unassign,
)
from rest_api.cleaning_serializers import (
    CleaningCampaignSerializer,
    CleaningSlotSerializer,
    CleaningSlotTypeSerializer,
    FamilySerializer,
)

MENAGE_TEAM_GROUP = "menage_team"


class IsMenageTeam(BasePermission):
    """Accès à l'équipe Ménage : superuser ou membre du groupe `menage_team`."""

    message = "Réservé à l'équipe Ménage."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser:
            return True
        return user.groups.filter(name=MENAGE_TEAM_GROUP).exists()


class CleaningBaseView(APIView):
    permission_classes = (IsAuthenticated, IsMenageTeam)
    authentication_classes = (SessionAuthentication,)


def _active_or_latest_campaign():
    """Campagne active, sinon la plus récente."""
    campaigns = CleaningCampaign.objects.all().order_by("-start_date", "-id")
    for campaign in campaigns:
        if campaign.is_active:
            return campaign
    return campaigns.first()


class CleaningCampaignsView(CleaningBaseView):
    def get(self, request):
        qs = CleaningCampaign.objects.all().order_by("-start_date", "-id")
        return Response(CleaningCampaignSerializer(qs, many=True).data)


class CleaningTypesView(CleaningBaseView):
    def get(self, request):
        qs = CleaningSlotType.objects.all().order_by("id")
        return Response(CleaningSlotTypeSerializer(qs, many=True).data)


class CleaningFamiliesView(CleaningBaseView):
    def get(self, request):
        qs = Family.objects.prefetch_related(
            "members__legal_representative"
        ).order_by("name", "id")
        return Response(FamilySerializer(qs, many=True).data)


class CleaningSlotsView(CleaningBaseView):
    parser_classes = (JSONParser, MultiPartParser)

    def get(self, request):
        qs = CleaningSlot.objects.select_related("slot_type", "campaign").prefetch_related(
            "assignments__family"
        )

        campaign_id = request.query_params.get("campaign")
        if campaign_id:
            try:
                campaign = CleaningCampaign.objects.get(pk=int(campaign_id))
            except (CleaningCampaign.DoesNotExist, ValueError, TypeError):
                return Response(
                    {"detail": "Campagne introuvable."}, status=status.HTTP_400_BAD_REQUEST
                )
        else:
            campaign = _active_or_latest_campaign()
        if campaign is not None:
            qs = qs.filter(campaign=campaign)

        type_code = request.query_params.get("type")
        if type_code:
            qs = qs.filter(slot_type__code=type_code)

        month = request.query_params.get("month")
        if month:
            try:
                parsed = datetime.strptime(month, "%Y-%m")
            except ValueError:
                return Response(
                    {"detail": "Mois invalide (format attendu YYYY-MM)."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            qs = qs.filter(date__year=parsed.year, date__month=parsed.month)

        family_id = request.query_params.get("family")
        if family_id:
            try:
                qs = qs.filter(assignments__family_id=int(family_id))
            except (ValueError, TypeError):
                return Response(
                    {"detail": "Famille invalide."}, status=status.HTTP_400_BAD_REQUEST
                )

        qs = qs.distinct().order_by("date", "slot_type__code", "id")
        return Response(CleaningSlotSerializer(qs, many=True).data)

    def post(self, request):
        """Création manuelle d'un créneau par l'équipe Ménage."""
        raw_date = request.data.get("date")
        type_code = request.data.get("type")
        campaign_id = request.data.get("campaign")

        if not raw_date or not type_code:
            return Response(
                {"detail": "Les champs 'date' et 'type' sont requis."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            slot_date = datetime.strptime(str(raw_date), "%Y-%m-%d").date()
        except ValueError:
            return Response(
                {"detail": "Date invalide (format attendu YYYY-MM-DD)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        slot_type = CleaningSlotType.objects.filter(code=type_code).first()
        if slot_type is None:
            return Response(
                {"detail": "Type de créneau inconnu."}, status=status.HTTP_400_BAD_REQUEST
            )

        if campaign_id:
            campaign = CleaningCampaign.objects.filter(pk=campaign_id).first()
            if campaign is None:
                return Response(
                    {"detail": "Campagne introuvable."}, status=status.HTTP_400_BAD_REQUEST
                )
        else:
            campaign = _active_or_latest_campaign()
            if campaign is None:
                return Response(
                    {"detail": "Aucune campagne disponible."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        slot = CleaningSlot(campaign=campaign, date=slot_date, slot_type=slot_type)
        try:
            slot.save()
        except IntegrityError:
            return Response(
                {"detail": "Un créneau existe déjà pour cette date et ce type."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            CleaningSlotSerializer(slot).data, status=status.HTTP_201_CREATED
        )


class CleaningSlotDetailView(CleaningBaseView):
    def delete(self, request, pk):
        slot = CleaningSlot.objects.filter(pk=pk).first()
        if slot is None:
            return Response(
                {"detail": "Créneau introuvable."}, status=status.HTTP_404_NOT_FOUND
            )
        slot.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CleaningAssignmentsView(CleaningBaseView):
    def post(self, request):
        slot_id = request.data.get("slot")
        family_id = request.data.get("family")
        if not slot_id or not family_id:
            return Response(
                {"detail": "Les champs 'slot' et 'family' sont requis."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        slot = CleaningSlot.objects.filter(pk=slot_id).first()
        if slot is None:
            return Response(
                {"detail": "Créneau introuvable."}, status=status.HTTP_404_NOT_FOUND
            )
        family = Family.objects.filter(pk=family_id).first()
        if family is None:
            return Response(
                {"detail": "Famille introuvable."}, status=status.HTTP_404_NOT_FOUND
            )

        try:
            assign_family(slot, family)
        except ValidationError as exc:
            message = exc.messages[0] if exc.messages else "Affectation impossible."
            return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)

        slot = (
            CleaningSlot.objects.select_related("slot_type", "campaign")
            .prefetch_related("assignments__family")
            .get(pk=slot.pk)
        )
        return Response({"slot": CleaningSlotSerializer(slot).data}, status=status.HTTP_201_CREATED)


class CleaningAssignmentDetailView(CleaningBaseView):
    def delete(self, request, pk):
        assignment = FamilyCleaningAssignment.objects.filter(pk=pk).first()
        if assignment is None:
            return Response(
                {"detail": "Affectation introuvable."}, status=status.HTTP_404_NOT_FOUND
            )
        unassign(assignment)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CleaningSlotsImportView(CleaningBaseView):
    parser_classes = (MultiPartParser,)

    def post(self, request):
        uploaded = request.FILES.get("file")
        if uploaded is None:
            return Response(
                {"detail": "Le champ 'file' est requis."}, status=status.HTTP_400_BAD_REQUEST
            )

        name = (getattr(uploaded, "name", "") or "").lower()
        if not name.endswith(".ods"):
            return Response(
                {"detail": "Le fichier doit être au format .ods."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            file_bytes = uploaded.read()
        except OSError:
            return Response(
                {"detail": "Fichier illisible."}, status=status.HTTP_400_BAD_REQUEST
            )

        try:
            report = import_slots_from_ods(file_bytes)
        except InvalidOdsFile as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(report, status=status.HTTP_200_OK)
