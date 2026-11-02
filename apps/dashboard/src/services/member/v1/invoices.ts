import type {
  InvoiceQueueQuery,
  InvoiceQueueResponse,
  RejectProofRequest,
  StaffInvoiceView,
} from "@repo/contracts";

import { http } from "@/config/http";

export const invoices = {
  list: (params: Partial<InvoiceQueueQuery>) =>
    http.get<InvoiceQueueResponse>("/v1/invoices", { params }),
  get: (invoiceId: string) =>
    http.get<StaffInvoiceView>(`/v1/invoices/${invoiceId}`),
  verify: (invoiceId: string) =>
    http.post<StaffInvoiceView>(`/v1/invoices/${invoiceId}/verify`, {}),
  rejectProof: (invoiceId: string, body: RejectProofRequest) =>
    http.post<StaffInvoiceView>(`/v1/invoices/${invoiceId}/reject-proof`, body),
};
