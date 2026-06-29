import { DashboardCategory } from "@/src/types/dashboard";
import { Receipt } from "@/src/types/receipt";

const categoryRules: Array<{
  category: DashboardCategory;
  color: string;
  keywords: string[];
}> = [
  {
    category: "Fuel",
    color: "#0f766e",
    keywords: [
      "diesel",
      "petrol",
      "unleaded",
      "premium unleaded",
      "premium diesel",
      "fuel",
      "pump",
      "litre",
      "liter",
      "/l",
      "shell",
      "bp",
      "esso",
      "texaco",
      "garage",
      "forecourt",
    ],
  },
  {
    category: "Groceries",
    color: "#2f855a",
    keywords: [
      "tesco",
      "morrisons",
      "asda",
      "sainsbury",
      "aldi",
      "lidl",
      "waitrose",
      "co-op",
      "coop",
      "iceland",
      "marks & spencer food",
      "supermarket",
      "grocery",
      "groceries",
    ],
  },
  {
    category: "Shopping",
    color: "#5b8def",
    keywords: [
      "amazon",
      "currys",
      "ryman",
      "argos",
      "nike",
      "ikea",
      "primark",
      "apple",
      "ebay",
      "etsy",
      "headphones",
      "shopping",
      "electronics",
      "store",
      "deichmann",
      "shoes",
      "footwear",
      "clothing",
    ],
  },
  {
    category: "Eating Out",
    color: "#d97706",
    keywords: [
      "restaurant",
      "cafe",
      "coffee",
      "espresso",
      "latte",
      "brew",
      "starbucks",
      "costa",
      "pret",
      "uber eats",
      "deliveroo",
      "just eat",
      "mcdonald",
      "burger",
      "pizza",
      "lunch",
      "dinner",
    ],
  },
  {
    category: "Travel",
    color: "#0284c7",
    keywords: [
      "uber",
      "train",
      "rail",
      "station",
      "airways",
      "airline",
      "flight",
      "hotel",
      "booking",
      "taxi",
      "tfl",
    ],
  },
  {
    category: "Other",
    color: "#94a3b8",
    keywords: [],
  },
];
const categorySet = new Set<DashboardCategory>(
  categoryRules.map((rule) => rule.category),
);
const exactKeywordRules = new Set(["bp"]);

function getReceiptSearchText(receipt: Receipt) {
  return `${receipt.retailerName ?? ""} ${receipt.rawText ?? ""}`.toLowerCase();
}

export function classifyReceiptCategory(receipt: Receipt): DashboardCategory {
  if (receipt.category && categorySet.has(receipt.category as DashboardCategory)) {
    return receipt.category as DashboardCategory;
  }

  const haystack = getReceiptSearchText(receipt);

  for (const rule of categoryRules) {
    if (rule.category === "Other") {
      continue;
    }

    if (rule.keywords.some((keyword) => matchesCategoryKeyword(haystack, keyword))) {
      return rule.category;
    }
  }

  return "Other";
}

function matchesCategoryKeyword(haystack: string, keyword: string) {
  if (keyword.includes("/") || keyword.includes("&") || keyword.includes("-")) {
    return haystack.includes(keyword);
  }

  if (exactKeywordRules.has(keyword)) {
    return new RegExp(`\\b${keyword}\\b`, "i").test(haystack);
  }

  return haystack.includes(keyword);
}

export function getCategoryColor(category: DashboardCategory) {
  return categoryRules.find((rule) => rule.category === category)?.color ?? "#94a3b8";
}

export function isSpendEligibleReceipt(receipt: Receipt) {
  return (
    receipt.status === "ready" &&
    receipt.totalAmount !== null &&
    receipt.totalAmount > 0 &&
    receipt.currency !== null &&
    receipt.purchaseAt !== null
  );
}

export function isRecentProcessedReceipt(receipt: Receipt) {
  return receipt.status === "ready" || receipt.status === "duplicate";
}

export function getLocalMonthLabel(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", { month: "long" }).format(date);
}

export function getMonthYearLabel(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(date);
}

export function getMonthKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function addMonths(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

export function isSameMonth(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth();
}

export function isInMonthKey(value: string, monthKey: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return false;
  }

  return getMonthKey(date) === monthKey;
}

export function isInCurrentMonth(value: string) {
  const date = new Date(value);
  const now = new Date();

  if (Number.isNaN(date.getTime())) {
    return false;
  }

  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

export function getDominantCurrency(receipts: Receipt[]) {
  const totals = new Map<string, number>();

  for (const receipt of receipts) {
    if (!receipt.currency) {
      continue;
    }

    totals.set(receipt.currency, (totals.get(receipt.currency) ?? 0) + 1);
  }

  return [...totals.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
}

export function formatReceiptCurrency(amount: number, currency: string | null) {
  if (!currency) {
    return amount.toFixed(2);
  }

  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatDashboardDate(value: string | null) {
  if (!value) {
    return "Date pending";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
  }).format(date);
}

export function getDaysRemaining(purchaseAt: string, windowDays = 30) {
  const purchaseDate = new Date(purchaseAt);

  if (Number.isNaN(purchaseDate.getTime())) {
    return null;
  }

  const msPerDay = 1000 * 60 * 60 * 24;
  const daysElapsed = Math.floor((Date.now() - purchaseDate.getTime()) / msPerDay);
  return windowDays - daysElapsed;
}

export function formatDaysRemaining(daysRemaining: number) {
  if (daysRemaining <= 0) {
    return "Last day";
  }

  if (daysRemaining === 1) {
    return "1 day remaining";
  }

  return `${daysRemaining} days remaining`;
}
