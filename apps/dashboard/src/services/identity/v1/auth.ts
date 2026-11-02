import type { SignInRequest, TokenResponse } from "@repo/contracts";

import { http } from "@/config/http";

export const auth = {
  signIn: (body: SignInRequest) =>
    http.post<TokenResponse>("/v1/auth/sign-in", body, { anonymous: true }),
  signOut: (refreshToken: string) =>
    http.post<void>("/v1/auth/sign-out", { refreshToken }, { anonymous: true }),
};
