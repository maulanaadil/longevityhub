import { z } from "zod";
import { AccountStatus, HubStatus, HubTimezone, Role } from "./enums";

export const Password = z
  .string()
  .min(10, "Kata sandi minimal 10 karakter")
  .max(128, "Kata sandi maksimal 128 karakter");

/** Accepts local (08xx) or international (+62…) formats; normalised to E.164 by the service. */
export const PhoneInput = z.string().trim().min(8).max(20);

export const AccessTokenClaims = z.object({
  sub: z.uuid(),
  roles: z.array(Role),
  hubIds: z.array(z.uuid()),
  memberId: z.uuid().nullable(),
  mfa: z.boolean(),
  tv: z.number().int(),
});
export type AccessTokenClaims = z.infer<typeof AccessTokenClaims>;

export const SignUpRequest = z.object({
  phone: PhoneInput,
  email: z.email().optional(),
  password: Password,
});
export type SignUpRequest = z.infer<typeof SignUpRequest>;

export const SignInRequest = z.object({
  identifier: z.string().trim().min(3).describe("Phone number or email"),
  password: z.string().min(1),
  totpCode: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});
export type SignInRequest = z.infer<typeof SignInRequest>;

export const RefreshRequest = z.object({ refreshToken: z.string().min(20) });
export type RefreshRequest = z.infer<typeof RefreshRequest>;

export const RoleAssignmentView = z.object({
  id: z.uuid(),
  role: Role,
  hubId: z.uuid().nullable(),
  effectiveFrom: z.string(),
  effectiveTo: z.string().nullable(),
});
export type RoleAssignmentView = z.infer<typeof RoleAssignmentView>;

export const MeResponse = z.object({
  id: z.uuid(),
  name: z
    .string()
    .nullable()
    .describe("Staff display name; members have theirs in the member profile"),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  status: AccountStatus,
  roles: z.array(Role),
  hubIds: z.array(z.uuid()),
  assignments: z.array(RoleAssignmentView),
  memberId: z.uuid().nullable(),
  mfaEnabled: z.boolean(),
});
export type MeResponse = z.infer<typeof MeResponse>;

export const TokenResponse = z.object({
  accessToken: z.string(),
  accessTokenExpiresAt: z.string(),
  refreshToken: z.string(),
  refreshTokenExpiresAt: z.string(),
  mfaPending: z
    .boolean()
    .describe("True when a staff user still has to enroll MFA"),
  user: MeResponse,
});
export type TokenResponse = z.infer<typeof TokenResponse>;

export const MfaEnrollResponse = z.object({
  secret: z.string(),
  otpauthUrl: z.string(),
});
export type MfaEnrollResponse = z.infer<typeof MfaEnrollResponse>;

export const MfaVerifyRequest = z.object({ code: z.string().regex(/^\d{6}$/) });
export type MfaVerifyRequest = z.infer<typeof MfaVerifyRequest>;

export const AcceptInvitationRequest = z.object({
  token: z.string().min(20),
  password: Password,
});

export const ResetPasswordRequest = z.object({
  token: z.string().min(20),
  newPassword: Password,
});

export const ReasonRequest = z.object({
  reason: z.string().trim().min(3).max(500),
});
export type ReasonRequest = z.infer<typeof ReasonRequest>;

export const HubView = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  address: z.string().nullable(),
  city: z.string().nullable(),
  timezone: HubTimezone,
  status: HubStatus,
  version: z.number().int(),
});
export type HubView = z.infer<typeof HubView>;

export const CreateHubRequest = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}\d{2}$/, "Kode hub: 3 huruf + 2 angka, contoh JKT01"),
  name: z.string().trim().min(3).max(120),
  address: z.string().trim().max(500).optional(),
  city: z.string().trim().max(120).optional(),
  timezone: HubTimezone.default("Asia/Jakarta"),
});

export const UpdateHubRequest = CreateHubRequest.omit({ code: true })
  .partial()
  .extend({ status: HubStatus.optional() });

export const StaffInvitationRequest = z
  .object({
    email: z.email().optional(),
    phone: PhoneInput.optional(),
    role: Role.exclude(["MEMBER"]),
    hubId: z.uuid().optional(),
  })
  .refine((v) => v.email || v.phone, {
    message: "Email atau telepon wajib diisi",
  });

export const StaffInvitationResponse = z.object({
  invitationId: z.uuid(),
  userId: z.uuid(),
  token: z.string(),
  expiresAt: z.string(),
});

export const AssignRoleRequest = z.object({
  role: Role.exclude(["MEMBER"]),
  hubId: z.uuid().optional(),
  effectiveFrom: z.iso.datetime({ offset: true }).optional(),
  effectiveTo: z.iso.datetime({ offset: true }).optional(),
});

export const ResetLinkResponse = z.object({
  token: z.string(),
  expiresAt: z.string(),
});

export const StaffUserView = z.object({
  id: z.uuid(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  status: AccountStatus,
  assignments: z.array(RoleAssignmentView),
});
