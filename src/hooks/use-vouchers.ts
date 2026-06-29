import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/src/hooks/use-auth";
import { voucherService } from "@/src/services/voucher-service";
import {
  Voucher,
  VoucherCreateInput,
  VoucherStatus,
  VoucherUpdateInput,
} from "@/src/types/voucher";

export function useVouchers() {
  const { user } = useAuth();
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (options?: { silent?: boolean }) => {
    if (!user) {
      setVouchers([]);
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
      setVouchers(await voucherService.listVouchers(user.id));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load vouchers.");
    } finally {
      if (silent) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function createVoucher(input: VoucherCreateInput) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const created = await voucherService.createVoucher(user.id, input);
    setVouchers((current) => [created, ...current]);
    return created;
  }

  async function updateVoucher(voucherId: string, input: VoucherUpdateInput) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const updated = await voucherService.updateVoucher(user.id, voucherId, input);
    setVouchers((current) =>
      current.map((voucher) => (voucher.id === voucherId ? updated : voucher)),
    );
    return updated;
  }

  async function setVoucherStatus(voucherId: string, status: VoucherStatus) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const updated = await voucherService.setVoucherStatus(user.id, voucherId, status);
    setVouchers((current) =>
      current.map((voucher) => (voucher.id === voucherId ? updated : voucher)),
    );
    return updated;
  }

  async function getVoucher(voucherId: string) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    const existing = vouchers.find((voucher) => voucher.id === voucherId);

    if (existing) {
      return existing;
    }

    const loaded = await voucherService.getVoucher(user.id, voucherId);
    setVouchers((current) => [loaded, ...current.filter((voucher) => voucher.id !== voucherId)]);
    return loaded;
  }

  async function removeVoucher(voucher: Voucher) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    await voucherService.deleteVoucher(user.id, voucher);
    setVouchers((current) => current.filter((item) => item.id !== voucher.id));
  }

  async function getVoucherPreviewUrl(voucher: Voucher) {
    if (!user) {
      throw new Error("You must be signed in.");
    }

    return voucherService.getVoucherPreviewUrl(voucher);
  }

  return {
    vouchers,
    loading,
    refreshing,
    error,
    reload: load,
    createVoucher,
    updateVoucher,
    setVoucherStatus,
    getVoucher,
    getVoucherPreviewUrl,
    removeVoucher,
  };
}
