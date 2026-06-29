import { supabase } from "@/src/lib/supabase";
import {
  buildCaptureAssetOriginalPath,
  buildReceiptPageOriginalPath,
} from "@/src/lib/storage";
import {
  Receipt,
  ReceiptFileInput,
  ReceiptItem,
  ReceiptPage,
  ReceiptUpdateInput,
  ReceiptUploadInput,
} from "@/src/types/receipt";
import { CaptureAsset, CaptureBatch } from "@/src/types/capture";

const bucketName = "receipts";

async function invokeAuthedFunction(
  name: string,
  body: Record<string, unknown>,
) {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw sessionError;
  }

  if (!session?.access_token) {
    throw new Error(`No signed-in session available for ${name}.`);
  }

  const { error } = await supabase.functions.invoke(name, {
    body,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
  });

  if (error) {
    throw error;
  }
}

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
  category: string | null;
  raw_text: string | null;
  original_file_path: string;
  thumbnail_path: string | null;
  ocr_provider: string | null;
  ocr_confidence: number | null;
  completion_confidence: number | null;
  completion_reason: string | null;
  duplicate_of_receipt_id: string | null;
  duplicate_reason: string | null;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
};

type ReceiptPageRow = {
  id: string;
  receipt_id: string;
  user_id: string;
  page_number: number | null;
  source_type: ReceiptPage["sourceType"];
  original_file_path: string;
  thumbnail_path: string | null;
  raw_text: string | null;
  ocr_confidence: number | null;
  is_fragment: boolean;
  created_at: string;
  updated_at: string;
};

type ReceiptItemRow = {
  id: string;
  receipt_id: string;
  user_id: string;
  description: string;
  normalized_name: string;
  size_label: string | null;
  size_value: number | null;
  size_unit: string | null;
  quantity: number | null;
  unit_price: number | null;
  line_total: number | null;
  price_per_unit: number | null;
  price_unit: string | null;
  currency: string | null;
  position: number | null;
  confidence: number | null;
  created_at: string;
};

type CaptureBatchRow = {
  id: string;
  user_id: string;
  source_type: Receipt["sourceType"];
  status: CaptureBatch["status"];
  asset_count: number;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
};

