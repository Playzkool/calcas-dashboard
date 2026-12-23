import * as z from 'zod'

export type UserRole = 'legal_representative' | 'registration_supervisor' | 'menage_team'

export interface AuthUser {
    username: string
    role: UserRole
    roles?: UserRole[]
}

// ─── Emergency contact ────────────────────────────────────────────────────────
export const EmergencyContactSchema = z.object({
    name: z.string().min(1),
    phone: z.string().min(1),
    relation: z.string().optional(),
})
export type EmergencyContact = z.infer<typeof EmergencyContactSchema>

// ─── Authorized pickup person ─────────────────────────────────────────────────
export const AuthorizedPickupPersonSchema = z.object({
    name: z.string().min(1),
    relation: z.string().optional(),
    phone: z.string().optional(),
    address: z.string().optional(),
})
export type AuthorizedPickupPerson = z.infer<typeof AuthorizedPickupPersonSchema>

// ─── Diseases history ─────────────────────────────────────────────────────────
export const DiseasesHistorySchema = z.object({
    angine: z.boolean().optional(),
    asthme: z.boolean().optional(),
    coqueluche: z.boolean().optional(),
    oreillons: z.boolean().optional(),
    otites: z.boolean().optional(),
    rhumatisme: z.boolean().optional(),
    rougeole: z.boolean().optional(),
    rubeole: z.boolean().optional(),
    scarlatine: z.boolean().optional(),
    varicelle: z.boolean().optional(),
})
export type DiseasesHistory = z.infer<typeof DiseasesHistorySchema>

// ─── Registration form ────────────────────────────────────────────────────────
export const RegistrationFormSchema = z.object({
    // Child info
    firstname: z.string().min(1, "Prénom requis"),
    lastname: z.string().min(1, "Nom requis"),
    birth_date: z.coerce.date(),
    birth_place: z.string().optional(),
    postal_code: z.string().optional(),
    nationality: z.string().optional(),
    address: z.string().optional(),
    grade: z.number(),

    // Family situation
    family_situation: z.enum(["married_or_cohabiting", "divorced_or_separated", "single_parent"]).optional(),
    siblings_brothers: z.coerce.number().int().min(0).optional(),
    siblings_sisters: z.coerce.number().int().min(0).optional(),
    siblings_names: z.string().optional(),

    // Documents
    photo: z.instanceof(File).optional(),
    document: z.instanceof(File).optional(),
    document_2: z.instanceof(File).optional(),
    document_3: z.instanceof(File).optional(),
    document_4: z.instanceof(File).optional(),
    document_5: z.instanceof(File).optional(),
    document_6: z.instanceof(File).optional(),
    document_7: z.instanceof(File).optional(),
    document_8: z.instanceof(File).optional(),
    document_9: z.instanceof(File).optional(),
    document_10: z.instanceof(File).optional(),
    vaccination_document: z.instanceof(File).optional(),
    insurance_document: z.instanceof(File).optional(),
    divorce_judgment: z.instanceof(File).optional(),

    // Fiche sanitaire
    other_vaccines: z.string().optional(),
    diseases_history: DiseasesHistorySchema.optional(),
    samu_authorized: z.boolean().optional(),
    emergency_contacts: z.array(EmergencyContactSchema).optional(),
    allergies_info: z.string().optional(),

    // Sortie pédagogique
    school_trips_authorized: z.boolean().optional(),
    doctor_name_phone: z.string().optional(),

    // Droit à l'image
    image_rights_authorized: z.boolean().optional(),

    // Personnes autorisées à récupérer l'enfant
    authorized_pickup_persons: z.array(AuthorizedPickupPersonSchema).optional(),

    // Charte
    charter_accepted: z.boolean().optional(),
})

export type RegistrationFormType = z.infer<typeof RegistrationFormSchema>
export type RegistrationFormInputType = z.input<typeof RegistrationFormSchema>

// ─── Profile form (LegalRepresentative) ──────────────────────────────────────
export const ProfileFormSchema = z.object({
    firstname: z.string().optional(),
    lastname: z.string().optional(),
    birth_date: z.string().optional(),
    address: z.string().optional(),
    phone_home: z.string().optional(),
    phone_mobile: z.string().optional(),
    phone_work: z.string().optional(),
    profession: z.string().optional(),
    has_parental_authority: z.boolean().optional(),
    insurance_reference: z.string().optional(),
    coordinates_sharing_authorized: z.boolean().optional(),
    pool_accompaniment: z.boolean().optional(),
    pool_attestation: z.instanceof(File).optional(),
})

export type ProfileFormType = z.infer<typeof ProfileFormSchema>

export interface ProfileData {
    email: string
    firstname: string | null
    lastname: string | null
    birth_date: string | null
    address: string | null
    phone_home: string | null
    phone_mobile: string | null
    phone_work: string | null
    profession: string | null
    has_parental_authority: boolean | null
    insurance_reference: string | null
    coordinates_sharing_authorized: boolean | null
    pool_accompaniment: boolean
    pool_attestation: string | null
}

