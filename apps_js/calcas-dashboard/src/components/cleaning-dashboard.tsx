import { useEffect } from "react";
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Paper,
    Stack,
    Typography,
} from "@mui/material";
import GroupsIcon from "@mui/icons-material/Groups";
import EventNoteIcon from "@mui/icons-material/EventNote";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { useAppDispatch, useAppSelector } from "../hooks";
import { fetchCleaningDashboard } from "../store/cleaning-dashboard-slice";
import {
    COLOR_LESSIVE,
    COLOR_MENAGE,
    COLOR_REALISE,
    COLOR_WARN,
    formatDateFr,
} from "../lib/cleaning-format";
import type { CleaningDashboardProgressType } from "../types";

function pct(value: number, total: number): number {
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (value / total) * 100));
}

function KpiCard({
    label,
    value,
    detail,
    color,
}: {
    label: string;
    value: number;
    detail: string;
    color?: string;
}) {
    return (
        <Paper sx={{ p: 2.5 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
                {label}
            </Typography>
            <Typography
                variant="h4"
                fontWeight={600}
                sx={{ color: color ?? "text.primary", lineHeight: 1.1, mb: 0.75 }}
            >
                {value}
            </Typography>
            <Typography variant="caption" color="text.secondary">
                {detail}
            </Typography>
        </Paper>
    );
}

function ProgressRow({
    label,
    color,
    progress,
}: {
    label: string;
    color: string;
    progress: CleaningDashboardProgressType;
}) {
    const width = pct(progress.assigned, progress.total);
    return (
        <Box sx={{ py: 1.5, borderBottom: 1, borderColor: "divider" }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                <Box
                    sx={{ width: 10, height: 10, borderRadius: "2px", bgcolor: color, flexShrink: 0 }}
                />
                <Typography variant="body2" fontWeight={500} sx={{ flexGrow: 1 }}>
                    {label}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    <strong>{progress.assigned}</strong> / {progress.total} répartis
                </Typography>
            </Stack>
            <Box
                sx={{
                    display: "flex",
                    height: 8,
                    borderRadius: 1,
                    bgcolor: "action.hover",
                    overflow: "hidden",
                }}
            >
                <Box
                    sx={{
                        height: "100%",
                        width: `${width}%`,
                        bgcolor: color,
                        transition: "width 0.3s",
                    }}
                />
                <Box
                    sx={{
                        height: "100%",
                        width: `${100 - width}%`,
                        bgcolor: progress.unassigned > 0 ? "#ffcc80" : "transparent",
                    }}
                />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: "block" }}>
                {progress.assigned} réparti{progress.assigned > 1 ? "s" : ""} ·{" "}
                {progress.unassigned} non réparti{progress.unassigned > 1 ? "s" : ""}
            </Typography>
        </Box>
    );
}

export function CleaningDashboard({
    onGoToCalendar,
    onGoToFamilies,
}: {
    onGoToCalendar: () => void;
    onGoToFamilies: () => void;
}) {
    const dispatch = useAppDispatch();
    const { dashboard, dashboardStatus, dashboardError } = useAppSelector(
        (s) => s.cleaningDashboard,
    );

    useEffect(() => {
        dispatch(fetchCleaningDashboard());
    }, [dispatch]);

    if (dashboardStatus === "idle" || dashboardStatus === "loading") {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                <CircularProgress />
            </Box>
        );
    }

    if (dashboardStatus === "failed" || !dashboard) {
        return (
            <Alert severity="error">
                {dashboardError ?? "Erreur lors du chargement du tableau de bord."}
            </Alert>
        );
    }

    const { campaign, kpis, progress, alerts } = dashboard;
    const assignedPct = pct(kpis.assigned_slots, kpis.total_slots);
    const totalAlerts = alerts.unassigned_next_two_weeks.menage + alerts.unassigned_next_two_weeks.lessive;
    const hasNoData = campaign === null || kpis.total_slots === 0;

    return (
        <Box>
            <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={2}
                alignItems={{ md: "center" }}
                sx={{ mb: 2 }}
            >
                <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="h5">Tableau de bord — Ménage</Typography>
                    <Typography variant="body2" color="text.secondary">
                        {campaign
                            ? `Campagne ${campaign.name} — vue d’ensemble et alertes.`
                            : "Aucune campagne de ménage en cours."}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Button variant="outlined" startIcon={<EventNoteIcon />} onClick={onGoToCalendar}>
                        Calendrier
                    </Button>
                    <Button variant="outlined" startIcon={<GroupsIcon />} onClick={onGoToFamilies}>
                        Familles
                    </Button>
                </Stack>
            </Stack>

            {hasNoData ? (
                <Alert severity="info">
                    {campaign === null
                        ? "Aucune campagne de ménage active pour le moment. Importez des créneaux depuis le calendrier pour démarrer la campagne."
                        : "Aucun créneau n’a encore été généré pour la campagne en cours. Importez des créneaux depuis le calendrier."}
                </Alert>
            ) : (
                <>
                    {/* KPI cards */}
                    <Box
                        sx={{
                            display: "grid",
                            gridTemplateColumns: {
                                xs: "1fr",
                                sm: "repeat(2, 1fr)",
                                lg: "repeat(4, 1fr)",
                            },
                            gap: 2,
                            mb: 2,
                        }}
                    >
                        <KpiCard
                            label="Créneaux de la campagne"
                            value={kpis.total_slots}
                            detail={`${progress.menage.total} ménage · ${progress.lessive.total} lessive`}
                        />
                        <KpiCard
                            label="Déjà répartis"
                            value={kpis.assigned_slots}
                            color={COLOR_REALISE}
                            detail={`${Math.round(assignedPct)} % du total`}
                        />
                        <KpiCard
                            label="Non répartis"
                            value={kpis.unassigned_slots}
                            color={kpis.unassigned_slots > 0 ? COLOR_WARN : COLOR_REALISE}
                            detail={`${progress.menage.unassigned} ménage · ${progress.lessive.unassigned} lessive`}
                        />
                        <KpiCard
                            label="Familles actives"
                            value={kpis.active_families}
                            color="#0288d1"
                            detail="Familles avec au moins un élève"
                        />
                    </Box>

                    <Box
                        sx={{
                            display: "grid",
                            gridTemplateColumns: { xs: "1fr", lg: "1.6fr 1fr" },
                            gap: 2,
                            mb: 2,
                        }}
                    >
                        {/* Progression par type */}
                        <Paper sx={{ p: 2.5 }}>
                            <Typography variant="h6" sx={{ mb: 1 }}>
                                Progression par type de créneau
                            </Typography>
                            <ProgressRow
                                label="Ménage"
                                color={COLOR_MENAGE}
                                progress={progress.menage}
                            />
                            <ProgressRow
                                label="Lessive"
                                color={COLOR_LESSIVE}
                                progress={progress.lessive}
                            />
                        </Paper>

                        {/* Alertes 2 prochaines semaines */}
                        <Paper sx={{ p: 2.5 }}>
                            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                                <WarningAmberIcon color="warning" fontSize="small" />
                                <Typography variant="h6">
                                    Créneaux non planifiés dans les 2 prochaines semaines
                                </Typography>
                            </Stack>

                            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
                                <Chip
                                    size="small"
                                    label={`Ménage : ${alerts.unassigned_next_two_weeks.menage}`}
                                    sx={{
                                        bgcolor: alerts.unassigned_next_two_weeks.menage > 0 ? "#fff3e0" : "#e8f5e9",
                                        color: alerts.unassigned_next_two_weeks.menage > 0 ? "#b45309" : "#2e7d32",
                                    }}
                                />
                                <Chip
                                    size="small"
                                    label={`Lessive : ${alerts.unassigned_next_two_weeks.lessive}`}
                                    sx={{
                                        bgcolor: alerts.unassigned_next_two_weeks.lessive > 0 ? "#fff3e0" : "#e8f5e9",
                                        color: alerts.unassigned_next_two_weeks.lessive > 0 ? "#b45309" : "#2e7d32",
                                    }}
                                />
                            </Stack>

                            {totalAlerts === 0 && alerts.unassigned_slots.length === 0 ? (
                                <Alert severity="success">
                                    Aucun créneau non planifié dans les 2 prochaines semaines.
                                </Alert>
                            ) : alerts.unassigned_slots.length === 0 ? (
                                <Typography variant="body2" color="text.secondary">
                                    Aucun détail de créneau à afficher.
                                </Typography>
                            ) : (
                                <Stack spacing={0.75} sx={{ maxHeight: 280, overflowY: "auto" }}>
                                    {alerts.unassigned_slots.map((slot) => (
                                        <Stack
                                            key={slot.id}
                                            direction="row"
                                            spacing={1}
                                            alignItems="center"
                                            sx={{
                                                py: 0.75,
                                                px: 1,
                                                borderRadius: 1,
                                                bgcolor: "action.hover",
                                            }}
                                        >
                                            <Typography variant="body2" sx={{ flexGrow: 1 }}>
                                                {formatDateFr(slot.date)}
                                            </Typography>
                                            <Chip
                                                size="small"
                                                label={slot.slot_type_label}
                                                sx={{
                                                    bgcolor:
                                                        slot.slot_type === "menage"
                                                            ? COLOR_MENAGE
                                                            : COLOR_LESSIVE,
                                                    color: "#fff",
                                                }}
                                            />
                                        </Stack>
                                    ))}
                                </Stack>
                            )}
                        </Paper>
                    </Box>
                </>
            )}
        </Box>
    );
}
