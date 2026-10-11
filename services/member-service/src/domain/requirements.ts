import type {
  GapSide,
  RegistrationSection,
  RegistrationStatus,
  RequirementCode,
} from "@repo/contracts";

export interface RequirementRule {
  code: RequirementCode;
  side: GapSide;
  description: string;
}

/** Snapshot of everything the rules look at (built from the database). */
export interface RegistrationSnapshot {
  hubId: string | null;
  fullName: string | null;
  birthDate: string | null;
  sex: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  identityType: string | null;
  hasIdentityNumber: boolean;
  identityDocumentUploaded: boolean;
  emergencyContactCount: number;
  /** Ids of mandatory consent texts currently in force. */
  mandatoryConsentTextIds: string[];
  /** Id of the HAK_KEWAJIBAN text currently in force (null when none is configured). */
  rightsTextId: string | null;
  /** Consent text ids with a current (latest, not withdrawn) SETUJU decision. */
  agreedConsentTextIds: string[];
  phoneVerified: boolean;
  identityChecked: boolean;
  teachBackDone: boolean;
  openDuplicates: number;
}

const checks: Record<RequirementCode, (s: RegistrationSnapshot) => boolean> = {
  PROFIL_WAJIB: (s) =>
    !!(
      s.hubId &&
      s.fullName &&
      s.birthDate &&
      s.sex &&
      s.phone &&
      s.address &&
      s.city &&
      s.province
    ),
  IDENTITAS: (s) => !!s.identityType && s.hasIdentityNumber,
  DOKUMEN_IDENTITAS: (s) => s.identityDocumentUploaded,
  KONTAK_DARURAT: (s) => s.emergencyContactCount >= 1,
  PERSETUJUAN_WAJIB: (s) =>
    s.mandatoryConsentTextIds.every((id) =>
      s.agreedConsentTextIds.includes(id),
    ),
  HAK_KEWAJIBAN_DIBACA: (s) =>
    !s.rightsTextId || s.agreedConsentTextIds.includes(s.rightsTextId),
  KONTAK_TERVERIFIKASI: (s) => s.phoneVerified,
  IDENTITAS_DIPERIKSA: (s) => s.identityChecked,
  TEACH_BACK: (s) => s.teachBackDone,
  TIDAK_ADA_DUPLIKAT_TERBUKA: (s) => s.openDuplicates === 0,
};

/** Returns the rules that are not met, optionally only for one side. */
export const unmetRequirements = (
  rules: RequirementRule[],
  snapshot: RegistrationSnapshot,
  side?: GapSide,
) =>
  rules.filter((r) => (!side || r.side === side) && !checks[r.code](snapshot));

/** Registration section the member must fix for a requirement (used in the app). */
export const SECTION_FOR_REQUIREMENT: Partial<
  Record<RequirementCode, RegistrationSection>
> = {
  PROFIL_WAJIB: "identity",
  IDENTITAS: "identity",
  DOKUMEN_IDENTITAS: "documents",
  KONTAK_DARURAT: "emergency-contacts",
  PERSETUJUAN_WAJIB: "consents",
  HAK_KEWAJIBAN_DIBACA: "consents",
};

const ALL_SECTIONS: RegistrationSection[] = [
  "hub",
  "identity",
  "contact",
  "address",
  "community-origin",
  "preferences",
  "interest",
  "emergency-contacts",
  "documents",
  "consents",
];

/** BELUM_LENGKAP: everything. PERLU_PERBAIKAN: only sections the reviewer flagged. Otherwise: nothing. */
export const editableSections = (
  status: RegistrationStatus,
  fixNotes: Record<string, string> | null,
): RegistrationSection[] => {
  if (status === "BELUM_LENGKAP") return ALL_SECTIONS;
  if (status === "PERLU_PERBAIKAN")
    return ALL_SECTIONS.filter((s) => fixNotes && s in fixNotes);
  return [];
};
