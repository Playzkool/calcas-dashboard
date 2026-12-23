import { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from "@mui/material";
import { useAppDispatch, useAppSelector } from "../hooks";
import { fetchCleaningDashboardFamilies } from "../store/cleaning-dashboard-slice";
import { CleaningProgressBlock } from "./cleaning-progress";
import type { CleaningFamilySummary } from "../types";

type SortKey = "parents" | "menage" | "lessive";

function parentLabel(family: CleaningFamilySummary): string {
    if (family.parents.length > 0) return family.parents.join(", ");
    return family.name;
}

function coverageRatio(family: CleaningFamilySummary, type: "menage" | "lessive"): number {
    const p = family.progress[type];
    if (p.attendu <= 0) return 1;
    return (p.realise + p.planifie) / p.attendu;
}

export function CleaningFamilies({
    onOpenFamily,
}: {
    onOpenFamily: (id: number) => void;
}) {
    const dispatch = useAppDispatch();
    const { families, familiesStatus, familiesError } = useAppSelector(
        (s) => s.cleaningDashboard,
    );
    const [sortKey, setSortKey] = useState<SortKey>("parents");

    useEffect(() => {
        dispatch(fetchCleaningDashboardFamilies());
    }, [dispatch]);

    const sortedFamilies = useMemo(() => {
        const list = [...families];
        if (sortKey === "parents") {
            list.sort((a, b) =>
                parentLabel(a).localeCompare(parentLabel(b), "fr", { sensitivity: "base" }),
            );
        } else {
            list.sort((a, b) => {
                const diff = coverageRatio(a, sortKey) - coverageRatio(b, sortKey);
                if (Math.abs(diff) > 1e-9) return diff;
                return parentLabel(a).localeCompare(parentLabel(b), "fr", {
                    sensitivity: "base",
                });
            });
        }
        return list;
    }, [families, sortKey]);

    if (familiesStatus === "idle" || familiesStatus === "loading") {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
                <CircularProgress />
            </Box>
        );
    }

    if (familiesStatus === "failed") {
        return (
            <Alert severity="error">
                {familiesError ?? "Erreur lors du chargement des familles."}
            </Alert>
        );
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
                    <Typography variant="h5">Familles et avancement ménage</Typography>
                    <Typography variant="body2" color="text.secondary">
                        {families.length} famille{families.length > 1 ? "s" : ""} · avancement
                        ménage et lessive séparés.
                    </Typography>
                </Box>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography variant="body2" color="text.secondary">
                        Trier par :
                    </Typography>
                    <ToggleButtonGroup
                        size="small"
                        exclusive
                        value={sortKey}
                        onChange={(_e, next: SortKey | null) => {
                            if (next) setSortKey(next);
                        }}
                        aria-label="Trier les familles"
                    >
                        <ToggleButton value="parents">Parents (A→Z)</ToggleButton>
                        <ToggleButton value="menage">Ménage</ToggleButton>
                        <ToggleButton value="lessive">Lessive</ToggleButton>
                    </ToggleButtonGroup>
                </Stack>
            </Stack>

            {sortedFamilies.length === 0 ? (
                <Alert severity="info">Aucune famille à afficher pour le moment.</Alert>
            ) : (
                <TableContainer component={Paper} variant="outlined">
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Parents</TableCell>
                                <TableCell sx={{ minWidth: 240 }}>Ménage</TableCell>
                                <TableCell sx={{ minWidth: 240 }}>Lessive</TableCell>
                                <TableCell align="right">Actions</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {sortedFamilies.map((family) => (
                                <TableRow key={family.id} hover>
                                    <TableCell sx={{ verticalAlign: "top" }}>
                                        {family.parents.length === 0 ? (
                                            <Typography variant="body2" fontWeight={500}>
                                                {family.name}
                                            </Typography>
                                        ) : (
                                            family.parents.map((parent, idx) => (
                                                <Typography
                                                    key={`${family.id}-${idx}`}
                                                    variant="body2"
                                                    fontWeight={500}
                                                >
                                                    {parent}
                                                </Typography>
                                            ))
                                        )}
                                        <Typography
                                            variant="caption"
                                            color="text.secondary"
                                            display="block"
                                        >
                                            {family.name}
                                            {family.is_single_parent ? " · monoparentale (quota ÷ 2)" : ""}
                                        </Typography>
                                    </TableCell>
                                    <TableCell sx={{ verticalAlign: "top" }}>
                                        <CleaningProgressBlock
                                            type="menage"
                                            progress={family.progress.menage}
                                        />
                                    </TableCell>
                                    <TableCell sx={{ verticalAlign: "top" }}>
                                        <CleaningProgressBlock
                                            type="lessive"
                                            progress={family.progress.lessive}
                                        />
                                    </TableCell>
                                    <TableCell align="right" sx={{ verticalAlign: "top" }}>
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            onClick={() => onOpenFamily(family.id)}
                                        >
                                            Détail
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </Box>
    );
}
