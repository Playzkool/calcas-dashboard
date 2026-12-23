import { useEffect, useState } from "react";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Paper,
    Snackbar,
    Stack,
    TextField,
    Typography,
} from "@mui/material";
import { useAppDispatch, useAppSelector } from "../hooks";
import {
    fetchCleaningSettings,
    updateCleaningSettings,
} from "../store/cleaning-dashboard-slice";
import { formatNumberFr } from "../lib/cleaning-format";

function parseQuotaInput(raw: string): number | "invalid" {
    const trimmed = raw.trim().replace(",", ".");
    if (trimmed === "") return "invalid";
    const value = Number(trimmed);
    // Les quotas se saisissent en entiers (le backend refuse les décimaux).
    if (!Number.isInteger(value) || value < 1 || value > 99) return "invalid";
    return value;
}

export function CleaningQuotas() {
    const dispatch = useAppDispatch();
    const { settings, settingsStatus, settingsError } = useAppSelector(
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
        dispatch(fetchCleaningSettings());
    }, [dispatch]);

    useEffect(() => {
        if (settings) {
            setQuotaMenage(String(settings.quota_menage).replace(".", ","));
            setQuotaLessive(String(settings.quota_lessive).replace(".", ","));
        }
    }, [settings]);

    if (settingsStatus === "idle" || settingsStatus === "loading") {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                <CircularProgress />
            </Box>
        );
    }

    if (settingsStatus === "failed") {
        return (
            <Alert severity="error">
                {settingsError ?? "Erreur lors du chargement des quotas."}
            </Alert>
        );
    }

    const handleSave = async () => {
        const menage = parseQuotaInput(quotaMenage);
        const lessive = parseQuotaInput(quotaLessive);
        if (menage === "invalid" || lessive === "invalid") {
            setSnack({
                severity: "error",
                message: "Les quotas doivent être des nombres positifs.",
            });
            return;
        }
        setSaving(true);
        try {
            await dispatch(
                updateCleaningSettings({
                    quota_menage: menage,
                    quota_lessive: lessive,
                }),
            ).unwrap();
            setSnack({ severity: "success", message: "Quotas globaux enregistrés." });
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

    const currentMenage = settings ? formatNumberFr(settings.quota_menage) : "—";
    const currentLessive = settings ? formatNumberFr(settings.quota_lessive) : "—";

    return (
        <Box>
            <Typography variant="h5">Quotas de créneaux</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Quotas annuels par famille, utilisés pour calculer l’avancement de chaque famille.
            </Typography>

            <Paper sx={{ p: 2.5, maxWidth: 560 }}>
                <Stack spacing={2}>
                    <TextField
                        label="Quota ménage / an"
                        type="number"
                        size="small"
                        value={quotaMenage}
                        onChange={(e) => setQuotaMenage(e.target.value)}
                        slotProps={{ htmlInput: { min: 1, max: 99, step: 1 } }}
                        helperText={`Valeur actuelle : ${currentMenage} créneaux de ménage par an`}
                    />
                    <TextField
                        label="Quota lessive / an"
                        type="number"
                        size="small"
                        value={quotaLessive}
                        onChange={(e) => setQuotaLessive(e.target.value)}
                        slotProps={{ htmlInput: { min: 1, max: 99, step: 1 } }}
                        helperText={`Valeur actuelle : ${currentLessive} créneaux de lessive par an`}
                    />
                    <Typography variant="caption" color="text.secondary">
                        Ces quotas s’appliquent à une famille biparentale. Pour une famille
                        monoparentale, ils sont automatiquement divisés par 2. Un créneau de ménage
                        en binôme compte 0,5 pour chacune des deux familles ; une lessive compte
                        toujours 1 pour une seule famille. Un quota propre à une famille peut
                        remplacer ces valeurs depuis l’écran Détail de la famille.
                    </Typography>
                    <Box>
                        <Button
                            variant="contained"
                            onClick={handleSave}
                            disabled={saving}
                        >
                            Enregistrer
                        </Button>
                    </Box>
                </Stack>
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
