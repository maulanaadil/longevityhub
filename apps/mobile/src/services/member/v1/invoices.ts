import type {
  CreateInvoiceRequest,
  InvoiceQueueQuery,
  InvoiceQueueResponse,
  InvoiceView,
  MidtransPaymentResponse,
  ProofUploadRequest,
  ProofUploadResponse,
  RejectProofRequest,
  StaffInvoiceView,
} from "@repo/contracts";

import { data, http } from "@/config/http";

export const invoices = {
  create: (body: CreateInvoiceRequest) => data(http.post<InvoiceView>("/v1/me/invoices", body)),
  cancel: (invoiceId: string) => data(http.post<InvoiceView>(`/v1/me/invoices/${invoiceId}/cancel`, {})),
  pay: (invoiceId: string) => data(http.post<MidtransPaymentResponse>(`/v1/me/invoices/${invoiceId}/payments`, {})),
  syncPayment: (invoiceId: string) => data(http.post<InvoiceView>(`/v1/me/invoices/${invoiceId}/payments/sync`, {})),
  requestProofUpload: (invoiceId: string, body: ProofUploadRequest) =>
    data(http.post<ProofUploadResponse>(`/v1/me/invoices/${invoiceId}/proofs/upload-url`, body)),
  confirmProof: (invoiceId: string, proofId: string) =>
    data(http.post<InvoiceView>(`/v1/me/invoices/${invoiceId}/proofs/${proofId}/confirm`, {})),
  list: (params: Partial<InvoiceQueueQuery>) => data(http.get<InvoiceQueueResponse>("/v1/invoices", { params })),
  get: (invoiceId: string) => data(http.get<StaffInvoiceView>(`/v1/invoices/${invoiceId}`)),
  verify: (invoiceId: string) => data(http.post<StaffInvoiceView>(`/v1/invoices/${invoiceId}/verify`, {})),
  rejectProof: (invoiceId: string, body: RejectProofRequest) =>
    data(http.post<StaffInvoiceView>(`/v1/invoices/${invoiceId}/reject-proof`, body)),
};
