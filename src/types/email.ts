export type EmailConnection = {
  provider: "gmail";
  emailAddress: string | null;
  status: "connected" | "error" | "disconnected";
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type EmailImportRunSummary = {
  status: "running" | "completed" | "failed";
  startedAt: string;
  completedAt: string | null;
  emailsFound: number;
  emailsMatched: number;
  emailsImported: number;
  error: string | null;
};

export type EmailConnectionSummary = {
  pendingReview: number;
  ignored: number;
  imported: number;
  latestRun: EmailImportRunSummary | null;
};

export type EmailCandidate = {
  id: string;
  providerMessageId: string;
  fromAddress: string | null;
  subject: string | null;
  snippet: string | null;
  receivedAt: string | null;
  sourceHint: string | null;
  importStatus: "pending_review" | "ignored" | "imported" | "failed";
  matchedAsReceipt: boolean;
  importedReceiptId: string | null;
  importError: string | null;
};
