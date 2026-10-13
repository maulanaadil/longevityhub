import type { Role, TokenResponse } from "@repo/contracts";

export const ACCESS_COOKIE = "lh_at";
export const REFRESH_COOKIE = "lh_rt";

export const DASHBOARD_ROLES: readonly Role[] = [
  "SUPER_ADMIN_IT",
  "HUB_LEAD",
  "ADMIN_CRM",
  "HEALTH_COACH",
];

export const homePathFor = (roles: readonly Role[]) =>
  roles.some(
    (r) => r === "SUPER_ADMIN_IT" || r === "HUB_LEAD" || r === "ADMIN_CRM",
  )
    ? "/verifications"
    : "/schedules";

export const canUseDashboard = (roles: readonly Role[]) =>
  roles.some((r) => DASHBOARD_ROLES.includes(r));

type CookieWriter = {
  set: (
    name: string,
    value: string,
    options: {
      httpOnly: boolean;
      sameSite: "lax";
      secure: boolean;
      path: string;
      expires: Date;
    },
  ) => unknown;
};

/** Access token expires a little early so a request never reaches the gateway with a token about to lapse. */
export const writeSession = (cookies: CookieWriter, tokens: TokenResponse) => {
  const base = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
  cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...base,
    expires: new Date(new Date(tokens.accessTokenExpiresAt).getTime() - 30_000),
  });
  cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...base,
    expires: new Date(tokens.refreshTokenExpiresAt),
  });
};
