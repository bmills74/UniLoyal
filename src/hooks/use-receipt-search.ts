import { useMemo } from "react";

import { Receipt } from "@/src/types/receipt";

export function useReceiptSearch(receipts: Receipt[], query: string) {
  return useMemo(() => {
    const normalized = query.trim().toLowerCase();

    if (!normalized) {
      return receipts;
    }

    return receipts.filter((receipt) => {
      const haystack = [
        receipt.retailerName ?? "",
        receipt.status,
        receipt.purchaseAt ?? "",
        receipt.totalAmount?.toString() ?? "",
        receipt.currency ?? "",
        receipt.paymentMethod ?? "",
        receipt.rawText ?? "",
        receipt.failureReason ?? "",
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalized);
    });
  }, [query, receipts]);
}
