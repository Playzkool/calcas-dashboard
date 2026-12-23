import { Box, Chip, Stack, Typography } from "@mui/material";
import type { CleaningProgress, CleaningTypeCode } from "../types";
import {
    COLOR_LESSIVE,
    COLOR_MENAGE,
    COLOR_REALISE,
    PROGRESS_STATUS_LABELS,
    PROGRESS_STATUS_STYLES,
    formatNumberFr,
    plannedBarColor,
} from "../lib/cleaning-format";

const TYPE_COLORS: Record<CleaningTypeCode, string> = {
    menage: COLOR_MENAGE,
    lessive: COLOR_LESSIVE,
};

const TYPE_LABELS: Record<CleaningTypeCode, string> = {
    menage: "Ménage",
    lessive: "Lessive",
};

function pct(value: number, total: number): number {
    if (total <= 0) return 0;
    return Math.min(100, Math.max(0, (value / total) * 100));
}

/** Bloc d'avancement d'une famille pour un type (Ménage ou Lessive). */
export function CleaningProgressBlock({
    type,
    progress,
}: {
    type: CleaningTypeCode;
    progress: CleaningProgress;
}) {
    const statusStyle = PROGRESS_STATUS_STYLES[progress.status];
    const covered = progress.realise + progress.planifie;
    const realisedPct = pct(progress.realise, progress.attendu);
    const plannedPct = pct(progress.planifie, progress.attendu);
    const plannedColor = plannedBarColor(progress);

    return (
        <Box>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.75 }}>
                <Box
                    sx={{
                        width: 10,
                        height: 10,
                        borderRadius: "2px",
                        bgcolor: TYPE_COLORS[type],
                        flexShrink: 0,
                    }}
                />
                <Typography variant="subtitle2" fontWeight={600} sx={{ flexGrow: 1 }}>
                    {TYPE_LABELS[type]}
                </Typography>
                <Chip
                    label={PROGRESS_STATUS_LABELS[progress.status]}
                    size="small"
                    sx={{
                        bgcolor: statusStyle.bg,
                        color: statusStyle.color,
                        fontWeight: 500,
                        fontSize: "0.7rem",
                    }}
                />
            </Stack>

            <Typography variant="body2" fontWeight={600}>
                {formatNumberFr(covered)} / {formatNumberFr(progress.attendu)}
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                {formatNumberFr(progress.realise)} réalisés ·{" "}
                {formatNumberFr(progress.planifie)} planifiés
            </Typography>

            {/* Double barre : réalisés (vert) puis planifiés (couleur selon avancement). */}
            <Stack spacing={0.75}>
                <Box>
                    <Box
                        sx={{
                            height: 6,
                            borderRadius: 1,
                            bgcolor: "action.hover",
                            overflow: "hidden",
                        }}
                    >
                        <Box
                            sx={{
                                height: "100%",
                                width: `${realisedPct}%`,
                                bgcolor: COLOR_REALISE,
                                transition: "width 0.3s",
                            }}
                        />
                    </Box>
                </Box>
                <Box
                    sx={{
                        height: 6,
                        borderRadius: 1,
                        bgcolor: "action.hover",
                        overflow: "hidden",
                    }}
                >
                    <Box
                        sx={{
                            height: "100%",
                            width: `${plannedPct}%`,
                            bgcolor: plannedColor,
                            transition: "width 0.3s",
                        }}
                    />
                </Box>
            </Stack>
        </Box>
    );
}
