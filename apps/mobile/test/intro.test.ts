import type { TokenResponse } from "@repo/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";

const markers = new Set<string>();
vi.mock("expo-file-system", () => ({
  Paths: { document: "docs" },
  File: class {
    constructor(
      _dir: string,
      private name: string,
    ) {}
    get exists() {
      return markers.has(this.name);
    }
    create() {
      markers.add(this.name);
    }
  },
}));

const { useIntro } = await import("@/lib/intro");

const tokens = (mfaPending = false, id = "user-1") => ({ user: { id }, mfaPending }) as TokenResponse;

describe("useIntro", () => {
  beforeEach(() => {
    markers.clear();
    useIntro.getState().reset();
  });

  it("holds the session until the logo has assembled", async () => {
    const enter = vi.fn(async () => undefined);
    let signedIn = false;
    const signIn = useIntro
      .getState()
      .start(tokens(), enter)
      .then(() => (signedIn = true));

    await Promise.resolve();
    expect(enter).not.toHaveBeenCalled();
    expect(useIntro.getState().userId).toBe("user-1");

    useIntro.getState().commit();
    useIntro.getState().commit();
    await signIn;
    expect(enter).toHaveBeenCalledTimes(1);
    expect(signedIn).toBe(true);
  });

  it("stays on screen until the commit has finished", async () => {
    let finishCommit = () => {};
    const enter = () => new Promise<void>((resolve) => (finishCommit = resolve));
    const signIn = useIntro.getState().start(tokens(), enter);

    useIntro.getState().commit();
    expect(useIntro.getState().enter).not.toBeNull();

    finishCommit();
    await signIn;
    await Promise.resolve();
    expect(useIntro.getState().enter).toBeNull();
  });

  it("signs in at once and plays nothing for an account that has seen it", async () => {
    useIntro.getState().start(tokens(), async () => undefined);
    await useIntro.getState().finish();

    const enter = vi.fn(async () => undefined);
    await useIntro.getState().start(tokens(), enter);
    expect(enter).toHaveBeenCalledTimes(1);
    expect(useIntro.getState().userId).toBeNull();
  });

  it("lets staff reach the MFA setup first and plays the intro afterwards", async () => {
    const enter = vi.fn(async () => undefined);
    await useIntro.getState().start(tokens(true), enter);
    expect(enter).toHaveBeenCalledTimes(1);
    expect(useIntro.getState()).toMatchObject({ userId: "user-1", enter: null });
  });

  it("commits a held session when the intro is skipped", async () => {
    const enter = vi.fn(async () => undefined);
    const signIn = useIntro.getState().start(tokens(), enter);

    await useIntro.getState().finish();
    await signIn;
    expect(enter).toHaveBeenCalledTimes(1);
    expect(useIntro.getState().userId).toBeNull();
  });

  it("forgets an unfinished intro when the next account has already seen it", async () => {
    await useIntro.getState().start(tokens(true, "staff-1"), async () => undefined);
    markers.add("logo-intro-member-1.marker");

    await useIntro.getState().start(tokens(false, "member-1"), async () => undefined);
    expect(useIntro.getState().userId).toBeNull();
  });

  it("drops the intro when the session cannot be saved", async () => {
    const signIn = useIntro.getState().start(tokens(), async () => {
      throw new Error("keychain unavailable");
    });

    useIntro.getState().commit();
    await expect(signIn).rejects.toThrow("keychain unavailable");
    expect(useIntro.getState()).toMatchObject({ userId: null, enter: null });
  });

  it("marks the intro as seen only once the session has been saved", async () => {
    const signIn = useIntro.getState().start(tokens(), async () => {
      throw new Error("keychain unavailable");
    });

    await useIntro.getState().finish();
    await expect(signIn).rejects.toThrow("keychain unavailable");
    expect(markers.has("logo-intro-user-1.marker")).toBe(false);
  });
});
