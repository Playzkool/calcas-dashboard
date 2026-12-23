import { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Paper,
    Snackbar,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useAppDispatch, useAppSelector } from "../hooks";
import {
    fetchCleaningFamilyDetail,
    updateCleaningFamilyQuotas,
} from "../store/cleaning-dashboard-slice";
import { CleaningProgressBlock } from "./cleaning-progress";
import {
    COLOR_LESSIVE,
    COLOR_MENAGE,
    formatDateFr,
    formatNumberFr,
} from "../lib/cleaning-format";

function parseQuotaInput(raw: string): number | null | "invalid" {
    const trimmed = raw.trim().replace(",", ".");
    if (trimmed === "") return null;
    const value = Number(trimmed);
    // Les quotas se saisissent en entiers (le backend refuse les décimaux).
    if (!Number.isInteger(value) || value < 0 || value > 99) return "invalid";
    return value;
}

export function CleaningFamilyDetail({
    familyId,
    onBack,
}: {
    familyId: number | null;
    onBack: () => void;
}) {
    const dispatch = useAppDispatch();
    const { familyDetail, familyDetailStatus, familyDetailError } = useAppSelector(
        (s) => s.cleaningDashboard,
    );

    const [quotaMenage, setQuotaMenage] = useState("");
    const [quotaLessive, setQuotaLessive] = useState("");
    const [saving, setSaving] = useState(false);
    const [snack, setSnack] = useState<{
        severity: "success" | "error";
        message: string;
    } | null>(null);

    useEffect(() => {
        if (familyId !== null) dispatch(fetchCleaningFamilyDetail(familyId));
    }, [dispatch, familyId]);

    const detail = familyId !== null && familyDetail?.id === familyId ? familyDetail : null;

    useEffect(() => {
        if (detail) {
            setQuotaMenage(
                detail.quota_menage_override === null
                    ? ""
                    : formatNumberFr(detail.quota_menage_override),
            );
            setQuotaLessive(
                detail.quota_lessive_override === null
                    ? ""
                    : formatNumberFr(detail.quota_lessive_override),
            );
        }
    }, [detail]);

    const sortedAssignments = useMemo(() => {
        if (!detail) return [];
        return [...detail.assignments].sort(
            (a, b) => a.date.localeCompare(b.date) || a.id - b.id,
        );
    }, [detail]);

    if (familyId === null) {
        return (
            <Box>
                <Button startIcon={<ArrowBackIcon />} onClick={onBack} sx={{ mb: 2 }}>
                    Retour aux familles
                </Button>
                <Alert severity="error">Aucune famille sélectionnée.</Alert>
            </Box>
        );
    }

    if (familyDetailStatus === "failed" && detail === null) {
        return (
            <Box>
                <Button startIcon={<ArrowBackIcon />} onClick={onBack} sx={{ mb: 2 }}>
                    Retour aux familles
                </Button>
                <Alert severity="error">
                    {familyDetailError ?? "Erreur lors du chargement de la famille."}
                </Alert>
            </Box>
        );
    }

    if (!detail) {
        return (
            <Box>
                <Button startIcon={<ArrowBackIcon />} onClick={onBack} sx={{ mb: 2 }}>
                    Retour aux familles
                </Button>
                <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                    <CircularProgress />
                </Box>
            </Box>
        );
    }

    const saveQuotas = async (menageOverride: number | null, lessiveOverride: number | null) => {
        setSaving(true);
        try {
            await dispatch(
                updateCleaningFamilyQuotas({
                    id: familyId,
                    quota_menage_override: menageOverride,
                    quota_lessive_override: lessiveOverride,
                }),
            ).unwrap();
            setSnack({ severity: "success", message: "Quotas de la famille enregistrés." });
        } catch (e) {
            setSnack({
                severity: "error",
                message:
                    typeof e === "string"
                        ? e
                        : e instanceof Error
                          ? e.message
                          : "Erreur lors de l'enregistrement des quotas.",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleSave = () => {
        const menage = parseQuotaInput(quotaMenage);
        const lessive = parseQuotaInput(quotaLessive);
        if (menage === "invalid" || lessive === "invalid") {
            setSnack({
                severity: "error",
                message: "Les quotas doivent être des nombres positifs (ou vides pour le défaut).",
            });
            return;
        }
        void saveQuotas(menage, lessive);
    };

    const handleReset = () => {
        setQuotaMenage("");
        setQuotaLessive("");
        void saveQuotas(null, null);
    };

    const typeColor = (type: string) => (type === "lessive" ? COLOR_LESSIVE : COLOR_MENAGE);

    return (
        <Box>
            <Button startIcon={<ArrowBackIcon />} onClick={onBack} sx={{ mb: 1 }}>
                Retour aux familles
            </Button>
            <Typography variant="h5">{detail.name}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {detail.parents.length} parent{detail.parents.length > 1 ? "s" : ""}
                {detail.parents.length > 0 ? ` (${detail.parents.join(", ")})` : ""} ·{" "}
                {detail.pupils.length} élève{detail.pupils.length > 1 ? "s" : ""}
                {detail.pupils.length > 0 ? ` (${detail.pupils.join(", ")})` : ""}
            </Typography>

            {/* Identité */}
            <Paper sx={{ p: 2.5, mb: 2 }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                    <Typography variant="subtitle2" fontWeight={600} sx={{ flexGrow: 1 }}>
                        Identité
                    </Typography>
                    {detail.is_single_parent && (
                        <Chip
                            size="small"
                            label="Monoparentale — quotas ÷ 2"
                            sx={{ bgcolor: "#e3f2fd", color: "#1565c0" }}
                        />
                    )}
                </Stack>
                <Typography variant="body2">
                    <strong>Parents :</strong>{" "}
                    {detail.parents.length > 0 ? detail.parents.join(", ") : "—"}
                </Typography>
                <Typography variant="body2">
                    <strong>Élèves :</strong>{" "}
                    {detail.pupils.length > 0 ? detail.pupils.join(", ") : "—"}
                </Typography>
            </Paper>

            {/* Deux blocs d'avancement */}
            <Box
                sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                    gap: 2,
                    mb: 2,
                }}
            >
                <Paper sx={{ p: 2.5 }}>
                    <CleaningProgressBlock type="menage" progress={detail.progress.menage} />
                </Paper>
                <Paper sx={{ p: 2.5 }}>
                    <CleaningProgressBlock type="lessive" progress={detail.progress.lessive} />
                </Paper>
            </Box>

            {/* Quotas de la famille */}
            <Paper sx={{ p: 2.5, mb: 2 }}>
                <Typography variant="h6" sx={{ mb: 1 }}>
                    Quotas de la famille
                </Typography>
                <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={2}
                    sx={{ mb: 1.5 }}
                >
                    <TextField
                        label="Quota ménage"
                        type="number"
                        size="small"
                        value={quotaMenage}
                        onChange={(e) => setQuotaMenage(e.target.value)}
                        placeholder={`Défaut : ${formatNumberFr(detail.quota_menage)}`}
                        helperText={`Défaut effectif : ${formatNumberFr(detail.quota_menage)}`}
                        slotProps={{ htmlInput: { min: 0, max: 99, step: 1 } }}
                        sx={{ minWidth: 200 }}
                    />
                    <TextField
                        label="Quota lessive"
                        type="number"
                        size="small"
                        value={quotaLessive}
                        onChange={(e) => setQuotaLessive(e.target.value)}
                        placeholder={`Défaut : ${formatNumberFr(detail.quota_lessive)}`}
                        helperText={`Défaut effectif : ${formatNumberFr(detail.quota_lessive)}`}
                        slotProps={{ htmlInput: { min: 0, max: 99, step: 1 } }}
                        sx={{ minWidth: 200 }}
                    />
                </Stack>
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
                    Modifier ces valeurs fixe un quota propre à cette famille ; les autres familles
                    gardent le quota global. Laisser vide ou « Revenir au quota par défaut » rétablit
                    le quota global (÷ 2 pour une famille monoparentale).
                </Typography>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <Button variant="contained" onClick={handleSave} disabled={saving}>
                        Enregistrer
                    </Button>
                    <Button variant="outlined" onClick={handleReset} disabled={saving}>
                        Revenir au quota par défaut
                    </Button>
                </Stack>
            </Paper>

            {/* Créneaux de la famille */}
            <Paper variant="outlined">
                <Box sx={{ p: 2.5, pb: 1 }}>
                    <Typography variant="h6">Créneaux de la famille</Typography>
                </Box>
                {sortedAssignments.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, pb: 2.5 }}>
                        Aucun créneau affecté à cette famille.
                    </Typography>
                ) : (
                    <TableContainer>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell>Date</TableCell>
                                    <TableCell>Type</TableCell>
                                    <TableCell align="right">Part</TableCell>
                                    <TableCell>État</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {sortedAssignments.map((assignment) => (
                                    <TableRow key={assignment.id}>
                                        <TableCell>{formatDateFr(assignment.date)}</TableCell>
                                        <TableCell>
                                            <Chip
                                                size="small"
                                                label={assignment.slot_type_label}
                                                sx={{
                                                    bgcolor: typeColor(assignment.slot_type),
                                                    color: "#fff",
                                                }}
                                            />
                                        </TableCell>
                                        <TableCell align="right">
                                            {formatNumberFr(assignment.part)}
                                        </TableCell>
                                        <TableCell>
                                            {assignment.state === "realise" ? (
                                                <Chip
                                                    size="small"
                                                    label="Réalisé"
                                                    sx={{ bgcolor: "#e8f5e9", color: "#2e7d32" }}
                                                />
                                            ) : (
                                                <Chip
                                                    size="small"
                                                    label="À venir"
                                                    sx={{ bgcolor: "#e3f2fd", color: "#1565c0" }}
                                                />
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </Paper>

            <Snackbar
                open={snack !== null}
                autoHideDuration={6000}
                onClose={() => setSnack(null)}
                anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
            >
                {snack ? (
                    <Alert
                        severity={snack.severity}
                        onClose={() => setSnack(null)}
                        sx={{ width: "100%" }}
                    >
                        {snack.message}
                    </Alert>
                ) : (
                    <span />
                )}
            </Snackbar>
        </Box>
    );
}
