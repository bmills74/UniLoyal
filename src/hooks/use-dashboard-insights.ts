import { useMemo } from "react";

import {
  classifyReceiptCategory,
  addMonths,
  formatDaysRemaining,
  formatReceiptCurrency,
  getCategoryColor,
  getDaysRemaining,
  getDominantCurrency,
  getLocalMonthLabel,
  getMonthKey,
  getMonthYearLabel,
  isInMonthKey,
  isSameMonth,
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

function getDailyInsightOffset(length: number) {
  if (length <= 1) {
    return 0;
  }

  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000);
  return dayOfYear % length;
}

function pickDailyHighlights(
  candidates: Array<DashboardHighlight & { priority: number }>,
  limit: number,
): DashboardHighlight[] {
  const ranked = [...candidates]
    .sort((left, right) => right.priority - left.priority)
    .map(({ priority: _priority, ...highlight }) => highlight);

  if (ranked.length <= limit) {
    return ranked;
  }

  const offset = getDailyInsightOffset(ranked.length);
  return [...ranked.slice(offset), ...ranked.slice(0, offset)].slice(0, limit);
}

export function useDashboardInsights(
  receipts: Receipt[],
  items: ReceiptItem[] = [],
  selectedMonth = new Date(),
): DashboardInsights {
  return useMemo(() => {
    const selectedMonthKey = getMonthKey(selectedMonth);
    const selectedMonthIsThisYear = selectedMonth.getFullYear() === new Date().getFullYear();
    const selectedMonthIsCurrent = isSameMonth(selectedMonth, new Date());
    const analyticsReceipts = receipts.filter(isSpendEligibleReceipt);
    const selectedMonthReceipts = analyticsReceipts.filter((receipt) =>
      isInMonthKey(receipt.purchaseAt!, selectedMonthKey),
    );
    const dominantCurrency =
      getDominantCurrency(selectedMonthReceipts) ?? getDominantCurrency(analyticsReceipts);
    const sameCurrencyMonthReceipts = dominantCurrency
      ? selectedMonthReceipts.filter((receipt) => receipt.currency === dominantCurrency)
      : selectedMonthReceipts;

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
      dominantCurrency && selectedMonthReceipts.some((receipt) => receipt.currency !== dominantCurrency)
        ? `Based on ${dominantCurrency} receipts for this period.`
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

    const selectedReceiptIds = new Set(selectedMonthReceipts.map((receipt) => receipt.id));
    const selectedMonthHighlightCandidates = highlightCandidates.filter(({ receipt }) =>
      selectedReceiptIds.has(receipt.id),
    );
    const monthQuantityByItem = new Map<string, { quantity: number; label: string }>();

    for (const { item } of selectedMonthHighlightCandidates) {
      const key = item.normalizedName.trim();
      const existing = monthQuantityByItem.get(key);

      monthQuantityByItem.set(key, {
        quantity: (existing?.quantity ?? 0) + (item.quantity ?? 1),
        label: existing?.label ?? getItemDisplayName(item),
      });
    }

    const monthMostBought = [...monthQuantityByItem.entries()]
      .sort((left, right) => right[1].quantity - left[1].quantity)[0];
    const monthMostVisitedStore = [...selectedMonthReceipts.reduce<Map<string, number>>(
      (accumulator, receipt) => {
        const key = receipt.retailerName?.trim();

        if (!key) {
          return accumulator;
        }

        accumulator.set(key, (accumulator.get(key) ?? 0) + 1);
        return accumulator;
      },
      new Map(),
    ).entries()].sort((left, right) => right[1] - left[1])[0];
    const monthComparableItemCandidates = dominantCurrency
      ? selectedMonthHighlightCandidates.filter(
          ({ item, receipt }) => (item.currency ?? receipt.currency) === dominantCurrency,
        )
      : selectedMonthHighlightCandidates;
    const monthMostExpensiveItem = [...monthComparableItemCandidates].sort((left, right) => {
      const leftPrice = getPurchasedItemPrice(left.item) ?? 0;
      const rightPrice = getPurchasedItemPrice(right.item) ?? 0;
      return rightPrice - leftPrice;
    })[0];
    const monthBiggestReceipt = [...sameCurrencyMonthReceipts].sort(
      (left, right) => (right.totalAmount ?? 0) - (left.totalAmount ?? 0),
    )[0];
    const topCategory = categorySpends[0];

    const highlights: DashboardHighlight[] = [
      topCategory
        ? {
            id: "month-top-category",
            text: `${topCategory.category} was your top category at ${formatReceiptCurrency(
              topCategory.amount,
              dominantCurrency,
            )}`,
          }
        : null,
      monthBiggestReceipt
        ? {
            id: "month-biggest-receipt",
            text: `Biggest receipt: ${monthBiggestReceipt.retailerName ?? "Receipt"} ${formatReceiptCurrency(
              monthBiggestReceipt.totalAmount ?? 0,
              monthBiggestReceipt.currency,
            )}`,
            receiptId: monthBiggestReceipt.id,
          }
        : null,
      monthMostBought
        ? {
            id: "month-most-bought",
            text: `You bought ${monthMostBought[1].label.toLowerCase()} ${Math.round(monthMostBought[1].quantity)} times`,
          }
        : null,
      monthMostVisitedStore && monthMostVisitedStore[1] >= 2
        ? {
            id: "month-most-visited-store",
            text: `Most visited store: ${monthMostVisitedStore[0]}`,
          }
        : null,
      monthMostExpensiveItem
        ? {
            id: "month-most-expensive-item",
            text: `Highest item: ${getItemDisplayName(monthMostExpensiveItem.item)} ${formatReceiptCurrency(
              getPurchasedItemPrice(monthMostExpensiveItem.item) ?? 0,
              monthMostExpensiveItem.item.currency ?? monthMostExpensiveItem.receipt.currency,
            )}`,
            receiptId: monthMostExpensiveItem.receipt.id,
          }
        : null,
    ].filter((highlight): highlight is DashboardHighlight => highlight !== null).slice(0, 4);

    const rollingStart = addMonths(new Date(), -12);
    const rollingReceipts = analyticsReceipts.filter(
      (receipt) => new Date(receipt.purchaseAt!).getTime() >= rollingStart.getTime(),
    );
    const rollingReceiptIds = new Set(rollingReceipts.map((receipt) => receipt.id));
    const rollingHighlightCandidates = highlightCandidates.filter(({ receipt }) =>
      rollingReceiptIds.has(receipt.id),
    );
    const rollingDominantCurrency =
      getDominantCurrency(rollingReceipts) ?? getDominantCurrency(analyticsReceipts);
    const rollingComparableItemCandidates = rollingDominantCurrency
      ? rollingHighlightCandidates.filter(
          ({ item, receipt }) => (item.currency ?? receipt.currency) === rollingDominantCurrency,
        )
      : rollingHighlightCandidates;
    const rollingQuantityByItem = new Map<string, { quantity: number; label: string }>();

    for (const { item } of rollingHighlightCandidates) {
      const key = item.normalizedName.trim();
      const existing = rollingQuantityByItem.get(key);

      rollingQuantityByItem.set(key, {
        quantity: (existing?.quantity ?? 0) + (item.quantity ?? 1),
        label: existing?.label ?? getItemDisplayName(item),
      });
    }

    const rollingMostBought = [...rollingQuantityByItem.entries()]
      .sort((left, right) => right[1].quantity - left[1].quantity)[0];
    const rollingMostVisitedStore = [...rollingReceipts.reduce<Map<string, number>>(
      (accumulator, receipt) => {
        const key = receipt.retailerName?.trim();

        if (!key) {
          return accumulator;
        }

        accumulator.set(key, (accumulator.get(key) ?? 0) + 1);
        return accumulator;
      },
      new Map(),
    ).entries()].sort((left, right) => right[1] - left[1])[0];
    const rollingSpendByCategory = rollingReceipts.reduce<Record<string, number>>(
      (accumulator, receipt) => {
        const category = classifyReceiptCategory(receipt);
        accumulator[category] = (accumulator[category] ?? 0) + (receipt.totalAmount ?? 0);
        return accumulator;
      },
      {},
    );
    const rollingTopCategory = Object.entries(rollingSpendByCategory)
      .sort((left, right) => right[1] - left[1])[0];
    const spendByMonth = rollingReceipts.reduce<Map<string, { label: string; amount: number }>>(
      (accumulator, receipt) => {
        const date = new Date(receipt.purchaseAt!);
        const key = getMonthKey(date);
        const current = accumulator.get(key) ?? { label: getMonthYearLabel(date), amount: 0 };
        accumulator.set(key, {
          ...current,
          amount: current.amount + (receipt.totalAmount ?? 0),
        });
        return accumulator;
      },
      new Map(),
    );
    const highestSpendMonth = [...spendByMonth.values()].sort(
      (left, right) => right.amount - left.amount,
    )[0];

    const priceHistoryByItem = new Map<
      string,
      Array<{
        item: ReceiptItem;
        receipt: Receipt;
        comparablePrice: number;
      }>
    >();

    for (const candidate of rollingComparableItemCandidates) {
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
    let usualPrice:
      | {
          label: string;
          average: number;
          currency: string | null;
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

      const average =
        history.reduce((sum, entry) => sum + entry.comparablePrice, 0) / history.length;
      const firstHistoryItem = history[0];

      if (!usualPrice || history.length > 3) {
        usualPrice = {
          label: getItemDisplayName(firstHistoryItem.item),
          average,
          currency: firstHistoryItem.item.currency ?? firstHistoryItem.receipt.currency,
        };
      }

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

    const patternCandidates: Array<DashboardHighlight & { priority: number }> = [
      highestAboveUsual
        ? {
            id: "pattern-above-usual",
            text: `${highestAboveUsual.label} cost ${Math.round(highestAboveUsual.percent)}% more than your usual price`,
            receiptId: highestAboveUsual.receiptId,
            priority: 95,
          }
        : null,
      lowestBelowUsual
        ? {
            id: "pattern-below-usual",
            text: `${lowestBelowUsual.label} cost ${Math.round(Math.abs(lowestBelowUsual.percent))}% less than your usual price`,
            receiptId: lowestBelowUsual.receiptId,
            priority: 90,
          }
        : null,
      usualPrice
        ? {
            id: "pattern-usual-price",
            text: `Usual price for ${usualPrice.label.toLowerCase()}: ${formatReceiptCurrency(
              usualPrice.average,
              usualPrice.currency,
            )}`,
            priority: 80,
          }
        : null,
      rollingMostBought
        ? {
            id: "pattern-most-bought",
            text: `Most repeated item: ${rollingMostBought[1].label} (${Math.round(rollingMostBought[1].quantity)} times)`,
            priority: 70,
          }
        : null,
      rollingMostVisitedStore && rollingMostVisitedStore[1] >= 2
        ? {
            id: "pattern-most-visited-store",
            text: `Most visited store over 12 months: ${rollingMostVisitedStore[0]}`,
            priority: 60,
          }
        : null,
      rollingTopCategory
        ? {
            id: "pattern-top-category",
            text: `Top 12-month category: ${rollingTopCategory[0]} at ${formatReceiptCurrency(
              rollingTopCategory[1],
              rollingDominantCurrency,
            )}`,
            priority: 50,
          }
        : null,
      highestSpendMonth
        ? {
            id: "pattern-highest-spend-month",
            text: `${highestSpendMonth.label} was your highest spend month at ${formatReceiptCurrency(
              highestSpendMonth.amount,
              rollingDominantCurrency,
            )}`,
            priority: 40,
          }
        : null,
    ].filter((highlight): highlight is DashboardHighlight & { priority: number } => highlight !== null);
    const patternHighlights = pickDailyHighlights(patternCandidates, 3);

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
      monthKey: selectedMonthKey,
      monthLabel: selectedMonthIsThisYear
        ? getLocalMonthLabel(selectedMonth)
        : getMonthYearLabel(selectedMonth),
      heroTitle: selectedMonthIsCurrent ? "This Month" : "Month Summary",
      heroAmountLabel:
        totalThisMonth > 0
          ? formatReceiptCurrency(totalThisMonth, dominantCurrency)
          : "No spend captured yet",
      heroSubtitle:
        categorySpends.length > 0
          ? "A quick view of your captured spending for this month."
          : "No receipts found for this month yet.",
      heroReceiptCountLabel:
        sameCurrencyMonthReceipts.length > 0
          ? `${sameCurrencyMonthReceipts.length} ${sameCurrencyMonthReceipts.length === 1 ? "receipt" : "receipts"} captured`
          : null,
      categorySpends,
      highlights,
      patternHighlights,
      recentReceipts,
      duplicateCount,
      reminder,
      dominantCurrency,
      mixedCurrencyNote,
    };
  }, [items, receipts, selectedMonth]);
}
