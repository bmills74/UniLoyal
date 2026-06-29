type TotalCandidate = {
  amount: number;
  label: string;
  score: number;
};

function normalizeNumber(value: string) {
  const sanitized = value.replace(/[^0-9.,-]/g, "").replace(/,(?=\d{3}\b)/g, "");
  const normalized =
    sanitized.includes(",") && !sanitized.includes(".")
      ? sanitized.replace(",", ".")
      : sanitized.replace(/,/g, "");
  const parsed = Number(normalized);

  return Number.isFinite(parsed) ? parsed : null;
}

function getAmounts(line: string) {
  return [...line.matchAll(/-?(?:\d+[.,])?\d+\.\d{2}\b|-?\d+[.,]\d{2}\b/g)]
    .map((match) => normalizeNumber(match[0]))
    .filter((value): value is number => value !== null && value > 0);
}

export function findLikelyTotalCandidates(rawText: string | null): TotalCandidate[] {
  if (!rawText?.trim()) {
    return [];
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const candidates = new Map<string, TotalCandidate>();

  function addCandidate(amount: number, label: string, score: number) {
    const key = amount.toFixed(2);
    const existing = candidates.get(key);

    candidates.set(key, {
      amount,
      label: existing && existing.score >= score ? existing.label : label,
      score: (existing?.score ?? 0) + score,
    });
  }

  for (const line of lines) {
    const normalized = line.toLowerCase();
    const amounts = getAmounts(line);

    if (amounts.length === 0 || /\b(change|vat|tax|discount|sub[\s-]*total)\b/.test(normalized)) {
      continue;
    }

    const amount = amounts[amounts.length - 1];

    if (/\b(grand\s*total|amount\s*due|balance\s*due|total\s*due|total)\b/.test(normalized)) {
      addCandidate(amount, "total line", 80);
    } else if (/^\s*sum\b/.test(normalized)) {
      addCandidate(amount, "sum line", 75);
    } else if (/\b(visa|mastercard|amex|debit|credit|card|cash)\b/.test(normalized)) {
      addCandidate(amount, "payment line", 65);
    } else if (amounts.length === 1) {
      addCandidate(amount, "receipt line", 15);
    }
  }

  return [...candidates.values()].sort((left, right) => right.score - left.score);
}

export function findLikelyTotal(rawText: string | null) {
  return findLikelyTotalCandidates(rawText)[0] ?? null;
}
