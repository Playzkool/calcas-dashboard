import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { apiRequest } from "../lib/api";
import type {
    CleaningCampaign,
    CleaningFamily,
    CleaningImportReport,
    CleaningSlot,
    CleaningType,
    CleaningTypeCode,
} from "../types";

export interface SlotFilters {
    campaign?: number;
    type?: CleaningTypeCode;
    month?: string;
    family?: number;
}

export const fetchCleaningCampaigns = createAsyncThunk(
    "cleaning/fetchCampaigns",
    async (_, { rejectWithValue }) => {
        try {
            return await apiRequest<CleaningCampaign[]>("/api/cleaning/campaigns/");
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du chargement des campagnes.",
            );
        }
    },
);

export const fetchCleaningFamilies = createAsyncThunk(
    "cleaning/fetchFamilies",
    async (_, { rejectWithValue }) => {
        try {
            return await apiRequest<CleaningFamily[]>("/api/cleaning/families/");
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du chargement des familles.",
            );
        }
    },
);

export const fetchCleaningTypes = createAsyncThunk(
    "cleaning/fetchTypes",
    async (_, { rejectWithValue }) => {
        try {
            return await apiRequest<CleaningType[]>("/api/cleaning/types/");
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du chargement des types.",
            );
        }
    },
);

export const fetchCleaningSlots = createAsyncThunk(
    "cleaning/fetchSlots",
    async (filters: SlotFilters, { rejectWithValue }) => {
        const params = new URLSearchParams();
        if (filters.campaign !== undefined) params.set("campaign", String(filters.campaign));
        if (filters.type !== undefined) params.set("type", filters.type);
        if (filters.month !== undefined) params.set("month", filters.month);
        if (filters.family !== undefined) params.set("family", String(filters.family));
        const qs = params.toString();
        try {
            return await apiRequest<CleaningSlot[]>(`/api/cleaning/slots/${qs ? `?${qs}` : ""}`);
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du chargement des créneaux.",
            );
        }
    },
);

export const createCleaningSlot = createAsyncThunk(
    "cleaning/createSlot",
    async (
        payload: { date: string; type: CleaningTypeCode; campaign?: number },
        { rejectWithValue },
    ) => {
        try {
            return await apiRequest<CleaningSlot>("/api/cleaning/slots/", {
                method: "POST",
                body: JSON.stringify(payload),
            });
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors de la création du créneau.",
            );
        }
    },
);

export const deleteCleaningSlot = createAsyncThunk(
    "cleaning/deleteSlot",
    async (id: number, { rejectWithValue }) => {
        try {
            await apiRequest<void>(`/api/cleaning/slots/${id}/`, { method: "DELETE" });
            return id;
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors de la suppression.",
            );
        }
    },
);

export const assignCleaningFamily = createAsyncThunk(
    "cleaning/assignFamily",
    async (payload: { slot: number; family: number }, { rejectWithValue }) => {
        try {
            const res = await apiRequest<{ slot: CleaningSlot }>("/api/cleaning/assignments/", {
                method: "POST",
                body: JSON.stringify(payload),
            });
            return res.slot;
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors de l'affectation.",
            );
        }
    },
);

export const unassignCleaningFamily = createAsyncThunk(
    "cleaning/unassignFamily",
    async (id: number, { rejectWithValue }) => {
        try {
            await apiRequest<void>(`/api/cleaning/assignments/${id}/`, { method: "DELETE" });
            return id;
        } catch (e) {
            return rejectWithValue(
                e instanceof Error ? e.message : "Erreur lors du désaffectation.",
            );
        }
    },
);

export const importCleaningFile = createAsyncThunk(
    "cleaning/import",
    async (file: File, { rejectWithValue }) => {
        const form = new FormData();
        form.append("file", file);
        try {
            return await apiRequest<CleaningImportReport>("/api/cleaning/slots/import/", {
                method: "POST",
                body: form,
            });
        } catch (e) {
            return rejectWithValue(e instanceof Error ? e.message : "Erreur lors de l'import.");
        }
    },
);

interface CleaningState {
    campaigns: CleaningCampaign[];
    families: CleaningFamily[];
    types: CleaningType[];
    slots: CleaningSlot[];
    status: "idle" | "loading" | "succeeded" | "failed";
    error: string | null;
}

const initialState: CleaningState = {
    campaigns: [],
    families: [],
    types: [],
    slots: [],
    status: "idle",
    error: null,
};

const cleaningSlice = createSlice({
    name: "cleaning",
    initialState,
    reducers: {
        resetCleaning(state) {
            state.campaigns = [];
            state.families = [];
            state.types = [];
            state.slots = [];
            state.status = "idle";
            state.error = null;
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchCleaningCampaigns.fulfilled, (state, action) => {
                state.campaigns = action.payload;
            })
            .addCase(fetchCleaningFamilies.fulfilled, (state, action) => {
                state.families = action.payload;
            })
            .addCase(fetchCleaningTypes.fulfilled, (state, action) => {
                state.types = action.payload;
            })
            .addCase(fetchCleaningSlots.pending, (state) => {
                state.status = "loading";
                state.error = null;
            })
            .addCase(fetchCleaningSlots.fulfilled, (state, action) => {
                state.status = "succeeded";
                state.slots = action.payload;
            })
            .addCase(fetchCleaningSlots.rejected, (state, action) => {
                state.status = "failed";
                state.error = action.payload as string;
            })
            .addCase(assignCleaningFamily.fulfilled, (state, action) => {
                const idx = state.slots.findIndex((s) => s.id === action.payload.id);
                if (idx >= 0) state.slots[idx] = action.payload;
            })
            .addCase(unassignCleaningFamily.fulfilled, (state, action) => {
                const slot = state.slots.find((s) =>
                    s.assignments.some((a) => a.id === action.payload),
                );
                if (slot) {
                    slot.assignments = slot.assignments.filter((a) => a.id !== action.payload);
                    // Un binôme qui perd une famille laisse l'autre en solo (part 1).
                    if (slot.assignments.length === 1) slot.assignments[0].share = 1;
                    slot.status = slot.assignments.length ? "affecte" : "a_affecter";
                }
            })
            .addCase(deleteCleaningSlot.fulfilled, (state, action) => {
                state.slots = state.slots.filter((s) => s.id !== action.payload);
            });
    },
});

export const { resetCleaning } = cleaningSlice.actions;
export default cleaningSlice.reducer;
