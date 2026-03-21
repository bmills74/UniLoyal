import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/src/hooks/use-auth";
import { receiptService } from "@/src/services/receipt-service";
import { CaptureBatch } from "@/src/types/capture";
import {
  Receipt,
  ReceiptItem,
  ReceiptPage,
  ReceiptUpdateInput,
  ReceiptUploadInput,
} from "@/src/types/receipt";

type UseReceiptsOptions = {
  enablePolling?: boolean;
  includeItems?: boolean;
};

export function useReceipts(options?: UseReceiptsOptions) {
  const { user } = useAuth();
  const enablePolling = options?.enablePolling ?? true;
  const includeItems = options?.includeItems ?? false;
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [captureBatches, setCaptureBatches] = useState<CaptureBatch[]>([]);
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (options?: { silent?: boolean }) => {
    if (!user) {
      setReceipts([]);
      setCaptureBatches([]);
      setItems([]);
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
      const [nextReceipts, nextCaptureBatches] = await Promise.all([
        receiptService.listReceipts(user.id),
        receiptService.listActiveCaptureBatches(user.id),
      ]);
      setReceipts(nextReceipts);
      setCaptureBatches(nextCaptureBatches);

      if (includeItems) {
        setItems(await receiptService.listReceiptItems(user.id));
      } else {
        setItems([]);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load receipts.");
    } finally {
      if (silent) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, [includeItems, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!user || !enablePolling) {
      return;
    }

    const interval = setInterval(() => {
      void load({ silent: true });
    }, 8000);

    return () => {
      clearInterval(interval);
    };
  }, [enablePolling, load, user]);

  async function createReceipt(input: ReceiptUploadInput) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const created = await receiptService.createReceipt(user.id, input);
    setReceipts((current) => [created, ...current]);
    return created;
  }

  async function createReceiptBatch(input: ReceiptUploadInput): Promise<CaptureBatch> {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const created = await receiptService.createReceiptBatch(user.id, input);
    setCaptureBatches((current) => [created, ...current.filter((batch) => batch.id !== created.id)]);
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

  async function getReceiptPages(receiptId: string): Promise<ReceiptPage[]> {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    return receiptService.getReceiptPages(user.id, receiptId);
  }

  async function getReceiptItems(receiptId: string): Promise<ReceiptItem[]> {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    return receiptService.getReceiptItems(user.id, receiptId);
  }

  async function removeReceipt(receipt: Receipt) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    await receiptService.deleteReceipt(user.id, receipt);
    setReceipts((current) => current.filter((item) => item.id !== receipt.id));
    setItems((current) => current.filter((item) => item.receiptId !== receipt.id));
  }

  async function removeCaptureBatch(batch: CaptureBatch) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    await receiptService.deleteCaptureBatch(user.id, batch);
    setCaptureBatches((current) => current.filter((item) => item.id !== batch.id));
  }

  async function getReceiptPreviewUrl(receipt: Receipt) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    return receiptService.getReceiptPreviewUrl(receipt);
  }

  return {
    receipts,
    captureBatches,
    items,
    loading,
    refreshing,
    error,
    reload: load,
    createReceipt,
    createReceiptBatch,
    updateReceipt,
    retryReceiptProcessing,
    getReceipt,
    getReceiptPages,
    getReceiptItems,
    getReceiptPreviewUrl,
    removeReceipt,
    removeCaptureBatch,
  };
}
