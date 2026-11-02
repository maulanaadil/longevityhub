import type { InvoiceQueueItem, InvoiceStatus, StaffInvoiceView } from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { keys } from "@/lib/query";

type Page = { items: InvoiceQueueItem[]; nextCursor: string | null };

export const useInvoiceQueue = (status: InvoiceStatus) =>
  useInfiniteQuery({
    queryKey: keys.invoiceQueue(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ status, limit: "30" });
      if (pageParam) params.set("cursor", pageParam);
      return api.get<Page>(`/v1/invoices?${params}`);
    },
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const useInvoiceDetail = (invoiceId: string) =>
  useQuery({
    queryKey: keys.invoiceDetail(invoiceId),
    queryFn: () => api.get<StaffInvoiceView>(`/v1/invoices/${invoiceId}`),
  });

export const usePaymentCache = () => {
  const client = useQueryClient();
  return (view: StaffInvoiceView) => {
    client.setQueryData(keys.invoiceDetail(view.invoiceId), view);
    client.invalidateQueries({ queryKey: [...keys.invoices, "queue"] });
  };
};
