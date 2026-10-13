import type { Sex, TokenResponse } from "@repo/contracts";
import { create } from "zustand";

export type OnboardingDraft = {
  fullName: string;
  /** `YYYY-MM-DD`; empty until the member picks a date. */
  birthDate: string;
  sex: Sex | null;
  hubId: string | null;
  phone: string;
  email: string;
  password: string;
  /** Kept after a successful sign-up so a failed profile submit can be retried without signing up again. */
  pendingTokens: TokenResponse | null;
};

const EMPTY: OnboardingDraft = {
  fullName: "",
  birthDate: "",
  sex: null,
  hubId: null,
  phone: "",
  email: "",
  password: "",
  pendingTokens: null,
};

type OnboardingState = OnboardingDraft & {
  set: (patch: Partial<OnboardingDraft>) => void;
  reset: () => void;
};

export const useOnboarding = create<OnboardingState>((set) => ({
  ...EMPTY,
  set: (patch) => set(patch),
  reset: () => set(EMPTY),
}));
