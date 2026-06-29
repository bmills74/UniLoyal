import { createContext, PropsWithChildren, useContext, useEffect, useRef, useState } from "react";

import { useAuth } from "@/src/hooks/use-auth";
import { receiptService } from "@/src/services/receipt-service";
import { ReceiptUploadInput } from "@/src/types/receipt";

export type PendingUpload = {
  id: string;
  assetCount: number;
  status: "uploading" | "queued" | "failed";
  error: string | null;
  createdAt: string;
};

type PendingUploadsContextValue = {
  uploads: PendingUpload[];
  revision: number;
  startReceiptBatchUpload: (input: ReceiptUploadInput) => string;
  dismissUpload: (id: string) => void;
};

const PendingUploadsContext = createContext<PendingUploadsContextValue | null>(null);

function makePendingUpload(assetCount: number): PendingUpload {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    assetCount,
    status: "uploading",
    error: null,
    createdAt: new Date().toISOString(),
  };
}

export function PendingUploadsProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [revision, setRevision] = useState(0);
  const removalTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    if (user) {
      return;
    }

    for (const timer of Object.values(removalTimers.current)) {
      clearTimeout(timer);
    }

    removalTimers.current = {};
    setUploads([]);
  }, [user]);

  function dismissUpload(id: string) {
    const timer = removalTimers.current[id];

    if (timer) {
      clearTimeout(timer);
      delete removalTimers.current[id];
    }

    setUploads((current) => current.filter((upload) => upload.id !== id));
  }

  function scheduleRemoval(id: string) {
    const existingTimer = removalTimers.current[id];

    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    removalTimers.current[id] = setTimeout(() => {
      dismissUpload(id);
    }, 10_000);
  }

  function startReceiptBatchUpload(input: ReceiptUploadInput) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const upload = makePendingUpload(input.pages.length);
    setUploads((current) => [upload, ...current]);

    void receiptService
      .createReceiptBatch(user.id, input)
      .then(() => {
        setUploads((current) =>
          current.map((item) =>
            item.id === upload.id ? { ...item, status: "queued", error: null } : item,
          ),
        );
        setRevision((current) => current + 1);
        scheduleRemoval(upload.id);
      })
      .catch((error) => {
        setUploads((current) =>
          current.map((item) =>
            item.id === upload.id
              ? {
                  ...item,
                  status: "failed",
                  error: error instanceof Error ? error.message : "Unable to upload this batch.",
                }
              : item,
          ),
        );
        setRevision((current) => current + 1);
      });

    return upload.id;
  }

  return (
    <PendingUploadsContext.Provider
      value={{
        uploads,
        revision,
        startReceiptBatchUpload,
        dismissUpload,
      }}
    >
      {children}
    </PendingUploadsContext.Provider>
  );
}

export function usePendingUploads() {
  const context = useContext(PendingUploadsContext);

  if (!context) {
    throw new Error("usePendingUploads must be used inside PendingUploadsProvider.");
  }

  return context;
}
