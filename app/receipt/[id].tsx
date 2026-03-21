import { Link, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ReceiptStatusBadge } from "@/src/components/receipt-status-badge";
import { useReceipts } from "@/src/hooks/use-receipts";
import { Receipt, ReceiptItem, ReceiptPage } from "@/src/types/receipt";

function formatAmount(receipt: Receipt) {
  if (receipt.totalAmount === null) {
    return "Pending extraction";
  }

  if (!receipt.currency) {
    return receipt.totalAmount.toFixed(2);
  }

  return `${receipt.currency} ${receipt.totalAmount.toFixed(2)}`;
}

function formatDate(value: string | null) {
  if (!value) {
    return "Pending extraction";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatConfidence(value: number | null) {
  if (value === null) {
    return "Not recorded yet";
  }

  return `${Math.round(value * 100)}%`;
}

function formatLabelValue(value: string | number | null) {
  if (value === null || value === "") {
    return "Pending extraction";
  }

  return String(value);
}

function formatItemAmount(value: number | null, currency: string | null) {
  if (value === null) {
    return null;
  }

  if (!currency) {
    return value.toFixed(2);
  }

  return `${currency} ${value.toFixed(2)}`;
}

function formatPricePerUnit(value: number | null, unit: string | null, currency: string | null) {
  if (value === null || !unit) {
    return null;
  }

  const amount = formatItemAmount(value, currency);

  if (!amount) {
    return null;
  }

  return `${amount}/${unit}`;
}

export default function ReceiptDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    receipts,
    loading,
    error,
    getReceipt,
    getReceiptItems,
    getReceiptPages,
    getReceiptPreviewUrl,
    retryReceiptProcessing,
  } = useReceipts();
  const [receipt, setReceipt] = useState<Receipt | null>(
    receipts.find((item) => item.id === id) ?? null,
  );
  const [pages, setPages] = useState<ReceiptPage[]>([]);
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [openingOriginal, setOpeningOriginal] = useState(false);

  useEffect(() => {
    if (!id) {
      return;
    }

    const existing = receipts.find((item) => item.id === id);

    if (existing) {
      setReceipt(existing);
      return;
    }

    void getReceipt(id)
      .then(setReceipt)
      .catch((loadError) => {
        setDetailError(
          loadError instanceof Error ? loadError.message : "Unable to load receipt.",
        );
      });
  }, [id, receipts]);

  useEffect(() => {
    if (!id) {
      return;
    }

    void getReceiptPages(id)
      .then(setPages)
      .catch(() => {
        setPages([]);
      });
  }, [id, receipt?.updatedAt]);

  useEffect(() => {
    if (!id) {
      return;
    }

    void getReceiptItems(id)
      .then(setItems)
      .catch(() => {
        setItems([]);
      });
  }, [id, receipt?.updatedAt]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0f766e" />
        </View>
      </SafeAreaView>
    );
  }

  if (!receipt) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text>{detailError ?? error ?? "Receipt not found."}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.retailer}>{receipt.retailerName ?? "Receipt processing..."}</Text>
            <ReceiptStatusBadge status={receipt.status} />
          </View>
          <Text style={styles.amount}>{formatAmount(receipt)}</Text>
          <Text style={styles.meta}>Purchased {formatDate(receipt.purchaseAt)}</Text>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Extracted fields</Text>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Retailer</Text>
              <Text style={styles.fieldValue}>{formatLabelValue(receipt.retailerName)}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Date</Text>
              <Text style={styles.fieldValue}>{formatDate(receipt.purchaseAt)}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Total</Text>
              <Text style={styles.fieldValue}>{formatAmount(receipt)}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>VAT</Text>
              <Text style={styles.fieldValue}>{formatLabelValue(receipt.vatAmount)}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Payment</Text>
              <Text style={styles.fieldValue}>{formatLabelValue(receipt.paymentMethod)}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Processing</Text>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Source</Text>
              <Text style={styles.fieldValue}>{receipt.sourceType}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>OCR provider</Text>
              <Text style={styles.fieldValue}>{formatLabelValue(receipt.ocrProvider)}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Confidence</Text>
              <Text style={styles.fieldValue}>{formatConfidence(receipt.ocrConfidence)}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Pages attached</Text>
              <Text style={styles.fieldValue}>{pages.length || 1}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Stored path</Text>
              <Text style={styles.pathValue}>{receipt.originalFilePath}</Text>
            </View>
          </View>

          {items.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Extracted items</Text>
              <View style={styles.itemsList}>
                {items.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.itemCopy}>
                      <Text style={styles.itemDescription}>{item.description}</Text>
                      <Text style={styles.itemMeta}>
                        {[
                          item.sizeLabel ? `Size ${item.sizeLabel}` : null,
                          item.quantity !== null ? `Qty ${item.quantity}` : null,
                          item.unitPrice !== null
                            ? `Unit ${formatItemAmount(item.unitPrice, item.currency)}`
                            : null,
                          formatPricePerUnit(item.pricePerUnit, item.priceUnit, item.currency),
                          item.confidence !== null
                            ? `${Math.round(item.confidence * 100)}% conf`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </View>
                    <Text style={styles.itemAmount}>
                      {formatItemAmount(item.lineTotal ?? item.unitPrice, item.currency) ?? "Pending"}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {receipt.status === "incomplete" && receipt.completionReason ? (
            <View style={styles.incompleteCard}>
              <Text style={styles.incompleteTitle}>Receipt may be incomplete</Text>
              <Text style={styles.incompleteText}>{receipt.completionReason}</Text>
            </View>
          ) : null}

          {receipt.status === "duplicate" && receipt.duplicateReason ? (
            <View style={styles.duplicateCard}>
              <Text style={styles.duplicateTitle}>Duplicate receipt detected</Text>
              <Text style={styles.duplicateText}>{receipt.duplicateReason}</Text>
              {receipt.duplicateOfReceiptId ? (
                <Link href={`/receipt/${receipt.duplicateOfReceiptId}`}>View original receipt</Link>
              ) : null}
            </View>
          ) : null}

          {receipt.failureReason ? (
            <View style={styles.failureCard}>
              <Text style={styles.failureTitle}>Processing failed</Text>
              <Text style={styles.failure}>{receipt.failureReason}</Text>
            </View>
          ) : null}

          <View style={styles.rawTextBlock}>
            <Text style={styles.rawTextTitle}>Raw OCR text</Text>
            <Text style={styles.rawText}>
              {receipt.rawText ?? "No OCR text stored yet for this receipt."}
            </Text>
          </View>

          {receipt.originalFilePath !== "pending" ? (
            <TouchableOpacity
              style={styles.openButton}
              disabled={openingOriginal}
              onPress={() => {
                setOpeningOriginal(true);
                void getReceiptPreviewUrl(receipt)
                  .then(async (url) => {
                    const supported = await Linking.canOpenURL(url);

                    if (!supported) {
                      throw new Error("This device cannot open the receipt preview URL.");
                    }

                    await Linking.openURL(url);
                  })
                  .catch((openError) => {
                    Alert.alert(
                      "Unable to open original",
                      openError instanceof Error
                        ? openError.message
                        : "The original receipt could not be opened.",
                    );
                  })
                  .finally(() => {
                    setOpeningOriginal(false);
                  });
              }}
            >
              <Text style={styles.openButtonText}>
                {openingOriginal ? "Opening original..." : "Open Original Receipt"}
              </Text>
            </TouchableOpacity>
          ) : null}

          {receipt.status === "failed" || receipt.status === "incomplete" ? (
            <TouchableOpacity
              style={styles.retryButton}
              disabled={retrying}
              onPress={() => {
                setRetrying(true);
                void retryReceiptProcessing(receipt.id)
                  .then(setReceipt)
                  .finally(() => {
                    setRetrying(false);
                  });
              }}
            >
              <Text style={styles.retryText}>{retrying ? "Retrying..." : "Retry Processing"}</Text>
            </TouchableOpacity>
          ) : null}

          <Link href={`/receipt/${receipt.id}/edit`}>Edit receipt</Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f5f5f4",
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 48,
  },
  card: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 20,
    padding: 24,
    gap: 14,
  },
  header: {
    gap: 10,
  },
  retailer: {
    fontSize: 28,
    fontWeight: "700",
    color: "#18181b",
  },
  amount: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0f766e",
  },
  meta: {
    fontSize: 15,
    color: "#3f3f46",
  },
  section: {
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "#e7e5e4",
    paddingTop: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#18181b",
  },
  fieldRow: {
    gap: 4,
  },
  fieldLabel: {
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: "#71717a",
    fontWeight: "700",
  },
  fieldValue: {
    fontSize: 16,
    color: "#18181b",
  },
  pathValue: {
    fontSize: 14,
    color: "#3f3f46",
  },
  itemsList: {
    gap: 12,
  },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  itemCopy: {
    flex: 1,
    gap: 2,
  },
  itemDescription: {
    fontSize: 16,
    color: "#18181b",
    fontWeight: "600",
  },
  itemMeta: {
    fontSize: 13,
    color: "#71717a",
    lineHeight: 18,
  },
  itemAmount: {
    fontSize: 15,
    color: "#18181b",
    fontWeight: "700",
  },
  failureCard: {
    borderRadius: 16,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    padding: 16,
    gap: 6,
  },
  failureTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#991b1b",
  },
  failure: {
    fontSize: 15,
    color: "#b91c1c",
  },
  incompleteCard: {
    borderRadius: 16,
    backgroundColor: "#faf5ff",
    borderWidth: 1,
    borderColor: "#e9d5ff",
    padding: 16,
    gap: 6,
  },
  incompleteTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#6b21a8",
  },
  incompleteText: {
    fontSize: 15,
    color: "#6b21a8",
    lineHeight: 22,
  },
  duplicateCard: {
    borderRadius: 16,
    backgroundColor: "#fff7ed",
    borderWidth: 1,
    borderColor: "#fdba74",
    padding: 16,
    gap: 6,
  },
  duplicateTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#9a3412",
  },
  duplicateText: {
    fontSize: 15,
    color: "#9a3412",
    lineHeight: 22,
  },
  rawTextBlock: {
    marginTop: 8,
    gap: 8,
  },
  rawTextTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#18181b",
  },
  rawText: {
    marginTop: 8,
    fontSize: 16,
    lineHeight: 24,
    color: "#18181b",
  },
  openButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#fafaf9",
  },
  openButtonText: {
    color: "#18181b",
    fontSize: 16,
    fontWeight: "600",
  },
  retryButton: {
    borderRadius: 14,
    backgroundColor: "#18181b",
    paddingVertical: 14,
    alignItems: "center",
  },
  retryText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
