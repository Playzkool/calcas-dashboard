import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { apiRequest } from "../lib/api";
import type {
    CleaningDashboard,
    CleaningFamilyDetail,
    CleaningFamilySummary,
    CleaningSettings,
} from "../types";

type LoadStatus = "idle" | "loading" | "succeeded" | "failed";

// ─── Tableau de bord ─────────────────────────────────────────────────────────

export const fetchCleaningDashboard = createAsyncThunk(
    "cleaningDashboard/fetchDashboard",
    async (_, { rejectWithValue }) => {
        try {
            return await apiRequest<CleaningDashboard>("/api/cleaning/dashboard/");
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du chargement du tableau de bord.",
            );
        }
    },
);

// ─── Familles ────────────────────────────────────────────────────────────────

export const fetchCleaningDashboardFamilies = createAsyncThunk(
    "cleaningDashboard/fetchFamilies",
    async (_, { rejectWithValue }) => {
        try {
            return await apiRequest<CleaningFamilySummary[]>("/api/cleaning/families/");
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du chargement des familles.",
            );
        }
    },
);

export const fetchCleaningFamilyDetail = createAsyncThunk(
    "cleaningDashboard/fetchFamilyDetail",
    async (id: number, { rejectWithValue }) => {
        try {
            return await apiRequest<CleaningFamilyDetail>(`/api/cleaning/families/${id}/`);
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du chargement de la famille.",
            );
        }
    },
);

export const updateCleaningFamilyQuotas = createAsyncThunk(
    "cleaningDashboard/updateFamilyQuotas",
    async (
        payload: {
            id: number;
            quota_menage_override: number | null;
            quota_lessive_override: number | null;
        },
        { rejectWithValue },
    ) => {
        const { id, ...body } = payload;
        try {
            return await apiRequest<CleaningFamilyDetail>(`/api/cleaning/families/${id}/`, {
                method: "PATCH",
                body: JSON.stringify(body),
            });
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors de l'enregistrement des quotas.",
            );
        }
    },
);

// ─── Paramètres (quotas globaux) ─────────────────────────────────────────────

export const fetchCleaningSettings = createAsyncThunk(
    "cleaningDashboard/fetchSettings",
    async (_, { rejectWithValue }) => {
        try {
            return await apiRequest<CleaningSettings>("/api/cleaning/settings/");
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du chargement des quotas.",
            );
        }
    },
);

export const updateCleaningSettings = createAsyncThunk(
    "cleaningDashboard/updateSettings",
    async (payload: Partial<CleaningSettings>, { rejectWithValue }) => {
        try {
            return await apiRequest<CleaningSettings>("/api/cleaning/settings/", {
                method: "PATCH",
                body: JSON.stringify(payload),
            });
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors de l'enregistrement des quotas.",
            );
        }
    },
);

interface CleaningDashboardState {
    dashboard: CleaningDashboard | null;
    dashboardStatus: LoadStatus;
    dashboardError: string | null;
    families: CleaningFamilySummary[];
    familiesStatus: LoadStatus;
    familiesError: string | null;
    familyDetail: CleaningFamilyDetail | null;
    familyDetailStatus: LoadStatus;
    familyDetailError: string | null;
    settings: CleaningSettings | null;
    settingsStatus: LoadStatus;
    settingsError: string | null;
}

const initialState: CleaningDashboardState = {
    dashboard: null,
    dashboardStatus: "idle",
    dashboardError: null,
    families: [],
    familiesStatus: "idle",
    familiesError: null,
    familyDetail: null,
    familyDetailStatus: "idle",
    familyDetailError: null,
    settings: null,
    settingsStatus: "idle",
    settingsError: null,
};

const cleaningDashboardSlice = createSlice({
    name: "cleaningDashboard",
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            // Tableau de bord
            .addCase(fetchCleaningDashboard.pending, (state) => {
                state.dashboardStatus = "loading";
                state.dashboardError = null;
            })
            .addCase(fetchCleaningDashboard.fulfilled, (state, action) => {
                state.dashboardStatus = "succeeded";
                state.dashboard = action.payload;
            })
            .addCase(fetchCleaningDashboard.rejected, (state, action) => {
                state.dashboardStatus = "failed";
                state.dashboardError = action.payload as string;
            })
            // Liste des familles
            .addCase(fetchCleaningDashboardFamilies.pending, (state) => {
                state.familiesStatus = "loading";
                state.familiesError = null;
            })
            .addCase(fetchCleaningDashboardFamilies.fulfilled, (state, action) => {
                state.familiesStatus = "succeeded";
                state.families = action.payload;
            })
            .addCase(fetchCleaningDashboardFamilies.rejected, (state, action) => {
                state.familiesStatus = "failed";
                state.familiesError = action.payload as string;
            })
            // Détail d'une famille
            .addCase(fetchCleaningFamilyDetail.pending, (state) => {
                state.familyDetailStatus = "loading";
                state.familyDetailError = null;
            })
            .addCase(fetchCleaningFamilyDetail.fulfilled, (state, action) => {
                state.familyDetailStatus = "succeeded";
                state.familyDetail = action.payload;
            })
            .addCase(fetchCleaningFamilyDetail.rejected, (state, action) => {
                state.familyDetailStatus = "failed";
                state.familyDetailError = action.payload as string;
            })
            .addCase(updateCleaningFamilyQuotas.fulfilled, (state, action) => {
                state.familyDetail = action.payload;
                const idx = state.families.findIndex((f) => f.id === action.payload.id);
                if (idx >= 0) {
                    state.families[idx] = {
                        ...state.families[idx],
                        quota_menage: action.payload.quota_menage,
                        quota_lessive: action.payload.quota_lessive,
                        quota_menage_override: action.payload.quota_menage_override,
                        quota_lessive_override: action.payload.quota_lessive_override,
                        progress: action.payload.progress,
                    };
                }
            })
            // Paramètres
            .addCase(fetchCleaningSettings.pending, (state) => {
                state.settingsStatus = "loading";
                state.settingsError = null;
            })
            .addCase(fetchCleaningSettings.fulfilled, (state, action) => {
                state.settingsStatus = "succeeded";
                state.settings = action.payload;
            })
            .addCase(fetchCleaningSettings.rejected, (state, action) => {
                state.settingsStatus = "failed";
                state.settingsError = action.payload as string;
            })
            .addCase(updateCleaningSettings.fulfilled, (state, action) => {
                state.settingsStatus = "succeeded";
                state.settings = action.payload;
                state.settingsError = null;
            });
    },
});

export default cleaningDashboardSlice.reducer;
