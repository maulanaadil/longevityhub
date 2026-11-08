import { createRoute } from "@hono/zod-openapi";
import {
  CreateInvoiceRequest,
  InvoiceQueueQuery,
  InvoiceQueueResponse,
  InvoiceView,
  MidtransNotification,
  MidtransNotificationAck,
  MidtransPaymentResponse,
  ProofUploadRequest,
  ProofUploadResponse,
  RejectProofRequest,
  StaffInvoiceView,
} from "@repo/contracts";
import {
  bearerSecurity,
  errorResponses,
  jsonBody,
  jsonContent,
} from "@repo/service-kit";
import {
  InvoiceParam,
  ProofParam,
  hubAdmins,
  memberOnly,
} from "../../shared/http";

export const createInvoice = createRoute({
  method: "post",
  path: "/v1/me/invoices",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary:
    "Choose a package and period; issues an invoice (after an eligible screening and complete consents)",
  request: jsonBody(CreateInvoiceRequest),
  responses: { 201: jsonContent(InvoiceView), ...errorResponses },
});

export const cancelInvoice = createRoute({
  method: "post",
  path: "/v1/me/invoices/{invoiceId}/cancel",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [memberOnly],
  request: { params: InvoiceParam },
  responses: { 200: jsonContent(InvoiceView), ...errorResponses },
});

export const createMidtransPayment = createRoute({
  method: "post",
  path: "/v1/me/invoices/{invoiceId}/payments",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Opens a Midtrans Snap checkout, or returns the one still open",
  request: { params: InvoiceParam },
  responses: { 201: jsonContent(MidtransPaymentResponse), ...errorResponses },
});

export const syncMidtransPayment = createRoute({
  method: "post",
  path: "/v1/me/invoices/{invoiceId}/payments/sync",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Re-reads open Midtrans checkouts after the Snap page closes",
  request: { params: InvoiceParam },
  responses: { 200: jsonContent(InvoiceView), ...errorResponses },
});

export const midtransNotification = createRoute({
  method: "post",
  path: "/v1/payments/midtrans/notification",
  tags: ["invoices"],
  summary:
    "Midtrans HTTP notification; public, authenticated by its signature_key",
  request: jsonBody(MidtransNotification),
  responses: { 200: jsonContent(MidtransNotificationAck), ...errorResponses },
});

export const createProofUpload = createRoute({
  method: "post",
  path: "/v1/me/invoices/{invoiceId}/proofs/upload-url",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [memberOnly],
  summary: "Short-lived URL to upload the proof of transfer",
  request: { params: InvoiceParam, ...jsonBody(ProofUploadRequest) },
  responses: { 201: jsonContent(ProofUploadResponse), ...errorResponses },
});

export const confirmProof = createRoute({
  method: "post",
  path: "/v1/me/invoices/{invoiceId}/proofs/{proofId}/confirm",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [memberOnly],
  request: { params: ProofParam },
  responses: { 200: jsonContent(InvoiceView), ...errorResponses },
});

export const listInvoices = createRoute({
  method: "get",
  path: "/v1/invoices",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  summary:
    "Invoice queue of the actor's hubs (default: waiting for verification)",
  request: { query: InvoiceQueueQuery },
  responses: { 200: jsonContent(InvoiceQueueResponse), ...errorResponses },
});

export const getStaffInvoice = createRoute({
  method: "get",
  path: "/v1/invoices/{invoiceId}",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  request: { params: InvoiceParam },
  responses: { 200: jsonContent(StaffInvoiceView), ...errorResponses },
});

export const verifyInvoice = createRoute({
  method: "post",
  path: "/v1/invoices/{invoiceId}/verify",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  summary: "Mark as paid; requires an uploaded proof that is still waiting",
  request: { params: InvoiceParam },
  responses: { 200: jsonContent(StaffInvoiceView), ...errorResponses },
});

export const rejectProof = createRoute({
  method: "post",
  path: "/v1/invoices/{invoiceId}/reject-proof",
  tags: ["invoices"],
  security: bearerSecurity,
  middleware: [hubAdmins],
  request: { params: InvoiceParam, ...jsonBody(RejectProofRequest) },
  responses: { 200: jsonContent(StaffInvoiceView), ...errorResponses },
});
