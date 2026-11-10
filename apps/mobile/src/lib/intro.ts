import type { TokenResponse } from "@repo/contracts";
import { File, Paths } from "expo-file-system";
import { create } from "zustand";

/** Per account and device, so each account sees the intro once on every phone it signs in on. */
const seenMarker = (userId: string) => new File(Paths.document, `logo-intro-${userId}.marker`);

interface IntroState {
  userId: string | null;
  /** The held-back session commit; mounting the app while the logo assembles would stall the build-up. */
  enter: (() => Promise<void>) | null;
  saving: Promise<void> | null;
  /** A restored session never calls this, so only an explicit sign-in plays the intro. */
  start: (tokens: TokenResponse, enter: () => Promise<void>) => Promise<void>;
  commit: () => Promise<void>;
  finish: () => Promise<void>;
  reset: () => void;
}

const IDLE = { userId: null, enter: null, saving: null };

export const useIntro = create<IntroState>((set, get) => ({
  ...IDLE,
  start: (tokens, enter) => {
    const userId = tokens.user.id;
    if (seenMarker(userId).exists) {
      set(IDLE);
      return enter();
    }
    if (tokens.mfaPending) {
      set({ ...IDLE, userId });
      return enter();
    }
    return new Promise((resolve, reject) =>
      set({
        ...IDLE,
        userId,
        enter: () =>
          enter().then(resolve, (error: unknown) => {
            set(IDLE);
            reject(error);
          }),
      }),
    );
  },
  commit: () => {
    const { enter, saving } = get();
    if (saving) return saving;
    if (!enter) return Promise.resolve();
    const saved = enter().finally(() => set({ enter: null, saving: null }));
    set({ saving: saved });
    return saved;
  },
  finish: async () => {
    await get().commit();
    const { userId } = get();
    if (userId) {
      const marker = seenMarker(userId);
      if (!marker.exists) marker.create();
    }
    set({ userId: null });
  },
  reset: () => set(IDLE),
}));
