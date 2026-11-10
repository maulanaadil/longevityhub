import { isStaffRole, type MeResponse, type Role, type TokenResponse } from "@repo/contracts";
import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import { useIntro } from "@/lib/intro";

const REFRESH_KEY = "lh.refreshToken";
const USER_KEY = "lh.user";

/**
 * iOS keeps Keychain items (SecureStore) after the app is deleted. A marker in the app's own
 * container tells a fresh install apart, so a reinstall never resumes the previous session.
 */
const clearSessionAfterReinstall = async () => {
  const marker = new File(Paths.document, "installation.marker");
  if (marker.exists) return;
  await SecureStore.deleteItemAsync(REFRESH_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
  marker.create();
};

interface SessionState {
  hydrated: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  user: MeResponse | null;
  mfaPending: boolean;
  setTokens: (tokens: TokenResponse) => Promise<void>;
  setUser: (user: MeResponse) => void;
  signOut: () => Promise<void>;
  hydrate: () => Promise<void>;
}

export const useSession = create<SessionState>((set, get) => ({
  hydrated: false,
  accessToken: null,
  refreshToken: null,
  user: null,
  mfaPending: false,

  setTokens: async (tokens) => {
    await SecureStore.setItemAsync(REFRESH_KEY, tokens.refreshToken);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(tokens.user));
    set({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: tokens.user,
      mfaPending: tokens.mfaPending,
    });
  },

  setUser: (user) => set({ user }),

  signOut: async () => {
    const { refreshToken, accessToken } = get();
    if (accessToken) {
      const { unregisterPush } = await import("@/lib/push");
      await unregisterPush(accessToken);
    }
    set({ accessToken: null, refreshToken: null, user: null, mfaPending: false });
    useIntro.getState().reset();
    await SecureStore.deleteItemAsync(REFRESH_KEY);
    await SecureStore.deleteItemAsync(USER_KEY);
    if (refreshToken) {
      const { api } = await import("@/services");
      api.identity.v1.auth.signOut(refreshToken).catch(() => undefined);
    }
  },

  hydrate: async () => {
    await clearSessionAfterReinstall();
    const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
    if (!refreshToken) {
      set({ hydrated: true });
      return;
    }
    try {
      const { api } = await import("@/services");
      const tokens = await api.identity.v1.auth.refresh(refreshToken);
      await get().setTokens(tokens);
    } catch {
      await SecureStore.deleteItemAsync(REFRESH_KEY);
      await SecureStore.deleteItemAsync(USER_KEY);
    } finally {
      set({ hydrated: true });
    }
  },
}));

/** Admin CRM and Hub Lead are one stakeholder (Admin Hub); SUPER_ADMIN_IT may do the same work. */
const HUB_ADMIN_ROLES: Role[] = ["ADMIN_CRM", "HUB_LEAD", "SUPER_ADMIN_IT"];

export const useRole = () => {
  const user = useSession((s) => s.user);
  const mfaPending = useSession((s) => s.mfaPending);
  const roles = user?.roles ?? [];
  const staff = roles.some(isStaffRole);
  return {
    signedIn: !!user,
    isMember: !!user && !staff && roles.includes("MEMBER"),
    isStaff: !!user && staff && !mfaPending,
    mfaPending: !!user && staff && mfaPending,
    isHubAdmin: roles.some((r) => HUB_ADMIN_ROLES.includes(r)),
    isDoctor: roles.includes("DOKTER"),
    isCoach: roles.includes("HEALTH_COACH"),
    user,
  };
};
