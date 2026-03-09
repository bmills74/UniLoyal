import { supabase } from "@/src/lib/supabase";
import { buildOriginalReceiptPath } from "@/src/lib/storage";
import {
  Receipt,
  ReceiptFileInput,
  ReceiptSourceType,
  ReceiptUpdateInput,
  ReceiptUploadInput,
} from "@/src/types/receipt";

const bucketName = "receipts";

type ReceiptRow = {
  id: string;
  user_id: string;
  source_type: Receipt["sourceType"];
  status: Receipt["status"];
  retailer_name: string | null;
  purchase_at: string | null;
  total_amount: number | null;
  currency: string | null;
  vat_amount: number | null;
  payment_method: string | null;
  raw_text: string | null;
  original_file_path: string;
  thumbnail_path: string | null;
  ocr_provider: string | null;
  ocr_confidence: number | null;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
};

function mapReceipt(row: ReceiptRow): Receipt {
  return {
    id: row.id,
    userId: row.user_id,
    sourceType: row.source_type,
    status: row.status,
    retailerName: row.retailer_name,
    purchaseAt: row.purchase_at,
    totalAmount: row.total_amount,
    currency: row.currency,
    vatAmount: row.vat_amount,
    paymentMethod: row.payment_method,
    rawText: row.raw_text,
    originalFilePath: row.original_file_path,
    thumbnailPath: row.thumbnail_path,
    ocrProvider: row.ocr_provider,
    ocrConfidence: row.ocr_confidence,
    failureReason: row.failure_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function toArrayBuffer(file: ReceiptFileInput) {
  const response = await fetch(file.uri);
  return response.arrayBuffer();
}

async function createReceiptDraft(userId: string, sourceType: ReceiptSourceType) {
  const { data, error } = await supabase
    .from("receipts")
    .insert({
      user_id: userId,
      source_type: sourceType,
      status: "uploaded",
      original_file_path: "pending",
    })
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return mapReceipt(data as ReceiptRow);
}

async function uploadReceiptOriginal(userId: string, receiptId: string, file: ReceiptFileInput) {
  const filePath = buildOriginalReceiptPath(userId, receiptId, file.name);
  const arrayBuffer = await toArrayBuffer(file);
  const { error } = await supabase.storage.from(bucketName).upload(filePath, arrayBuffer, {
    contentType: file.mimeType,
    upsert: true,
  });

  if (error) {
    throw error;
  }

  return filePath;
}

async function updateOriginalFilePath(userId: string, receiptId: string, filePath: string) {
  const { data, error } = await supabase
    .from("receipts")
    .update({
      original_file_path: filePath,
    })
    .eq("id", receiptId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return mapReceipt(data as ReceiptRow);
}

async function triggerReceiptProcessing(receiptId: string) {
  const { error } = await supabase.functions.invoke("process-receipt", {
    body: { receiptId },
  });

  if (error) {
    console.warn("Unable to invoke process-receipt edge function.", error.message);
  }
}

export const receiptService = {
  async listReceipts(userId: string): Promise<Receipt[]> {
    const { data, error } = await supabase
      .from("receipts")
      .select("*")
      .eq("user_id", userId)
      .order("purchase_at", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return (data as ReceiptRow[]).map(mapReceipt);
  },

  async getReceipt(userId: string, receiptId: string): Promise<Receipt> {
    const { data, error } = await supabase
      .from("receipts")
      .select("*")
      .eq("id", receiptId)
      .eq("user_id", userId)
      .single();

    if (error) {
      throw error;
    }

    return mapReceipt(data as ReceiptRow);
  },

  async createReceipt(userId: string, input: ReceiptUploadInput): Promise<Receipt> {
    const draft = await createReceiptDraft(userId, input.sourceType);

    try {
      const filePath = await uploadReceiptOriginal(userId, draft.id, input.file);
      const receipt = await updateOriginalFilePath(userId, draft.id, filePath);

      void triggerReceiptProcessing(draft.id);

      return receipt;
    } catch (error) {
      await supabase.from("receipts").delete().eq("id", draft.id).eq("user_id", userId);
      throw error;
    }
  },

  async updateReceipt(
    userId: string,
    receiptId: string,
    input: ReceiptUpdateInput,
  ): Promise<Receipt> {
    const { data, error } = await supabase
      .from("receipts")
      .update({
        retailer_name: input.retailerName,
        purchase_at: input.purchaseAt,
        total_amount: input.totalAmount,
        currency: input.currency,
        vat_amount: input.vatAmount,
        payment_method: input.paymentMethod,
      })
      .eq("id", receiptId)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return mapReceipt(data as ReceiptRow);
  },

  async retryReceiptProcessing(userId: string, receiptId: string): Promise<Receipt> {
    const { data, error } = await supabase
      .from("receipts")
      .update({
        status: "uploaded",
        failure_reason: null,
      })
      .eq("id", receiptId)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    void triggerReceiptProcessing(receiptId);

    return mapReceipt(data as ReceiptRow);
  },

  async getReceiptPreviewUrl(receipt: Receipt) {
    if (receipt.originalFilePath === "pending") {
      throw new Error("The original receipt file is not available yet.");
    }

    const { data, error } = await supabase.storage
      .from(bucketName)
      .createSignedUrl(receipt.originalFilePath, 60 * 10);

    if (error) {
      throw error;
    }

    return data.signedUrl;
  },

  async deleteReceipt(userId: string, receipt: Receipt) {
    const { error } = await supabase
      .from("receipts")
      .delete()
      .eq("id", receipt.id)
      .eq("user_id", userId);

    if (error) {
      throw error;
    }

    if (receipt.originalFilePath !== "pending") {
      const paths = [receipt.originalFilePath];

      if (receipt.thumbnailPath) {
        paths.push(receipt.thumbnailPath);
      }

      const storage = await supabase.storage.from(bucketName).remove(paths);

      if (storage.error) {
        throw storage.error;
      }
    }
  },
};
