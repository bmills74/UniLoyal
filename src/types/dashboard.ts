import { Receipt } from "@/src/types/receipt";

export type DashboardCategory =
  | "Groceries"
  | "Fuel"
  | "Shopping"
  | "Eating Out"
  | "Travel"
  | "Other";

export type DashboardCategorySpend = {
  category: DashboardCategory;
  amount: number;
  share: number;
  color: string;
};

export type DashboardHighlight = {
  id: string;
  text: string;
  receiptId?: string;
};

export type DashboardRecentReceipt = {
  receipt: Receipt;
  itemPreview: string | null;
};

export type DashboardReminder = {
  kind: "return_window" | "incomplete" | "failed" | "duplicate";
  title: string;
  body: string;
  actionLabel: string;
  receiptId: string;
};

export type DashboardInsights = {
  monthKey: string;
  monthLabel: string;
  heroTitle: string;
  heroAmountLabel: string;
  heroSubtitle: string;
  heroReceiptCountLabel: string | null;
  categorySpends: DashboardCategorySpend[];
  highlights: DashboardHighlight[];
  patternHighlights: DashboardHighlight[];
  recentReceipts: DashboardRecentReceipt[];
  duplicateCount: number;
  reminder: DashboardReminder | null;
  dominantCurrency: string | null;
  mixedCurrencyNote: string | null;
};
