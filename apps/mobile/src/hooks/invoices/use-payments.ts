import type { InvoiceStatus, StaffInvoiceView } from "@repo/contracts";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { keys } from "@/lib/query";
import { api } from "@/services";

export const useInvoiceQueue = (status: InvoiceStatus) =>
  useInfiniteQuery({
    queryKey: keys.invoiceQueue(status),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => api.member.v1.invoices.list({ status, limit: 30, cursor: pageParam ?? undefined }),
    getNextPageParam: (last) => last.nextCursor,
    select: (data) => data.pages.flatMap((p) => p.items),
  });

export const useInvoiceDetail = (invoiceId: string) =>
  useQuery({
    queryKey: keys.invoiceDetail(invoiceId),
    queryFn: () => api.member.v1.invoices.get(invoiceId),
  });

export const usePaymentCache = () => {
  const client = useQueryClient();
  return (view: StaffInvoiceView) => {
    client.setQueryData(keys.invoiceDetail(view.invoiceId), view);
    client.invalidateQueries({ queryKey: [...keys.invoices, "queue"] });
  };
};
