import { useMemo } from "react";

import {
  classifyReceiptCategory,
  isInMonthKey,
  isInCurrentMonth,
  isRecentProcessedReceipt,
} from "@/src/lib/dashboard";
import { DashboardCategory } from "@/src/types/dashboard";
import { Receipt } from "@/src/types/receipt";

type ReceiptSearchFilters = {
  category?: DashboardCategory | null;
  month?: string | null;
};

export function useReceiptSearch(
  receipts: Receipt[],
  query: string,
  filters?: ReceiptSearchFilters,
) {
  return useMemo(() => {
    const normalized = query.trim().toLowerCase();

    return receipts.filter((receipt) => {
      if (filters?.category) {
        if (!isRecentProcessedReceipt(receipt) || classifyReceiptCategory(receipt) !== filters.category) {
          return false;
        }
      }

      if (filters?.month) {
        const matchesMonth =
          filters.month === "current"
            ? receipt.purchaseAt && isInCurrentMonth(receipt.purchaseAt)
            : receipt.purchaseAt && isInMonthKey(receipt.purchaseAt, filters.month);

        if (!matchesMonth) {
          return false;
        }
      }

      if (!normalized) {
        return true;
      }

      const haystack = [
        receipt.retailerName ?? "",
        receipt.status,
        receipt.purchaseAt ?? "",
        receipt.totalAmount?.toString() ?? "",
        receipt.currency ?? "",
        receipt.paymentMethod ?? "",
        receipt.rawText ?? "",
        receipt.duplicateReason ?? "",
        receipt.failureReason ?? "",
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalized);
    });
  }, [filters?.category, filters?.month, query, receipts]);
}
