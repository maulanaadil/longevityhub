import { z } from "zod";
import { paginated, PaginationQuery } from "./common";
import {
  BillingPeriod,
  HubTimezone,
  InvoiceStatus,
  PaymentMethod,
  ProofStatus,
} from "./enums";

export const PROOF_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;
export const PROOF_MAX_BYTES = 10 * 1024 * 1024;

export const CreateInvoiceRequest = z.object({
  packageId: z.uuid(),
  period: BillingPeriod,
});
export type CreateInvoiceRequest = z.infer<typeof CreateInvoiceRequest>;

export const ProofUploadRequest = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum(PROOF_CONTENT_TYPES),
  sizeBytes: z.number().int().positive().max(PROOF_MAX_BYTES),
});
export type ProofUploadRequest = z.infer<typeof ProofUploadRequest>;

export const ProofUploadResponse = z.object({
  proofId: z.uuid(),
  uploadUrl: z.string(),
  method: z
    .enum(["PUT", "POST"])
    .describe("PUT on GCS, POST on the local emulator"),
  headers: z.record(z.string(), z.string()),
  expiresAt: z.string(),
});
export type ProofUploadResponse = z.infer<typeof ProofUploadResponse>;

export const ProofView = z.object({
  proofId: z.uuid(),
  status: ProofStatus,
  fileName: z.string(),
  contentType: z.string(),
  uploadedAt: z.string(),
  rejectionReason: z.string().nullable(),
  reviewedAt: z.string().nullable(),
});
export type ProofView = z.infer<typeof ProofView>;

export const PaymentInstructions = z.object({
  bankName: z.string(),
  accountNumber: z.string(),
  accountHolder: z.string(),
  note: z.string(),
});
export type PaymentInstructions = z.infer<typeof PaymentInstructions>;

export const InvoiceView = z.object({
  invoiceId: z.uuid(),
  invoiceNumber: z.string(),
  profileId: z.uuid(),
  status: InvoiceStatus,
  packageId: z.uuid(),
  packageCode: z.string(),
  packageName: z.string(),
  period: BillingPeriod,
  price: z.number().int(),
  discountPercent: z.number().int(),
  total: z.number().int(),
  createdAt: z.string(),
  paidAt: z.string().nullable(),
  paymentMethod: PaymentMethod.nullable(),
  onlinePayment: z
    .object({
      orderId: z.string(),
      expiresAt: z.string(),
      paymentType: z.string().nullable(),
    })
    .nullable()
    .describe("The Midtrans checkout still open for this invoice"),
  verificationDueAt: z.string().nullable(),
  overdue: z.boolean(),
  proofs: z.array(ProofView),
  paymentInstructions: PaymentInstructions,
});
export type InvoiceView = z.infer<typeof InvoiceView>;

export const InvoiceQueueQuery = PaginationQuery.extend({
  status: InvoiceStatus.default("MENUNGGU_VERIFIKASI"),
});
export type InvoiceQueueQuery = z.infer<typeof InvoiceQueueQuery>;

export const InvoiceQueueItem = z.object({
  invoiceId: z.uuid(),
  invoiceNumber: z.string(),
  profileId: z.uuid(),
  fullName: z.string(),
  memberNumber: z.string().nullable(),
  hubName: z.string().nullable(),
  hubTimezone: HubTimezone,
  packageName: z.string(),
  period: BillingPeriod,
  total: z.number().int(),
  status: InvoiceStatus,
  createdAt: z.string(),
  verificationDueAt: z.string().nullable(),
  overdue: z.boolean(),
});
export type InvoiceQueueItem = z.infer<typeof InvoiceQueueItem>;
export const InvoiceQueueResponse = paginated(InvoiceQueueItem);
export type InvoiceQueueResponse = z.infer<typeof InvoiceQueueResponse>;

export const StaffInvoiceView = InvoiceView.extend({
  fullName: z.string(),
  memberNumber: z.string().nullable(),
  hubName: z.string().nullable(),
  hubTimezone: HubTimezone,
  proofDownloadUrl: z
    .string()
    .nullable()
    .describe("Short-lived URL of the latest proof"),
});
export type StaffInvoiceView = z.infer<typeof StaffInvoiceView>;

export const RejectProofRequest = z.object({
  reason: z.string().trim().min(5).max(500),
});
export type RejectProofRequest = z.infer<typeof RejectProofRequest>;

export const MidtransPaymentResponse = z.object({
  orderId: z.string(),
  token: z.string(),
  redirectUrl: z.string().describe("Midtrans Snap payment page"),
  expiresAt: z.string(),
});
export type MidtransPaymentResponse = z.infer<typeof MidtransPaymentResponse>;

/** Midtrans HTTP notification; amounts and codes arrive as strings and are signed as such. */
export const MidtransNotification = z.looseObject({
  order_id: z.string().min(1).max(50),
  status_code: z.string(),
  gross_amount: z.string(),
  signature_key: z.string(),
  transaction_status: z.string(),
});
export type MidtransNotification = z.infer<typeof MidtransNotification>;

export const MidtransNotificationAck = z.object({ received: z.literal(true) });
export type MidtransNotificationAck = z.infer<typeof MidtransNotificationAck>;
