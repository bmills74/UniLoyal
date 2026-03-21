import { useMemo } from "react";

import {
  classifyReceiptCategory,
  formatDaysRemaining,
  formatReceiptCurrency,
  getCategoryColor,
  getDaysRemaining,
  getDominantCurrency,
  getLocalMonthLabel,
  isInCurrentMonth,
  isRecentProcessedReceipt,
  isSpendEligibleReceipt,
} from "@/src/lib/dashboard";
import {
  DashboardCategorySpend,
  DashboardHighlight,
  DashboardInsights,
  DashboardRecentReceipt,
  DashboardReminder,
} from "@/src/types/dashboard";
import { Receipt, ReceiptItem } from "@/src/types/receipt";

function titleCaseItemName(value: string) {
  return value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getItemDisplayName(item: ReceiptItem) {
  const label = item.normalizedName || item.description;
  return titleCaseItemName(label);
}

function getComparableItemPrice(item: ReceiptItem) {
  return item.pricePerUnit ?? item.unitPrice ?? item.lineTotal;
}

function getPurchasedItemPrice(item: ReceiptItem) {
  return item.lineTotal ?? item.unitPrice ?? item.pricePerUnit;
}

export function useDashboardInsights(
  receipts: Receipt[],
  items: ReceiptItem[] = [],
): DashboardInsights {
  return useMemo(() => {
    const analyticsReceipts = receipts.filter(isSpendEligibleReceipt);
    const thisMonthReceipts = analyticsReceipts.filter((receipt) => isInCurrentMonth(receipt.purchaseAt!));
    const dominantCurrency =
      getDominantCurrency(thisMonthReceipts) ?? getDominantCurrency(analyticsReceipts);
    const sameCurrencyMonthReceipts = dominantCurrency
      ? thisMonthReceipts.filter((receipt) => receipt.currency === dominantCurrency)
      : thisMonthReceipts;

    const totalThisMonth = sameCurrencyMonthReceipts.reduce(
      (sum, receipt) => sum + (receipt.totalAmount ?? 0),
      0,
    );

    const groupedByCategory = sameCurrencyMonthReceipts.reduce<Record<string, number>>(
      (accumulator, receipt) => {
        const category = classifyReceiptCategory(receipt);
        accumulator[category] = (accumulator[category] ?? 0) + (receipt.totalAmount ?? 0);
        return accumulator;
      },
      {},
    );

    const categorySpends: DashboardCategorySpend[] = Object.entries(groupedByCategory)
      .map(([category, amount]) => ({
        category: category as DashboardCategorySpend["category"],
        amount,
        share: totalThisMonth > 0 ? amount / totalThisMonth : 0,
        color: getCategoryColor(category as DashboardCategorySpend["category"]),
      }))
      .sort((left, right) => right.amount - left.amount)
      .slice(0, 3);

    const mixedCurrencyNote =
      dominantCurrency && thisMonthReceipts.some((receipt) => receipt.currency !== dominantCurrency)
        ? `Based on ${dominantCurrency} receipts this month.`
        : null;

    const receiptById = new Map(receipts.map((receipt) => [receipt.id, receipt] as const));
    const highlightCandidates = items
      .map((item) => {
        const receipt = receiptById.get(item.receiptId);

        if (
          !receipt ||
          receipt.status !== "ready" ||
          !receipt.purchaseAt ||
          !item.normalizedName.trim()
        ) {
          return null;
        }

        return { item, receipt };
      })
      .filter(
        (
          candidate,
        ): candidate is {
          item: ReceiptItem;
          receipt: Receipt;
        } => candidate !== null,
      );
    const readyItemsByReceiptId = new Map<string, ReceiptItem[]>();

    for (const { item, receipt } of highlightCandidates) {
      const currentItems = readyItemsByReceiptId.get(receipt.id) ?? [];
      currentItems.push(item);
      readyItemsByReceiptId.set(receipt.id, currentItems);
    }

    const recentReceipts: DashboardRecentReceipt[] = receipts
      .filter(isRecentProcessedReceipt)
      .slice(0, 4)
      .map((receipt) => {
        const receiptItems = readyItemsByReceiptId.get(receipt.id) ?? [];
        const firstItem = receiptItems[0];
        const extraCount = Math.max(receiptItems.length - 1, 0);
        const itemPreview = firstItem
          ? extraCount > 0
            ? `${getItemDisplayName(firstItem)} +${extraCount} item${extraCount === 1 ? "" : "s"}`
            : getItemDisplayName(firstItem)
          : null;

        return {
          receipt,
          itemPreview,
        };
      });
    const duplicateCount = receipts.filter((receipt) => receipt.status === "duplicate").length;

    const quantityByItem = new Map<
      string,
      { quantity: number; label: string }
    >();

    for (const { item } of highlightCandidates) {
      const key = item.normalizedName.trim();
      const existing = quantityByItem.get(key);

      quantityByItem.set(key, {
        quantity: (existing?.quantity ?? 0) + (item.quantity ?? 1),
        label: existing?.label ?? getItemDisplayName(item),
      });
    }

    const mostBought = [...quantityByItem.entries()]
      .sort((left, right) => right[1].quantity - left[1].quantity)[0];
    const mostVisitedStore = [...analyticsReceipts.reduce<Map<string, number>>((accumulator, receipt) => {
      const key = receipt.retailerName?.trim();

      if (!key) {
        return accumulator;
      }

      accumulator.set(key, (accumulator.get(key) ?? 0) + 1);
      return accumulator;
    }, new Map()).entries()].sort((left, right) => right[1] - left[1])[0];

    const comparableCurrencyCandidates = dominantCurrency
      ? highlightCandidates.filter(
          ({ item, receipt }) => (item.currency ?? receipt.currency) === dominantCurrency,
        )
      : highlightCandidates;

    const mostExpensiveItem = [...comparableCurrencyCandidates].sort((left, right) => {
      const leftPrice = getPurchasedItemPrice(left.item) ?? 0;
      const rightPrice = getPurchasedItemPrice(right.item) ?? 0;
      return rightPrice - leftPrice;
    })[0];

    const priceHistoryByItem = new Map<
      string,
      Array<{
        item: ReceiptItem;
        receipt: Receipt;
        comparablePrice: number;
      }>
    >();

    for (const candidate of comparableCurrencyCandidates) {
      const comparablePrice = getComparableItemPrice(candidate.item);

      if (comparablePrice === null || comparablePrice <= 0) {
        continue;
      }

      const key = candidate.item.normalizedName.trim();
      const history = priceHistoryByItem.get(key) ?? [];
      history.push({
        ...candidate,
        comparablePrice,
      });
      priceHistoryByItem.set(key, history);
    }

    let highestAboveUsual:
      | {
          label: string;
          percent: number;
          receiptId: string;
        }
      | null = null;
    let lowestBelowUsual:
      | {
          label: string;
          percent: number;
          receiptId: string;
        }
      | null = null;

    for (const history of priceHistoryByItem.values()) {
      if (history.length < 3) {
        continue;
      }

      history.sort(
        (left, right) =>
          new Date(left.receipt.purchaseAt ?? left.receipt.createdAt).getTime() -
          new Date(right.receipt.purchaseAt ?? right.receipt.createdAt).getTime(),
      );

      for (let index = 2; index < history.length; index += 1) {
        const current = history[index];
        const prior = history.slice(0, index);
        const baseline =
          prior.reduce((sum, entry) => sum + entry.comparablePrice, 0) / prior.length;

        if (baseline <= 0) {
          continue;
        }

        const deltaPercent = ((current.comparablePrice - baseline) / baseline) * 100;
        const label = getItemDisplayName(current.item);

        if (
          deltaPercent > 0 &&
          (!highestAboveUsual || deltaPercent > highestAboveUsual.percent)
        ) {
          highestAboveUsual = {
            label,
            percent: deltaPercent,
            receiptId: current.receipt.id,
          };
        }

        if (
          deltaPercent < 0 &&
          (!lowestBelowUsual || deltaPercent < lowestBelowUsual.percent)
        ) {
          lowestBelowUsual = {
            label,
            percent: deltaPercent,
            receiptId: current.receipt.id,
          };
        }
      }
    }

    const highlights: DashboardHighlight[] = [
      mostBought
        ? {
            id: "most-bought",
            text: `You bought ${mostBought[1].label.toLowerCase()} ${Math.round(mostBought[1].quantity)} times`,
          }
        : null,
      mostVisitedStore && mostVisitedStore[1] >= 2
        ? {
            id: "most-visited-store",
            text: `Your most visited store: ${mostVisitedStore[0]}`,
          }
        : null,
      highestAboveUsual
        ? {
            id: "above-usual",
            text: `${highestAboveUsual.label} cost ${Math.round(highestAboveUsual.percent)}% more than your usual price`,
            receiptId: highestAboveUsual.receiptId,
          }
        : null,
      lowestBelowUsual
        ? {
            id: "below-usual",
            text: `${lowestBelowUsual.label} cost ${Math.round(Math.abs(lowestBelowUsual.percent))}% less than your usual price`,
            receiptId: lowestBelowUsual.receiptId,
          }
        : null,
      mostExpensiveItem
        ? {
            id: "most-expensive-item",
            text: `Most expensive item: ${getItemDisplayName(mostExpensiveItem.item)} ${formatReceiptCurrency(
              getPurchasedItemPrice(mostExpensiveItem.item) ?? 0,
              mostExpensiveItem.item.currency ?? mostExpensiveItem.receipt.currency,
            )}`,
            receiptId: mostExpensiveItem.receipt.id,
          }
        : null,
    ].filter((highlight): highlight is DashboardHighlight => highlight !== null);

    const returnReminderCandidates = analyticsReceipts
      .map((receipt) => {
        const daysRemaining = receipt.purchaseAt ? getDaysRemaining(receipt.purchaseAt, 30) : null;
        return { receipt, daysRemaining };
      })
      .filter(
        (
          candidate,
        ): candidate is {
          receipt: Receipt;
          daysRemaining: number;
        } => candidate.daysRemaining !== null && candidate.daysRemaining >= 1 && candidate.daysRemaining <= 5,
      )
      .sort((left, right) => {
        const amountDelta = (right.receipt.totalAmount ?? 0) - (left.receipt.totalAmount ?? 0);

        if (amountDelta !== 0) {
          return amountDelta;
        }

        return left.daysRemaining - right.daysRemaining;
      });

    const fallbackReminderReceipt =
      receipts.find((receipt) => receipt.status === "incomplete") ??
      receipts.find((receipt) => receipt.status === "failed") ??
      null;

    const reminder: DashboardReminder | null = returnReminderCandidates[0]
      ? {
          kind: "return_window" as const,
          title: "Return window closing soon",
          body: `${returnReminderCandidates[0].receipt.retailerName ?? "Receipt"} · ${formatDaysRemaining(returnReminderCandidates[0].daysRemaining)}`,
          actionLabel: "View receipt",
          receiptId: returnReminderCandidates[0].receipt.id,
        }
      : fallbackReminderReceipt
        ? {
            kind: fallbackReminderReceipt.status === "failed" ? "failed" : "incomplete",
            title:
              fallbackReminderReceipt.status === "failed"
                ? "Processing needs attention"
                : "Receipt may need more pages",
            body:
              fallbackReminderReceipt.failureReason ??
              fallbackReminderReceipt.completionReason ??
              "Open this receipt to review it.",
            actionLabel: "Open receipt",
            receiptId: fallbackReminderReceipt.id,
          }
        : null;

    return {
      monthLabel: getLocalMonthLabel(),
      heroTitle: "This Month",
      heroAmountLabel:
        totalThisMonth > 0
          ? formatReceiptCurrency(totalThisMonth, dominantCurrency)
          : "No spend captured yet",
      heroSubtitle:
        categorySpends.length > 0
          ? "A quick view of your captured spending this month."
          : "Upload a few receipts and your monthly view will start to take shape.",
      heroReceiptCountLabel:
        sameCurrencyMonthReceipts.length > 0
          ? `${sameCurrencyMonthReceipts.length} ${sameCurrencyMonthReceipts.length === 1 ? "receipt" : "receipts"} captured`
          : null,
      categorySpends,
      highlights,
      recentReceipts,
      duplicateCount,
      reminder,
      dominantCurrency,
      mixedCurrencyNote,
    };
  }, [items, receipts]);
}
