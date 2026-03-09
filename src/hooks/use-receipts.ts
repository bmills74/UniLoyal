import { useEffect, useState } from "react";

import { useAuth } from "@/src/hooks/use-auth";
import { receiptService } from "@/src/services/receipt-service";
import { Receipt, ReceiptUpdateInput, ReceiptUploadInput } from "@/src/types/receipt";

export function useReceipts() {
  const { user } = useAuth();
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(options?: { silent?: boolean }) {
    if (!user) {
      setReceipts([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const silent = options?.silent ?? false;

    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError(null);

    try {
      const nextReceipts = await receiptService.listReceipts(user.id);
      setReceipts(nextReceipts);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load receipts.");
    } finally {
      if (silent) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    void load();
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      return;
    }

    const interval = setInterval(() => {
      void load({ silent: true });
    }, 8000);

    return () => {
      clearInterval(interval);
    };
  }, [user?.id]);

  async function createReceipt(input: ReceiptUploadInput) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const created = await receiptService.createReceipt(user.id, input);
    setReceipts((current) => [created, ...current]);
    return created;
  }

  async function updateReceipt(receiptId: string, input: ReceiptUpdateInput) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const updated = await receiptService.updateReceipt(user.id, receiptId, input);
    setReceipts((current) =>
      current.map((receipt) => (receipt.id === receiptId ? updated : receipt)),
    );
    return updated;
  }

  async function retryReceiptProcessing(receiptId: string) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const updated = await receiptService.retryReceiptProcessing(user.id, receiptId);
    setReceipts((current) =>
      current.map((receipt) => (receipt.id === receiptId ? updated : receipt)),
    );
    return updated;
  }

  async function getReceipt(receiptId: string) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const existing = receipts.find((receipt) => receipt.id === receiptId);

    if (existing) {
      return existing;
    }

    const loaded = await receiptService.getReceipt(user.id, receiptId);
    setReceipts((current) => [loaded, ...current.filter((receipt) => receipt.id !== receiptId)]);
    return loaded;
  }

  async function removeReceipt(receipt: Receipt) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    await receiptService.deleteReceipt(user.id, receipt);
    setReceipts((current) => current.filter((item) => item.id !== receipt.id));
  }

  async function getReceiptPreviewUrl(receipt: Receipt) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    return receiptService.getReceiptPreviewUrl(receipt);
  }

  return {
    receipts,
    loading,
    refreshing,
    error,
    reload: load,
    createReceipt,
    updateReceipt,
    retryReceiptProcessing,
    getReceipt,
    getReceiptPreviewUrl,
    removeReceipt,
  };
}
