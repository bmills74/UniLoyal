import { Link } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { ReceiptStatusBadge } from "@/src/components/receipt-status-badge";
import { Receipt } from "@/src/types/receipt";

type ReceiptListProps = {
  title: string;
  description: string;
  receipts: Receipt[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
  onDelete: (receipt: Receipt) => Promise<void>;
  emptyLabel?: string;
};

function formatAmount(receipt: Receipt) {
  if (receipt.totalAmount === null || !receipt.currency) {
    return "Total pending";
  }

  return `${receipt.currency} ${receipt.totalAmount.toFixed(2)}`;
}

export function ReceiptList({
  title,
  description,
  receipts,
  loading,
  refreshing,
  error,
  onRefresh,
  onDelete,
  emptyLabel = "No receipts yet.",
}: ReceiptListProps) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </View>
        <TouchableOpacity style={styles.refreshButton} onPress={onRefresh} disabled={refreshing}>
          <Text style={styles.refreshText}>{refreshing ? "Refreshing..." : "Refresh"}</Text>
        </TouchableOpacity>
      </View>
      {loading ? <ActivityIndicator size="large" color="#0f766e" /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!loading && receipts.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>{emptyLabel}</Text>
        </View>
      ) : null}
      {receipts.map((receipt) => (
        <View key={receipt.id} style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.cardCopy}>
              <Text style={styles.retailer}>{receipt.retailerName ?? "Receipt processing..."}</Text>
              <Text style={styles.meta}>
                {receipt.purchaseAt ?? "Purchase date pending"} · {formatAmount(receipt)}
              </Text>
            </View>
            <ReceiptStatusBadge status={receipt.status} />
          </View>
          <Text style={styles.supporting}>
            {receipt.failureReason
              ? receipt.failureReason
              : receipt.rawText
                ? "OCR text available"
                : "Original uploaded and waiting for extraction."}
          </Text>
          <View style={styles.actions}>
            <Link href={`/receipt/${receipt.id}`}>View</Link>
            <Link href={`/receipt/${receipt.id}/edit`}>Edit</Link>
            <TouchableOpacity onPress={() => void onDelete(receipt)}>
              <Text style={styles.delete}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  headerCopy: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#18181b",
  },
  description: {
    fontSize: 16,
    lineHeight: 22,
    color: "#52525b",
  },
  refreshButton: {
    minWidth: 108,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#e7e5e4",
    alignItems: "center",
  },
  refreshText: {
    fontWeight: "600",
    color: "#18181b",
  },
  error: {
    color: "#b91c1c",
    fontSize: 14,
  },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 18,
    padding: 20,
  },
  emptyText: {
    fontSize: 16,
    color: "#52525b",
  },
  card: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  cardCopy: {
    flex: 1,
    gap: 4,
  },
  retailer: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  meta: {
    fontSize: 14,
    color: "#52525b",
  },
  supporting: {
    fontSize: 15,
    color: "#3f3f46",
    lineHeight: 22,
  },
  actions: {
    flexDirection: "row",
    gap: 16,
  },
  delete: {
    color: "#b91c1c",
  },
});
