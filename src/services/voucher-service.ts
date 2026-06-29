import { buildVoucherOriginalPath } from "@/src/lib/storage";
import { supabase } from "@/src/lib/supabase";
import {
  Voucher,
  VoucherCreateInput,
  VoucherOfferType,
  VoucherStatus,
  VoucherUpdateInput,
} from "@/src/types/voucher";

const bucketName = "receipts";

type VoucherRow = {
  id: string;
  user_id: string;
  source_type: Voucher["sourceType"];
  status: VoucherStatus;
  store_name: string | null;
  offer_title: string | null;
  offer_type: VoucherOfferType;
  value_amount: number | null;
  points_amount: number | null;
  barcode_value: string | null;
  barcode_format: string | null;
  valid_from: string | null;
  expires_at: string | null;
  terms_text: string | null;
  raw_text: string | null;
  original_file_path: string;
  thumbnail_path: string | null;
  redeemed_at: string | null;
  created_at: string;
  updated_at: string;
};

function mapVoucher(row: VoucherRow): Voucher {
  return {
    id: row.id,
    userId: row.user_id,
    sourceType: row.source_type,
    status: row.status,
    storeName: row.store_name,
    offerTitle: row.offer_title,
    offerType: row.offer_type,
    valueAmount: row.value_amount,
    pointsAmount: row.points_amount,
    barcodeValue: row.barcode_value,
    barcodeFormat: row.barcode_format,
    validFrom: row.valid_from,
    expiresAt: row.expires_at,
    termsText: row.terms_text,
    rawText: row.raw_text,
    originalFilePath: row.original_file_path,
    thumbnailPath: row.thumbnail_path,
    redeemedAt: row.redeemed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function toArrayBuffer(file: VoucherCreateInput["file"]) {
  const response = await fetch(file.uri);
  return response.arrayBuffer();
}

function getInitialStatus(input: Pick<VoucherCreateInput, "storeName" | "offerTitle" | "expiresAt">): VoucherStatus {
  if (!input.storeName || !input.offerTitle || !input.expiresAt) {
    return "needs_review";
  }

  return "active";
}

async function createVoucherDraft(userId: string, input: VoucherCreateInput) {
  const { data, error } = await supabase
    .from("vouchers")
    .insert({
      user_id: userId,
      source_type: input.sourceType,
      status: getInitialStatus(input),
      store_name: input.storeName,
      offer_title: input.offerTitle,
      offer_type: input.offerType,
      value_amount: input.valueAmount,
      points_amount: input.pointsAmount,
      barcode_value: input.barcodeValue,
      expires_at: input.expiresAt,
      terms_text: input.termsText,
      original_file_path: "pending",
    })
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return mapVoucher(data as VoucherRow);
}

async function uploadVoucherOriginal(
  userId: string,
  voucherId: string,
  input: VoucherCreateInput,
) {
  const filePath = buildVoucherOriginalPath(userId, voucherId, input.file.name);
  const arrayBuffer = await toArrayBuffer(input.file);
  const { error } = await supabase.storage.from(bucketName).upload(filePath, arrayBuffer, {
    contentType: input.file.mimeType,
    upsert: true,
  });

  if (error) {
    throw error;
  }

  return filePath;
}

export const voucherService = {
  async listVouchers(userId: string): Promise<Voucher[]> {
    const { data, error } = await supabase
      .from("vouchers")
      .select("*")
      .eq("user_id", userId)
      .order("expires_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return (data as VoucherRow[]).map(mapVoucher);
  },

  async getVoucher(userId: string, voucherId: string): Promise<Voucher> {
    const { data, error } = await supabase
      .from("vouchers")
      .select("*")
      .eq("id", voucherId)
      .eq("user_id", userId)
      .single();

    if (error) {
      throw error;
    }

    return mapVoucher(data as VoucherRow);
  },

  async createVoucher(userId: string, input: VoucherCreateInput): Promise<Voucher> {
    const draft = await createVoucherDraft(userId, input);
    let uploadedPath: string | null = null;

    try {
      uploadedPath = await uploadVoucherOriginal(userId, draft.id, input);

      const { data, error } = await supabase
        .from("vouchers")
        .update({
          original_file_path: uploadedPath,
          updated_at: new Date().toISOString(),
        })
        .eq("id", draft.id)
        .eq("user_id", userId)
        .select("*")
        .single();

      if (error) {
        throw error;
      }

      return mapVoucher(data as VoucherRow);
    } catch (error) {
      if (uploadedPath) {
        await supabase.storage.from(bucketName).remove([uploadedPath]);
      }

      await supabase.from("vouchers").delete().eq("id", draft.id).eq("user_id", userId);
      throw error;
    }
  },

  async updateVoucher(
    userId: string,
    voucherId: string,
    input: VoucherUpdateInput,
  ): Promise<Voucher> {
    const { data, error } = await supabase
      .from("vouchers")
      .update({
        store_name: input.storeName,
        offer_title: input.offerTitle,
        offer_type: input.offerType,
        value_amount: input.valueAmount,
        points_amount: input.pointsAmount,
        barcode_value: input.barcodeValue,
        expires_at: input.expiresAt,
        terms_text: input.termsText,
        status: getInitialStatus(input),
        updated_at: new Date().toISOString(),
      })
      .eq("id", voucherId)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return mapVoucher(data as VoucherRow);
  },

  async setVoucherStatus(
    userId: string,
    voucherId: string,
    status: VoucherStatus,
  ): Promise<Voucher> {
    const { data, error } = await supabase
      .from("vouchers")
      .update({
        status,
        redeemed_at: status === "redeemed" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", voucherId)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return mapVoucher(data as VoucherRow);
  },

  async getVoucherPreviewUrl(voucher: Voucher) {
    if (voucher.originalFilePath === "pending") {
      throw new Error("The voucher image is not available yet.");
    }

    const { data, error } = await supabase.storage
      .from(bucketName)
      .createSignedUrl(voucher.originalFilePath, 60 * 10);

    if (error) {
      throw error;
    }

    return data.signedUrl;
  },

  async deleteVoucher(userId: string, voucher: Voucher) {
    const { error } = await supabase
      .from("vouchers")
      .delete()
      .eq("id", voucher.id)
      .eq("user_id", userId);

    if (error) {
      throw error;
    }

    const paths = [voucher.originalFilePath, voucher.thumbnailPath].filter(
      (path): path is string => Boolean(path && path !== "pending"),
    );

    if (paths.length > 0) {
      const storage = await supabase.storage.from(bucketName).remove(paths);

      if (storage.error) {
        throw storage.error;
      }
    }
  },
};
