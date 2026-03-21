/**
 * @typedef {Object} ParsedEmailItem
 * @property {string} description
 * @property {string} normalizedName
 * @property {number | null} quantity
 * @property {number | null} unitPrice
 * @property {number | null} lineTotal
 * @property {string | null} currency
 * @property {number} position
 */

/**
 * @typedef {Object} ParsedEmailReceipt
 * @property {string} retailerName
 * @property {string | null} purchaseAt
 * @property {number | null} totalAmount
 * @property {string | null} currency
 * @property {string} rawText
 * @property {string | null} paymentMethod
 * @property {ParsedEmailItem[]} items
 * @property {string | null} duplicateKey
 */

/**
 * @typedef {Object} ProviderParserInput
 * @property {string | null} htmlBody
 * @property {string | null} textBody
 * @property {string | null} snippet
 * @property {string | null} receivedAt
 * @property {string | null} subject
 */

export function decodeHtmlEntities(input) {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&pound;/gi, "£")
    .replace(/&#163;/gi, "£")
    .replace(/&dollar;/gi, "$")
    .replace(/&#36;/gi, "$")
    .replace(/&euro;/gi, "€")
    .replace(/&#8364;/gi, "€")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'");
}

export function stripHtml(html) {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|tr|table|li|h1|h2|h3|h4|h5|h6)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function normalizeName(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseAmount(value) {
  if (!value) {
    return {
      amount: null,
      currency: null,
    };
  }

  const normalized = value.replace(/,/g, "").trim();
  const leadingSymbolMatch = normalized.match(/^([£$€])\s*(\d+(?:\.\d{2})?)/i);

  if (leadingSymbolMatch) {
    const symbol = leadingSymbolMatch[1];
    const amount = Number(leadingSymbolMatch[2]);

    return {
      amount: Number.isFinite(amount) ? amount : null,
      currency:
        symbol === "£"
          ? "GBP"
          : symbol === "$"
            ? "USD"
            : symbol === "€"
              ? "EUR"
              : null,
    };
  }

  const trailingCodeMatch = normalized.match(/^(\d+(?:\.\d{2})?)\s*(GBP|USD|EUR)$/i);

  if (trailingCodeMatch) {
    const amount = Number(trailingCodeMatch[1]);
    const currency = trailingCodeMatch[2].toUpperCase();

    return {
      amount: Number.isFinite(amount) ? amount : null,
      currency,
    };
  }

  const genericMatch = normalized.match(/(\d+(?:\.\d{2})?)/);

  if (!genericMatch) {
    return {
      amount: null,
      currency: null,
    };
  }

  return {
    amount: Number(genericMatch[1]),
    currency: null,
  };
}

function extractSubjectLead(subject) {
  if (!subject) {
    return null;
  }

  const decoded = decodeHtmlEntities(subject);
  const match = decoded.match(/ordered:\s*['"]?(.+?)['"]?(?:\s+and\s+\d+\s+more\s+items?)?$/i);

  if (!match?.[1]) {
    return null;
  }

  return normalizeName(match[1]);
}

function splitAmazonOrderBlocks(rawText) {
  return rawText
    .split(/\n(?=Order\s*#)/i)
    .map((part) => part.trim())
    .filter((part) => Boolean(part))
    .filter((part) => /Order\s*#\s*\n?\s*\d{3}-\d{7}-\d{7}/i.test(part))
    .filter((part) => /\bTotal\b/i.test(part));
}

function scoreBlock(block, subjectLead) {
  if (!subjectLead) {
    return 0;
  }

  const normalizedBlock = normalizeName(block);

  if (!normalizedBlock) {
    return 0;
  }

  if (normalizedBlock.includes(subjectLead)) {
    return subjectLead.length + 100;
  }

  const subjectTokens = subjectLead.split(" ").filter((token) => token.length > 2);
  return subjectTokens.reduce((score, token) => score + (normalizedBlock.includes(token) ? 1 : 0), 0);
}

function selectBestAmazonOrderBlock(rawText, subject) {
  const blocks = splitAmazonOrderBlocks(rawText);

  if (blocks.length === 0) {
    return null;
  }

  const subjectLead = extractSubjectLead(subject);
  let bestBlock = blocks[0];
  let bestScore = scoreBlock(bestBlock, subjectLead);

  for (const block of blocks.slice(1)) {
    const score = scoreBlock(block, subjectLead);

    if (score > bestScore) {
      bestBlock = block;
      bestScore = score;
    }
  }

  return bestBlock;
}

function extractOrderId(block) {
  const match = block.match(/Order\s*#\s*\n?\s*([0-9]{3}-[0-9]{7}-[0-9]{7})/i);
  return match?.[1] ?? null;
}

function extractBlockTotal(block) {
  const totalMatch = block.match(
    /\bTotal\b[^\n£$€0-9]*(([£$€]\s*\d+(?:\.\d{2})?)|(\d+(?:\.\d{2})?\s*(GBP|USD|EUR)))/i,
  );
  return parseAmount(totalMatch?.[1]);
}

function parseAmazonItemsFromBlock(block, currency) {
  const normalizedBlock = block.replace(/\r/g, "");
  const itemPattern =
    /\*\s*([^\n]+?)\s*\n\s*Quantity:\s*(\d+)\s*\n\s*([£$€]\s*\d+(?:\.\d{2})?|\d+(?:\.\d{2})?\s*(?:GBP|USD|EUR))/gi;
  /** @type {ParsedEmailItem[]} */
  const items = [];
  let match;

  while ((match = itemPattern.exec(normalizedBlock)) !== null) {
    const description = match[1].replace(/\s+/g, " ").trim();
    const quantity = Number(match[2]);
    const parsedAmount = parseAmount(match[3]);
    const normalizedName = normalizeName(description);

    if (!description || !normalizedName || parsedAmount.amount === null) {
      continue;
    }

    items.push({
      description,
      normalizedName,
      quantity: Number.isFinite(quantity) ? quantity : null,
      unitPrice:
        Number.isFinite(quantity) && quantity > 1
          ? Number((parsedAmount.amount / quantity).toFixed(2))
          : parsedAmount.amount,
      lineTotal: parsedAmount.amount,
      currency: parsedAmount.currency ?? currency,
      position: items.length + 1,
    });
  }

  return items;
}

/**
 * @param {ProviderParserInput} input
 * @returns {ParsedEmailReceipt}
 */
export function parseAmazonOrderEmail(input) {
  const rawText = input.textBody?.trim() || (input.htmlBody ? stripHtml(input.htmlBody) : "") || input.snippet || "";

  if (!rawText.toLowerCase().includes("amazon")) {
    throw new Error("This email does not look like an Amazon order.");
  }

  const selectedBlock = selectBestAmazonOrderBlock(rawText, input.subject);
  const workingText = selectedBlock ?? rawText;
  const orderId = extractOrderId(workingText);
  const parsedTotal = extractBlockTotal(workingText);
  const items = parseAmazonItemsFromBlock(workingText, parsedTotal.currency);
  console.log("amazon rawText preview", rawText.slice(0, 3000));
  console.log("amazon selected block", workingText.slice(0, 2000));
  console.log("amazon parsed total", parsedTotal);
  console.log("amazon parsed items", items);

  if (items.length === 0) {
    throw new Error("Could not extract Amazon items from this email yet.");
  }

  const paymentMethodMatch = workingText.match(/\b(?:Visa|Mastercard|MasterCard|Amex|American Express|PayPal)\b/i);

  return {
    retailerName: "Amazon",
    purchaseAt: input.receivedAt,
    totalAmount: parsedTotal.amount,
    currency: parsedTotal.currency,
    rawText: workingText,
    paymentMethod: paymentMethodMatch?.[0] ?? null,
    items,
    duplicateKey: orderId ?? input.subject ?? null,
  };
}

export const providerParsers = {
  amazon: parseAmazonOrderEmail,
};
