import { useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    Autocomplete,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    Drawer,
    FormControl,
    IconButton,
    InputLabel,
    List,
    ListItem,
    ListItemText,
    MenuItem,
    Paper,
    Select,
    Snackbar,
    Stack,
    TextField,
    Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import DeleteIcon from "@mui/icons-material/Delete";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { useAppDispatch, useAppSelector } from "../hooks";
import {
    assignCleaningFamily,
    createCleaningSlot,
    deleteCleaningSlot,
    fetchCleaningCampaigns,
    fetchCleaningFamilies,
    fetchCleaningSlots,
    fetchCleaningTypes,
    importCleaningFile,
    unassignCleaningFamily,
} from "../store/cleaning-slice";
import type { CleaningFamily, CleaningSlot, CleaningTypeCode } from "../types";

// ─── Palette (inspirée de la maquette 03-calendrier-creneaux.html) ───────────

const COLOR_MENAGE = "#1976d2";
const COLOR_LESSIVE = "#00838f";
const COLOR_A_AFFECTER = "#d97706";
const COLOR_REALISE = "#2e7d32";

const STATUS_LABELS: Record<CleaningSlot["status"], string> = {
    a_affecter: "À affecter",
    affecte: "Affecté",
    realise: "Réalisé",
};

const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const MONTH_LABELS = [
    "Janvier",
    "Février",
    "Mars",
    "Avril",
    "Mai",
    "Juin",
    "Juillet",
    "Août",
    "Septembre",
    "Octobre",
    "Novembre",
    "Décembre",
];

// ─── Helpers dates ───────────────────────────────────────────────────────────

function pad(n: number): string {
    return String(n).padStart(2, "0");
}

function toMonthKey(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function toIsoDate(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function monthLabel(monthKey: string): string {
    const [year, month] = monthKey.split("-");
    return `${MONTH_LABELS[Number(month) - 1]} ${year}`;
}

function shiftMonth(monthKey: string, delta: number): string {
    const [year, month] = monthKey.split("-").map(Number);
    const d = new Date(year, month - 1 + delta, 1);
    return toMonthKey(d);
}

/** Grille de 6 semaines (lundi -> dimanche) couvrant le mois donné. */
function buildCalendarDays(monthKey: string): string[] {
    const [year, month] = monthKey.split("-").map(Number);
    const first = new Date(year, month - 1, 1);
    const offset = (first.getDay() + 6) % 7; // lundi = 0
    const start = new Date(year, month - 1, 1 - offset);
    const days: string[] = [];
    for (let i = 0; i < 42; i += 1) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        days.push(toIsoDate(d));
    }
    return days;
}

function formatDateFr(iso: string): string {
    const [year, month, day] = iso.split("-");
    return `${day}/${month}/${year}`;
}

// ─── Affichage d'un créneau ──────────────────────────────────────────────────

function slotColor(slot: CleaningSlot): string {
    if (slot.status === "realise") return COLOR_REALISE;
    if (slot.status === "a_affecter") return COLOR_A_AFFECTER;
    return slot.slot_type.code === "lessive" ? COLOR_LESSIVE : COLOR_MENAGE;
}

function slotLabel(slot: CleaningSlot): string {
    if (slot.assignments.length === 0) return `${slot.slot_type.label} - à affecter`;
    const names = slot.assignments.map((a) => a.family.name).join(" + ");
    const binome = slot.assignments.length > 1 ? " (binôme)" : "";
    return `${slot.slot_type.label} — ${names}${binome}`;
}

// ─── Composant principal ─────────────────────────────────────────────────────

export function CleaningCalendar() {
    const dispatch = useAppDispatch();
    const { campaigns, families, types, slots, status, error } = useAppSelector((s) => s.cleaning);

    const [month, setMonth] = useState(() => toMonthKey(new Date()));
    const [campaignId, setCampaignId] = useState<number | null>(null);
    const [typeFilter, setTypeFilter] = useState<"all" | CleaningTypeCode>("all");
    const [statusFilter, setStatusFilter] = useState<"all" | CleaningSlot["status"]>("all");
    const [familyFilter, setFamilyFilter] = useState<number | null>(null);
    const [selectedId, setSelectedId] = useState<number | null>(null);

    const [newSlotOpen, setNewSlotOpen] = useState(false);
    const [newSlotDate, setNewSlotDate] = useState(() => toIsoDate(new Date()));
    const [newSlotType, setNewSlotType] = useState<CleaningTypeCode>("menage");
    const [deleteOpen, setDeleteOpen] = useState(false);

    const [snack, setSnack] = useState<{
        severity: "success" | "error" | "info";
        message: string;
    } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Chargement initial des référentiels
    useEffect(() => {
        dispatch(fetchCleaningCampaigns());
        dispatch(fetchCleaningFamilies());
        dispatch(fetchCleaningTypes());
    }, [dispatch]);

    // Si l'ouverture d'un créneau survient alors que la liste des familles est vide
    // (échec réseau/API au premier chargement), on retente : sinon le sélecteur
    // reste sans options.
    useEffect(() => {
        if (selectedId !== null && families.length === 0) {
            dispatch(fetchCleaningFamilies());
        }
    }, [dispatch, selectedId, families.length]);

    // Campagne par défaut : la campagne active (la plus récente en repli).
    const defaultCampaignId: number | null =
        campaigns.find((c) => c.is_active)?.id ?? campaigns[campaigns.length - 1]?.id ?? null;
    const effectiveCampaignId = campaignId ?? defaultCampaignId;

    // Chargement des créneaux du mois
    useEffect(() => {
        dispatch(
            fetchCleaningSlots({
                campaign: effectiveCampaignId ?? undefined,
                month,
            }),
        );
    }, [dispatch, month, effectiveCampaignId]);

    const filteredSlots = useMemo(
        () =>
            slots.filter((slot) => {
                if (typeFilter !== "all" && slot.slot_type.code !== typeFilter) return false;
                if (statusFilter !== "all" && slot.status !== statusFilter) return false;
                if (
                    familyFilter !== null &&
                    !slot.assignments.some((a) => a.family.id === familyFilter)
                ) {
                    return false;
                }
                return true;
            }),
        [slots, typeFilter, statusFilter, familyFilter],
    );

    const slotsByDate = useMemo(() => {
        const map = new Map<string, CleaningSlot[]>();
        for (const slot of filteredSlots) {
            const list = map.get(slot.date) ?? [];
            list.push(slot);
            map.set(slot.date, list);
        }
        return map;
    }, [filteredSlots]);

    const calendarDays = useMemo(() => buildCalendarDays(month), [month]);

    const selectedSlot = useMemo(
        () => slots.find((s) => s.id === selectedId) ?? null,
        [slots, selectedId],
    );

    const availableFamilies = useMemo(
        () =>
            families
                .filter((f) => !selectedSlot?.assignments.some((a) => a.family.id === f.id))
                .sort((a, b) => a.name.localeCompare(b.name)),
        [families, selectedSlot],
    );

    const showError = (e: unknown, fallback: string) => {
        setSnack({
            severity: "error",
            message: typeof e === "string" ? e : e instanceof Error ? e.message : fallback,
        });
    };

    const refresh = () => {
        dispatch(
            fetchCleaningSlots({
                campaign: effectiveCampaignId ?? undefined,
                month,
            }),
        );
    };

    // ─── Actions ─────────────────────────────────────────────────────────────

    const handleCreateSlot = async () => {
        if (!newSlotDate) {
            setSnack({ severity: "error", message: "Veuillez choisir une date." });
            return;
        }
        try {
            await dispatch(
                createCleaningSlot({
                    date: newSlotDate,
                    type: newSlotType,
                    campaign: effectiveCampaignId ?? undefined,
                }),
            ).unwrap();
            setNewSlotOpen(false);
            refresh();
            setSnack({ severity: "success", message: "Créneau créé." });
        } catch (e) {
            showError(e, "Erreur lors de la création du créneau.");
        }
    };

    const handleAssign = async (family: CleaningFamily | null) => {
        if (!selectedSlot || !family) return;
        try {
            await dispatch(
                assignCleaningFamily({ slot: selectedSlot.id, family: family.id }),
            ).unwrap();
            refresh();
            setSnack({ severity: "success", message: `${family.name} affecté(e).` });
        } catch (e) {
            showError(e, "Erreur lors de l'affectation.");
        }
    };

    const handleUnassign = async (assignmentId: number) => {
        try {
            await dispatch(unassignCleaningFamily(assignmentId)).unwrap();
            refresh();
        } catch (e) {
            showError(e, "Erreur lors de la désaffectation.");
        }
    };

    const handleDeleteSlot = async () => {
        if (!selectedSlot) return;
        try {
            await dispatch(deleteCleaningSlot(selectedSlot.id)).unwrap();
            setDeleteOpen(false);
            setSelectedId(null);
            refresh();
            setSnack({ severity: "success", message: "Créneau supprimé." });
        } catch (e) {
            showError(e, "Erreur lors de la suppression du créneau.");
        }
    };

    const handleImport = async (file: File) => {
        try {
            const report = await dispatch(importCleaningFile(file)).unwrap();
            refresh();
            setSnack({
                severity: "success",
                message:
                    `Import terminé : ${report.created_menage} ménage(s) et ${report.created_lessive} lessive(s) ` +
                    `créés, ${report.skipped_menage + report.skipped_lessive} ignoré(s) (campagne ${report.campaign.name}).`,
            });
        } catch (e) {
            showError(e, "Erreur lors de l'import du fichier.");
        }
    };

    // ─── Rendu ───────────────────────────────────────────────────────────────

    if (status === "failed" && error) {
        return <Alert severity="error">{error}</Alert>;
    }

    return (
        <Box>
            <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={2}
                alignItems={{ md: "center" }}
                sx={{ mb: 2 }}
            >
                <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="h5">Calendrier des créneaux de ménage</Typography>
                    <Typography variant="body2" color="text.secondary">
                        Planning de l’équipe Ménage — remplace le planning Excel.
                    </Typography>
                </Box>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Button
                        variant="outlined"
                        startIcon={<UploadFileIcon />}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        Importer un .ods
                    </Button>
                    <Button
                        variant="contained"
                        startIcon={<AddIcon />}
                        onClick={() => setNewSlotOpen(true)}
                    >
                        Nouveau créneau
                    </Button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".ods,application/vnd.oasis.opendocument.spreadsheet"
                        hidden
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void handleImport(file);
                        }}
                    />
                </Stack>
            </Stack>

            {/* Barre de filtres */}
            <Paper sx={{ p: 2, mb: 2 }}>
                <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={2}
                    flexWrap="wrap"
                    useFlexGap
                >
                    <FormControl size="small" sx={{ minWidth: 160 }}>
                        <InputLabel id="campaign-label">Campagne</InputLabel>
                        <Select
                            labelId="campaign-label"
                            label="Campagne"
                            value={effectiveCampaignId ?? ""}
                            onChange={(e) => setCampaignId(Number(e.target.value))}
                        >
                            {campaigns.map((c) => (
                                <MenuItem key={c.id} value={c.id}>
                                    {c.name}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 130 }}>
                        <InputLabel id="type-label">Type</InputLabel>
                        <Select
                            labelId="type-label"
                            label="Type"
                            value={typeFilter}
                            onChange={(e) =>
                                setTypeFilter(e.target.value as "all" | CleaningTypeCode)
                            }
                        >
                            <MenuItem value="all">Tous</MenuItem>
                            {types.map((t) => (
                                <MenuItem key={t.id} value={t.code}>
                                    {t.label}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 150 }}>
                        <InputLabel id="status-label">État</InputLabel>
                        <Select
                            labelId="status-label"
                            label="État"
                            value={statusFilter}
                            onChange={(e) =>
                                setStatusFilter(e.target.value as "all" | CleaningSlot["status"])
                            }
                        >
                            <MenuItem value="all">Tous</MenuItem>
                            <MenuItem value="a_affecter">À affecter</MenuItem>
                            <MenuItem value="affecte">Affecté</MenuItem>
                            <MenuItem value="realise">Réalisé</MenuItem>
                        </Select>
                    </FormControl>

                    <FormControl size="small" sx={{ minWidth: 200 }}>
                        <InputLabel id="family-label">Famille</InputLabel>
                        <Select
                            labelId="family-label"
                            label="Famille"
                            value={familyFilter === null ? "all" : familyFilter}
                            onChange={(e) =>
                                setFamilyFilter(
                                    e.target.value === "all" ? null : Number(e.target.value),
                                )
                            }
                        >
                            <MenuItem value="all">Toutes les familles</MenuItem>
                            {families
                                .slice()
                                .sort((a, b) => a.name.localeCompare(b.name))
                                .map((f) => (
                                    <MenuItem key={f.id} value={f.id}>
                                        {f.name}
                                    </MenuItem>
                                ))}
                        </Select>
                    </FormControl>

                    <Stack direction="row" spacing={1} alignItems="center">
                        <IconButton
                            size="small"
                            aria-label="Mois précédent"
                            onClick={() => setMonth((m) => shiftMonth(m, -1))}
                        >
                            <ChevronLeftIcon />
                        </IconButton>
                        <Typography sx={{ minWidth: 150, textAlign: "center" }}>
                            {monthLabel(month)}
                        </Typography>
                        <IconButton
                            size="small"
                            aria-label="Mois suivant"
                            onClick={() => setMonth((m) => shiftMonth(m, 1))}
                        >
                            <ChevronRightIcon />
                        </IconButton>
                        <Button size="small" onClick={() => setMonth(toMonthKey(new Date()))}>
                            Aujourd’hui
                        </Button>
                    </Stack>
                </Stack>
            </Paper>

            {/* Calendrier */}
            {status === "loading" && slots.length === 0 ? (
                <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                    <CircularProgress />
                </Box>
            ) : campaigns.length === 0 ? (
                <Alert severity="info">Aucune campagne de ménage disponible.</Alert>
            ) : (
                <Paper variant="outlined">
                    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
                        {WEEKDAYS.map((d) => (
                            <Box
                                key={d}
                                sx={{
                                    p: 1,
                                    textAlign: "center",
                                    fontWeight: 600,
                                    bgcolor: "action.hover",
                                    borderBottom: 1,
                                    borderColor: "divider",
                                }}
                            >
                                {d}
                            </Box>
                        ))}
                        {calendarDays.map((iso) => {
                            const inMonth = iso.startsWith(month);
                            const daySlots = slotsByDate.get(iso) ?? [];
                            return (
                                <Box
                                    key={iso}
                                    sx={{
                                        p: 1,
                                        minHeight: 92,
                                        borderBottom: 1,
                                        borderRight: 1,
                                        borderColor: "divider",
                                        opacity: inMonth ? 1 : 0.45,
                                        bgcolor: "background.paper",
                                    }}
                                >
                                    <Typography variant="caption" color="text.secondary">
                                        {Number(iso.slice(8, 10))}
                                    </Typography>
                                    <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                                        {daySlots.map((slot) => (
                                            <Chip
                                                key={slot.id}
                                                label={slotLabel(slot)}
                                                size="small"
                                                onClick={() => setSelectedId(slot.id)}
                                                sx={{
                                                    bgcolor: slotColor(slot),
                                                    color: "#fff",
                                                    fontWeight: 500,
                                                    maxWidth: "100%",
                                                    "& .MuiChip-label": {
                                                        overflow: "hidden",
                                                        textOverflow: "ellipsis",
                                                    },
                                                }}
                                            />
                                        ))}
                                    </Stack>
                                </Box>
                            );
                        })}
                    </Box>
                </Paper>
            )}

            {status === "succeeded" && filteredSlots.length === 0 && campaigns.length > 0 && (
                <Alert severity="info" sx={{ mt: 2 }}>
                    Aucun créneau pour ce mois et ces filtres.
                </Alert>
            )}

            {/* Panneau latéral : détail du créneau */}
            <Drawer
                anchor="right"
                open={selectedSlot !== null}
                onClose={() => setSelectedId(null)}
                PaperProps={{ sx: { width: { xs: "100%", sm: 420 }, p: 3 } }}
            >
                {selectedSlot && (
                    <Box>
                        <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
                            <Typography variant="h6" sx={{ flexGrow: 1 }}>
                                Détail du créneau
                            </Typography>
                            <IconButton onClick={() => setSelectedId(null)} aria-label="Fermer">
                                <CloseIcon />
                            </IconButton>
                        </Stack>

                        <Typography variant="subtitle1">
                            {formatDateFr(selectedSlot.date)}
                        </Typography>
                        <Stack direction="row" spacing={1} sx={{ my: 1 }}>
                            <Chip label={selectedSlot.slot_type.label} size="small" />
                            <Chip
                                label={STATUS_LABELS[selectedSlot.status]}
                                size="small"
                                sx={{ bgcolor: slotColor(selectedSlot), color: "#fff" }}
                            />
                            {selectedSlot.is_past && (
                                <Chip label="Passé" size="small" variant="outlined" />
                            )}
                        </Stack>

                        <Divider sx={{ my: 2 }} />

                        <Typography variant="subtitle2" sx={{ mb: 1 }}>
                            Familles affectées
                        </Typography>
                        {selectedSlot.assignments.length === 0 ? (
                            <Typography variant="body2" color="text.secondary">
                                Aucune famille affectée pour le moment.
                            </Typography>
                        ) : (
                            <List dense disablePadding>
                                {selectedSlot.assignments.map((a) => (
                                    <ListItem
                                        key={a.id}
                                        disableGutters
                                        secondaryAction={
                                            <Button
                                                size="small"
                                                color="error"
                                                onClick={() => void handleUnassign(a.id)}
                                            >
                                                Retirer
                                            </Button>
                                        }
                                    >
                                        <ListItemText
                                            primary={a.family.name}
                                            secondary={`Part : ${a.share === 1 ? "1" : "0,5"}`}
                                        />
                                    </ListItem>
                                ))}
                            </List>
                        )}

                        <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: "block", my: 1 }}
                        >
                            {selectedSlot.slot_type.code === "lessive"
                                ? "Une lessive ne peut être affectée qu'à une seule famille."
                                : "Sur un ménage déjà affecté à une famille, en ajouter une deuxième le transforme en binôme (0,5 + 0,5)."}
                        </Typography>

                        <Divider sx={{ my: 2 }} />

                        {selectedSlot.assignments.length >=
                        (selectedSlot.slot_type.code === "lessive" ? 1 : 2) ? (
                            <Typography variant="body2" color="text.secondary">
                                Créneau complet : aucune autre famille ne peut être ajoutée.
                            </Typography>
                        ) : (
                            <>
                                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                                    Ajouter une famille
                                </Typography>
                                <FamilyPicker
                                    families={availableFamilies}
                                    onPick={(f) => void handleAssign(f)}
                                />
                            </>
                        )}

                        <Divider sx={{ my: 2 }} />

                        <Button
                            color="error"
                            variant="outlined"
                            startIcon={<DeleteIcon />}
                            onClick={() => setDeleteOpen(true)}
                        >
                            Supprimer le créneau
                        </Button>
                    </Box>
                )}
            </Drawer>

            {/* Dialogue nouveau créneau */}
            <Dialog
                open={newSlotOpen}
                onClose={() => setNewSlotOpen(false)}
                fullWidth
                maxWidth="xs"
            >
                <DialogTitle>Nouveau créneau</DialogTitle>
                <DialogContent>
                    <Stack spacing={2} sx={{ mt: 1 }}>
                        <TextField
                            label="Date"
                            type="date"
                            value={newSlotDate}
                            onChange={(e) => setNewSlotDate(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        <FormControl>
                            <InputLabel id="new-slot-type-label">Type</InputLabel>
                            <Select
                                labelId="new-slot-type-label"
                                label="Type"
                                value={newSlotType}
                                onChange={(e) => setNewSlotType(e.target.value as CleaningTypeCode)}
                            >
                                <MenuItem value="menage">Ménage</MenuItem>
                                <MenuItem value="lessive">Lessive</MenuItem>
                            </Select>
                        </FormControl>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setNewSlotOpen(false)}>Annuler</Button>
                    <Button variant="contained" onClick={() => void handleCreateSlot()}>
                        Créer
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Confirmation suppression */}
            <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
                <DialogTitle>Supprimer le créneau ?</DialogTitle>
                <DialogContent>
                    <Typography variant="body2">
                        {selectedSlot
                            ? `Le créneau du ${formatDateFr(selectedSlot.date)} (${selectedSlot.slot_type.label}) sera définitivement supprimé.`
                            : ""}
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDeleteOpen(false)}>Annuler</Button>
                    <Button
                        color="error"
                        variant="contained"
                        onClick={() => void handleDeleteSlot()}
                    >
                        Supprimer
                    </Button>
                </DialogActions>
            </Dialog>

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

// ─── Sélecteur de famille (autocomplete) ─────────────────────────────────────

function FamilyPicker({
    families,
    onPick,
}: {
    families: CleaningFamily[];
    onPick: (family: CleaningFamily | null) => void;
}) {
    const [value, setValue] = useState<CleaningFamily | null>(null);

    return (
        <Stack spacing={1}>
            <Autocomplete
                options={families}
                value={value}
                getOptionLabel={(option) => option.name}
                isOptionEqualToValue={(option, selected) => option.id === selected.id}
                onChange={(_e, next) => setValue(next)}
                noOptionsText="Aucune famille disponible"
                renderInput={(params) => <TextField {...params} label="Famille" size="small" />}
            />
            <Button
                variant="contained"
                disabled={!value}
                onClick={() => {
                    onPick(value);
                    setValue(null);
                }}
            >
                Affecter
            </Button>
        </Stack>
    );
}
