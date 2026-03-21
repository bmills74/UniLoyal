import fs from "node:fs/promises";
import path from "node:path";

import { parseAmazonOrderEmail } from "../supabase/functions/_shared/provider-parsers.mjs";

async function main() {
  const inputPath = process.argv[2];

  if (!inputPath) {
    console.error("Usage: node tools/debug-amazon-email.mjs <path-to-email.txt|html>");
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), inputPath);
  const fileContents = await fs.readFile(resolvedPath, "utf8");
  const isHtml = /\.(html?|xhtml)$/i.test(resolvedPath);

  const result = parseAmazonOrderEmail({
    htmlBody: isHtml ? fileContents : null,
    textBody: isHtml ? null : fileContents,
    snippet: null,
    receivedAt: null,
    subject: path.basename(resolvedPath),
  });

  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exit(1);
});