type CaptureAssetRow = {
  id: string;
  batch_id: string;
  user_id: string;
  original_file_path: string;
  thumbnail_path: string | null;
  raw_text: string | null;
  ocr_confidence: number | null;
  processing_status: CaptureAsset["processingStatus"];
  receipt_id: string | null;
  position_hint: number | null;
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
    category: row.category,
    rawText: row.raw_text,
    originalFilePath: row.original_file_path,
    thumbnailPath: row.thumbnail_path,
    ocrProvider: row.ocr_provider,
    ocrConfidence: row.ocr_confidence,
    completionConfidence: row.completion_confidence,
    completionReason: row.completion_reason,
    duplicateOfReceiptId: row.duplicate_of_receipt_id,
    duplicateReason: row.duplicate_reason,
    failureReason: row.failure_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapReceiptItem(row: ReceiptItemRow): ReceiptItem {
  return {
    id: row.id,
    receiptId: row.receipt_id,
    userId: row.user_id,
    description: row.description,
    normalizedName: row.normalized_name,
    sizeLabel: row.size_label,
    sizeValue: row.size_value,
    sizeUnit: row.size_unit,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    lineTotal: row.line_total,
    pricePerUnit: row.price_per_unit,
    priceUnit: row.price_unit,
    currency: row.currency,
    position: row.position,
    confidence: row.confidence,
    createdAt: row.created_at,
  };
}

function mapCaptureBatch(row: CaptureBatchRow): CaptureBatch {
  return {
    id: row.id,
    userId: row.user_id,
    sourceType: row.source_type,
    status: row.status,
    assetCount: row.asset_count,
    failureReason: row.failure_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCaptureAsset(row: CaptureAssetRow): CaptureAsset {
  return {
    id: row.id,
    batchId: row.batch_id,
    userId: row.user_id,
    originalFilePath: row.original_file_path,
    thumbnailPath: row.thumbnail_path,
    rawText: row.raw_text,
    ocrConfidence: row.ocr_confidence,
    processingStatus: row.processing_status,
    receiptId: row.receipt_id,
    positionHint: row.position_hint,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapReceiptPage(row: ReceiptPageRow): ReceiptPage {
  return {
    id: row.id,
    receiptId: row.receipt_id,
    userId: row.user_id,
    pageNumber: row.page_number,
    sourceType: row.source_type,
    originalFilePath: row.original_file_path,
    thumbnailPath: row.thumbnail_path,
    rawText: row.raw_text,
    ocrConfidence: row.ocr_confidence,
    isFragment: row.is_fragment,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function toArrayBuffer(file: ReceiptFileInput) {
  const response = await fetch(file.uri);
  return response.arrayBuffer();
}

async function createReceiptDraft(userId: string, sourceType: Receipt["sourceType"]) {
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

async function createCaptureBatchDraft(
  userId: string,
  sourceType: Receipt["sourceType"],
  assetCount: number,
) {
  const { data, error } = await supabase
    .from("capture_batches")
    .insert({
      user_id: userId,
      source_type: sourceType,
      status: "uploading",
      asset_count: assetCount,
      failure_reason: null,
    })
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return mapCaptureBatch(data as CaptureBatchRow);
}

async function createCaptureAssetDraft(
  userId: string,
  batchId: string,
  positionHint: number,
) {
  const { data, error } = await supabase
    .from("capture_assets")
    .insert({
      user_id: userId,
      batch_id: batchId,
      original_file_path: "pending",
      processing_status: "uploaded",
      position_hint: positionHint,
    })
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return mapCaptureAsset(data as CaptureAssetRow);
}

async function createReceiptPageDraft(
  userId: string,
  receiptId: string,
  pageNumber: number,
  sourceType: ReceiptPage["sourceType"],
) {
  const { data, error } = await supabase
    .from("receipt_pages")
    .insert({
      receipt_id: receiptId,
      user_id: userId,
      page_number: pageNumber,
      source_type: sourceType,
      original_file_path: "pending",
    })
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return mapReceiptPage(data as ReceiptPageRow);
}

async function uploadReceiptPageOriginal(
  userId: string,
  receiptId: string,
  pageId: string,
  file: ReceiptFileInput,
) {
  const filePath = buildReceiptPageOriginalPath(userId, receiptId, pageId, file.name);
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

async function uploadCaptureAssetOriginal(
  userId: string,
  batchId: string,
  assetId: string,
  file: ReceiptFileInput,
) {
  const filePath = buildCaptureAssetOriginalPath(userId, batchId, assetId, file.name);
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

async function updateReceiptPageOriginalPath(pageId: string, filePath: string) {
  const { data, error } = await supabase
    .from("receipt_pages")
    .update({
      original_file_path: filePath,
    })
    .eq("id", pageId)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return mapReceiptPage(data as ReceiptPageRow);
}

async function updateCaptureAssetOriginalPath(assetId: string, filePath: string) {
  const { error } = await supabase
    .from("capture_assets")
    .update({
      original_file_path: filePath,
      updated_at: new Date().toISOString(),
    })
    .eq("id", assetId);

  if (error) {
    throw error;
  }
}

async function updateReceiptPrimaryPagePath(
  userId: string,
  receiptId: string,
  filePath: string,
  sourceType: Receipt["sourceType"],
) {
  const { data, error } = await supabase
    .from("receipts")
    .update({
      original_file_path: filePath,
      source_type: sourceType,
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
  try {
    await invokeAuthedFunction("process-receipt", { receiptId });
  } catch (error) {
    console.warn(
      "Unable to invoke process-receipt edge function.",
      error instanceof Error ? error.message : error,
    );

    await supabase
      .from("receipts")
      .update({
        status: "failed",
        failure_reason:
          error instanceof Error ? error.message : "Unable to start receipt processing.",
      })
      .eq("id", receiptId);
  }
}

async function triggerBatchProcessing(batchId: string) {
  try {
    await invokeAuthedFunction("process-batch", { batchId });
  } catch (error) {
    console.warn(
      "Unable to invoke process-batch edge function.",
      error instanceof Error ? error.message : error,
    );

    await supabase
      .from("capture_batches")
      .update({
        status: "failed",
        failure_reason:
          error instanceof Error ? error.message : "Unable to start batch processing.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", batchId);
  }
}

export const receiptService = {
  async listActiveCaptureBatches(userId: string): Promise<CaptureBatch[]> {
    const { data, error } = await supabase
      .from("capture_batches")
      .select("*")
      .eq("user_id", userId)
      .in("status", ["uploading", "queued", "processing", "needs_review", "failed"])
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return (data as CaptureBatchRow[]).map(mapCaptureBatch);
  },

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

  async getReceiptPages(userId: string, receiptId: string): Promise<ReceiptPage[]> {
    const { data, error } = await supabase
      .from("receipt_pages")
      .select("*")
      .eq("user_id", userId)
      .eq("receipt_id", receiptId)
      .order("page_number", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      throw error;
    }

    return (data as ReceiptPageRow[]).map(mapReceiptPage);
  },

  async getReceiptItems(userId: string, receiptId: string): Promise<ReceiptItem[]> {
    const { data, error } = await supabase
      .from("receipt_items")
      .select("*")
      .eq("user_id", userId)
      .eq("receipt_id", receiptId)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      throw error;
    }

    return (data as ReceiptItemRow[]).map(mapReceiptItem);
  },

  async listReceiptItems(userId: string): Promise<ReceiptItem[]> {
    const { data, error } = await supabase
      .from("receipt_items")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return (data as ReceiptItemRow[]).map(mapReceiptItem);
  },

  async createReceipt(userId: string, input: ReceiptUploadInput): Promise<Receipt> {
    if (input.pages.length === 0) {
      throw new Error("At least one receipt page is required.");
    }

    const draft = await createReceiptDraft(userId, input.pages[0].sourceType);
    const uploadedPaths: string[] = [];
    const createdPageIds: string[] = [];

    try {
      let primaryPagePath = "pending";

      for (const [index, pageInput] of input.pages.entries()) {
        const page = await createReceiptPageDraft(
          userId,
          draft.id,
          index + 1,
          pageInput.sourceType,
        );
        createdPageIds.push(page.id);

        const filePath = await uploadReceiptPageOriginal(
          userId,
          draft.id,
          page.id,
          pageInput.file,
        );
        uploadedPaths.push(filePath);

        await updateReceiptPageOriginalPath(page.id, filePath);

        if (index === 0) {
          primaryPagePath = filePath;
        }
      }

      const receipt = await updateReceiptPrimaryPagePath(
        userId,
        draft.id,
        primaryPagePath,
        input.pages[0].sourceType,
      );

      void triggerReceiptProcessing(draft.id);

      return receipt;
    } catch (error) {
      if (createdPageIds.length > 0) {
        await supabase.from("receipt_pages").delete().in("id", createdPageIds);
      }

      if (uploadedPaths.length > 0) {
        await supabase.storage.from(bucketName).remove(uploadedPaths);
      }

      await supabase.from("receipts").delete().eq("id", draft.id).eq("user_id", userId);
      throw error;
    }
  },

  async createReceiptBatch(userId: string, input: ReceiptUploadInput): Promise<CaptureBatch> {
    if (input.pages.length === 0) {
      throw new Error("At least one photo or document is required.");
    }

    const batch = await createCaptureBatchDraft(userId, input.pages[0].sourceType, input.pages.length);
    const uploadedPaths: string[] = [];
    const createdAssetIds: string[] = [];

    try {
      for (const [index, pageInput] of input.pages.entries()) {
        const asset = await createCaptureAssetDraft(userId, batch.id, index + 1);
        createdAssetIds.push(asset.id);

        const filePath = await uploadCaptureAssetOriginal(userId, batch.id, asset.id, pageInput.file);
        uploadedPaths.push(filePath);

        await updateCaptureAssetOriginalPath(asset.id, filePath);
      }

      const { error: batchQueuedError } = await supabase
        .from("capture_batches")
        .update({
          status: "queued",
          failure_reason: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", batch.id)
        .eq("user_id", userId);

      if (batchQueuedError) {
        throw batchQueuedError;
      }

      void triggerBatchProcessing(batch.id);

      return {
        ...batch,
        status: "queued",
      };
    } catch (error) {
      if (uploadedPaths.length > 0) {
        await supabase.storage.from(bucketName).remove(uploadedPaths);
      }

      if (createdAssetIds.length > 0) {
        await supabase.from("capture_assets").delete().in("id", createdAssetIds);
      }

      await supabase.from("capture_batches").delete().eq("id", batch.id).eq("user_id", userId);
      throw error;
    }
  },

  async updateReceipt(
    userId: string,
    receiptId: string,
    input: ReceiptUpdateInput,
  ): Promise<Receipt> {
    const hasCoreFields = Boolean(input.purchaseAt && input.totalAmount !== null && input.currency);
    const { data, error } = await supabase
      .from("receipts")
      .update({
        retailer_name: input.retailerName,
        purchase_at: input.purchaseAt,
        total_amount: input.totalAmount,
        currency: input.currency,
        vat_amount: input.vatAmount,
        payment_method: input.paymentMethod,
        category: input.category,
        ...(hasCoreFields
          ? {
              status: "ready" as const,
              completion_reason: null,
              failure_reason: null,
            }
          : {}),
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
        duplicate_of_receipt_id: null,
        duplicate_reason: null,
        failure_reason: null,
        completion_reason: null,
        completion_confidence: null,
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
    const pages = await this.getReceiptPages(userId, receipt.id);
    const { data: captureAssetData, error: captureAssetError } = await supabase
      .from("capture_assets")
      .select("id, batch_id, original_file_path, thumbnail_path")
      .eq("receipt_id", receipt.id)
      .eq("user_id", userId);

    if (captureAssetError) {
      throw captureAssetError;
    }

    const captureAssets = (captureAssetData ?? []) as Array<
      Pick<CaptureAssetRow, "id" | "batch_id" | "original_file_path" | "thumbnail_path">
    >;
    const captureAssetIds = captureAssets.map((asset) => asset.id);
    const captureBatchIds = [...new Set(captureAssets.map((asset) => asset.batch_id))];

    const { error } = await supabase
      .from("receipts")
      .delete()
      .eq("id", receipt.id)
      .eq("user_id", userId);

    if (error) {
      throw error;
    }

    if (captureAssetIds.length > 0) {
      const { error: deleteAssetsError } = await supabase
        .from("capture_assets")
        .delete()
        .in("id", captureAssetIds)
        .eq("user_id", userId);

      if (deleteAssetsError) {
        throw deleteAssetsError;
      }
    }

    for (const batchId of captureBatchIds) {
      const { data: remainingAssetData, error: remainingAssetError } = await supabase
        .from("capture_assets")
        .select("id")
        .eq("batch_id", batchId)
        .eq("user_id", userId)
        .limit(1);

      if (remainingAssetError) {
        throw remainingAssetError;
      }

      if ((remainingAssetData ?? []).length === 0) {
        const { error: deleteBatchError } = await supabase
          .from("capture_batches")
          .delete()
          .eq("id", batchId)
          .eq("user_id", userId);

        if (deleteBatchError) {
          throw deleteBatchError;
        }
      }
    }

    const paths = [
      receipt.originalFilePath,
      receipt.thumbnailPath,
      ...pages.flatMap((page) => [page.originalFilePath, page.thumbnailPath]),
      ...captureAssets.flatMap((asset) => [asset.original_file_path, asset.thumbnail_path]),
    ].filter((path): path is string => Boolean(path && path !== "pending"));

    const uniquePaths = [...new Set(paths)];

    if (uniquePaths.length > 0) {
      const storage = await supabase.storage.from(bucketName).remove(uniquePaths);

      if (storage.error) {
        throw storage.error;
      }
    }
  },

  async deleteCaptureBatch(userId: string, batch: CaptureBatch) {
    const { data: assetData, error: assetError } = await supabase
      .from("capture_assets")
      .select("original_file_path, thumbnail_path")
      .eq("batch_id", batch.id)
      .eq("user_id", userId);

    if (assetError) {
      throw assetError;
    }

    const { error } = await supabase
      .from("capture_batches")
      .delete()
      .eq("id", batch.id)
      .eq("user_id", userId);

    if (error) {
      throw error;
    }

    const paths = ((assetData ?? []) as Array<Pick<CaptureAssetRow, "original_file_path" | "thumbnail_path">>)
      .flatMap((asset) =>
        [asset.original_file_path, asset.thumbnail_path].filter(
          (path): path is string => Boolean(path && path !== "pending"),
        ),
      );

    if (paths.length > 0) {
      const storage = await supabase.storage.from(bucketName).remove(paths);

      if (storage.error) {
        throw storage.error;
      }
    }
  },
};
