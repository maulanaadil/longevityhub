import type { MfaEnrollResponse, SignInRequest, SignUpRequest, TokenResponse } from "@repo/contracts";

import { data, http } from "@/config/http";

export const auth = {
  signUp: (body: SignUpRequest) => data(http.post<TokenResponse>("/v1/auth/sign-up", body, { anonymous: true })),
  signIn: (body: SignInRequest) => data(http.post<TokenResponse>("/v1/auth/sign-in", body, { anonymous: true })),
  refresh: (refreshToken: string) =>
    data(http.post<TokenResponse>("/v1/auth/refresh", { refreshToken }, { anonymous: true })),
  signOut: (refreshToken: string) => data(http.post<void>("/v1/auth/sign-out", { refreshToken }, { anonymous: true })),
  enrollMfa: () => data(http.post<MfaEnrollResponse>("/v1/auth/mfa/enroll", {})),
  verifyMfa: (code: string) => data(http.post<TokenResponse>("/v1/auth/mfa/verify", { code })),
};