// ─── Registration detail (supervisor view) ───────────────────────────────────

export interface LegalRepresentativeDetail {
    id: number
    email: string
    username: string
    firstname: string | null
    lastname: string | null
    birth_date: string | null
    address: string | null
    phone_home: string | null
    phone_mobile: string | null
    phone_work: string | null
    profession: string | null
    has_parental_authority: boolean | null
    insurance_reference: string | null
    coordinates_sharing_authorized: boolean | null
    pool_accompaniment: boolean
    pool_attestation_url: string | null
}

export interface RegistrationDetail {
    id: number
    // Élève
    firstname: string
    lastname: string
    birth_date: string
    birth_place: string | null
    postal_code: string | null
    nationality: string | null
    address: string | null
    grade: number
    grade_label: string
    family_situation: string | null
    siblings_brothers: number | null
    siblings_sisters: number | null
    siblings_names: string | null
    // Documents
    photo_url: string | null
    document_url: string | null
    document_2_url: string | null
    document_3_url: string | null
    document_4_url: string | null
    document_5_url: string | null
    document_6_url: string | null
    document_7_url: string | null
    document_8_url: string | null
    document_9_url: string | null
    document_10_url: string | null
    vaccination_document_url: string | null
    insurance_document_url: string | null
    divorce_judgment_url: string | null
    // Fiche sanitaire
    other_vaccines: string | null
    diseases_history: Record<string, boolean>
    samu_authorized: boolean | null
    emergency_contacts: Array<{ name: string; phone: string; relation?: string }>
    allergies_info: string | null
    // Autorisations
    school_trips_authorized: boolean | null
    doctor_name_phone: string | null
    image_rights_authorized: boolean | null
    authorized_pickup_persons: Array<{
        name: string
        relation?: string
        phone?: string
        address?: string
    }>
    // Charte
    charter_accepted: boolean
    // Statut
    is_closed: boolean
    // Représentants légaux
    legal_representatives: LegalRepresentativeDetail[]
}


// ─── Module Ménage — calendrier des créneaux ─────────────────────────────────

export type CleaningSlotStatus = 'a_affecter' | 'affecte' | 'realise'

export type CleaningTypeCode = 'menage' | 'lessive'

export interface CleaningType {
    id: number
    code: CleaningTypeCode
    label: string
    allows_binome: boolean
}

export interface CleaningFamilyMember {
    id: number
    firstname: string
    lastname: string
}

export interface CleaningFamily {
    id: number
    name: string
    is_single_parent: boolean
    members: CleaningFamilyMember[]
}

export interface CleaningCampaign {
    id: number
    name: string
    start_date: string
    end_date: string
    is_active: boolean
}

export interface CleaningAssignment {
    id: number
    family: { id: number; name: string }
    share: number
}

export interface CleaningSlot {
    id: number
    date: string
    slot_type: CleaningType
    campaign: number
    status: CleaningSlotStatus
    is_past: boolean
    assignments: CleaningAssignment[]
}

export interface CleaningImportReport {
    created_menage: number
    created_lessive: number
    skipped_menage: number
    skipped_lessive: number
    campaign: { id: number; name: string }
}

// ─── Module Ménage — étape 2 (quotas, familles, tableau de bord) ─────────────

export type CleaningProgressStatus = 'termine' | 'planifie' | 'non_planifie'

export interface CleaningProgress {
    realise: number
    planifie: number
    attendu: number
    status: CleaningProgressStatus
}

export interface CleaningFamilyProgress {
    menage: CleaningProgress
    lessive: CleaningProgress
}

export interface CleaningFamilySummary {
    id: number
    name: string
    is_single_parent: boolean
    parents: string[]
    pupils: string[]
    quota_menage: number
    quota_lessive: number
    quota_menage_override: number | null
    quota_lessive_override: number | null
    progress: CleaningFamilyProgress
}

export type CleaningFamilyAssignmentState = 'realise' | 'a_venir'

export interface CleaningFamilyAssignmentDetail {
    id: number
    slot_id: number
    date: string
    slot_type: CleaningTypeCode
    slot_type_label: string
    part: number
    state: CleaningFamilyAssignmentState
}

export interface CleaningFamilyDetail extends CleaningFamilySummary {
    assignments: CleaningFamilyAssignmentDetail[]
}

export interface CleaningSettings {
    quota_menage: number
    quota_lessive: number
}

export interface CleaningDashboardProgressType {
    total: number
    assigned: number
    unassigned: number
}

export interface CleaningDashboardAlertSlot {
    id: number
    date: string
    slot_type: CleaningTypeCode
    slot_type_label: string
}

export interface CleaningDashboard {
    campaign: { id: number; name: string } | null
    kpis: {
        total_slots: number
        assigned_slots: number
        unassigned_slots: number
        active_families: number
    }
    progress: {
        menage: CleaningDashboardProgressType
        lessive: CleaningDashboardProgressType
    }
    alerts: {
        unassigned_next_two_weeks: { menage: number; lessive: number }
        unassigned_slots: CleaningDashboardAlertSlot[]
    }
}
