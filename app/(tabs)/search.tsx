import { useEffect, useMemo, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { CaptureBatchList } from "@/src/components/capture-batch-list";
import { PendingUploadList } from "@/src/components/pending-upload-list";
import { ReceiptList } from "@/src/components/receipt-list";
import { ScreenContainer } from "@/src/components/screen-container";
import { usePendingUploads } from "@/src/hooks/use-pending-uploads";
import { useReceiptSearch } from "@/src/hooks/use-receipt-search";
import { useReceipts } from "@/src/hooks/use-receipts";
import { DashboardCategory } from "@/src/types/dashboard";
import { Receipt } from "@/src/types/receipt";

function formatMonthFilterLabel(month: string) {
  if (month === "current") {
    return "This month";
  }

  const [year, monthNumber] = month.split("-").map((part) => Number(part));

  if (!year || !monthNumber) {
    return month;
  }

  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, monthNumber - 1, 1));
}

function formatDuplicateAmount(receipt: Receipt) {
  if (receipt.totalAmount === null) {
    return "Total pending";
  }

  if (!receipt.currency) {
    return receipt.totalAmount.toFixed(2);
  }

  return `${receipt.currency} ${receipt.totalAmount.toFixed(2)}`;
}

export default function SearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    query?: string;
    category?: DashboardCategory;
    month?: string;
    duplicate?: "review";
  }>();
  const [query, setQuery] = useState(params.query ?? "");
  const [deletingDuplicates, setDeletingDuplicates] = useState(false);
  const {
    uploads: pendingUploads,
    revision: pendingUploadRevision,
    dismissUpload,
  } = usePendingUploads();
  const {
    receipts,
    captureBatches,
    loading,
    refreshing,
    error,
    reload,
    removeReceipt,
    removeCaptureBatch,
  } = useReceipts();
  const effectiveQuery = query;
  const activeCategory = params.category ?? null;
  const activeMonth = params.month ?? null;
  const activeMonthLabel = activeMonth ? formatMonthFilterLabel(activeMonth) : null;

  useEffect(() => {
    setQuery(params.query ?? "");
  }, [params.query]);

  useEffect(() => {
    if (pendingUploadRevision > 0) {
      void reload({ silent: true });
    }
  }, [pendingUploadRevision, reload]);

  const filteredReceipts = useReceiptSearch(receipts, effectiveQuery, {
    category: activeCategory,
    month: activeMonth,
  });
  const duplicateReceipts = useMemo(
    () => receipts.filter((receipt) => receipt.status === "duplicate"),
    [receipts],
  );
  const needsAttentionReceipts = useMemo(
    () =>
      receipts.filter(
        (receipt) =>
          receipt.status !== "duplicate" &&
          receipt.status !== "failed" &&
          receipt.purchaseAt === null,
      ),
    [receipts],
  );
  const needsAttentionReceiptIds = useMemo(
    () => new Set(needsAttentionReceipts.map((receipt) => receipt.id)),
    [needsAttentionReceipts],
  );
  const regularFilteredReceipts = useMemo(
    () =>
      filteredReceipts.filter(
        (receipt) =>
          receipt.status !== "duplicate" &&
          !needsAttentionReceiptIds.has(receipt.id),
      ),
    [filteredReceipts, needsAttentionReceiptIds],
  );
  const description = useMemo(() => {
    const filters = [
      activeCategory ? activeCategory : null,
      activeMonthLabel,
    ].filter(Boolean);

    if (!effectiveQuery.trim() && filters.length === 0) {
      return "Search by retailer, OCR text, amount, status, or date.";
    }

    if (effectiveQuery.trim() && filters.length > 0) {
      return `Showing ${filters.join(" · ")} filtered by "${effectiveQuery.trim()}".`;
    }

    if (effectiveQuery.trim()) {
      return `Showing results for "${effectiveQuery.trim()}".`;
    }

    return `Showing ${filters.join(" · ")}.`;
  }, [activeCategory, activeMonthLabel, effectiveQuery]);

  const hasDrilldownFilters = Boolean(
    activeCategory || activeMonth || params.duplicate === "review",
  );

  async function deleteAllDuplicates() {
    if (duplicateReceipts.length === 0 || deletingDuplicates) {
      return;
    }

    setDeletingDuplicates(true);

    try {
      for (const receipt of duplicateReceipts) {
        await removeReceipt(receipt);
      }
    } finally {
      setDeletingDuplicates(false);
    }
  }

  return (
    <ScreenContainer scrollable>
      <PendingUploadList uploads={pendingUploads} onDismiss={dismissUpload} />
      <CaptureBatchList batches={captureBatches} onDelete={removeCaptureBatch} />
      {duplicateReceipts.length > 0 ? (
        <View
          style={[
            styles.duplicateSection,
            params.duplicate === "review" ? styles.duplicateSectionActive : null,
          ]}
        >
          <View style={styles.duplicateHeader}>
            <View style={styles.duplicateCopy}>
              <Text style={styles.duplicateTitle}>Duplicate review</Text>
              <Text style={styles.duplicateDescription}>
                Review duplicates here first, then delete the extra copies you do not want to keep.
              </Text>
            </View>
            <Pressable
              disabled={deletingDuplicates}
              onPress={() =>
                Alert.alert(
                  "Delete all duplicates?",
                  `Delete ${duplicateReceipts.length} duplicate receipt${duplicateReceipts.length === 1 ? "" : "s"}? This cannot be undone.`,
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete all",
                      style: "destructive",
                      onPress: () => {
                        void deleteAllDuplicates();
                      },
                    },
                  ],
                )
              }
            >
              <Text
                style={[
                  styles.deleteAllText,
                  deletingDuplicates ? styles.deleteAllTextDisabled : null,
                ]}
              >
                {deletingDuplicates ? "Deleting..." : "Delete all"}
              </Text>
            </Pressable>
          </View>
          <View style={styles.duplicateList}>
            {duplicateReceipts.map((receipt) => (
              <View key={receipt.id} style={styles.duplicateCard}>
                <View style={styles.duplicateCardTop}>
                  <View style={styles.duplicateCardCopy}>
                    <Text style={styles.duplicateRetailer}>
                      {receipt.retailerName ?? "Duplicate receipt"}
                    </Text>
                    <Text style={styles.duplicateMeta}>
                      {receipt.purchaseAt ?? "Purchase date pending"} · {formatDuplicateAmount(receipt)}
                    </Text>
                  </View>
                  <Text style={styles.duplicateBadge}>Duplicate</Text>
                </View>
                <View style={styles.duplicateActions}>
                  <Pressable onPress={() => router.push(`/receipt/${receipt.id}`)}>
                    <Text style={styles.viewText}>View</Text>
                  </Pressable>
                  <Pressable onPress={() => void removeReceipt(receipt)}>
                    <Text style={styles.deleteText}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {needsAttentionReceipts.length > 0 && !effectiveQuery.trim() && !activeCategory && !activeMonth ? (
        <View style={styles.attentionSection}>
          <View style={styles.attentionHeader}>
            <View style={styles.attentionCopy}>
              <Text style={styles.attentionTitle}>Needs attention</Text>
              <Text style={styles.attentionDescription}>
                Add missing dates so these receipts count correctly in your dashboard.
              </Text>
            </View>
          </View>
          <View style={styles.attentionList}>
            {needsAttentionReceipts.map((receipt) => (
              <View key={receipt.id} style={styles.attentionCard}>
                <View style={styles.attentionCardTop}>
                  <View style={styles.attentionCardCopy}>
                    <Text style={styles.attentionRetailer}>
                      {receipt.retailerName ?? "Receipt processing..."}
                    </Text>
                    <Text style={styles.attentionMeta}>
                      Missing purchase date · {formatDuplicateAmount(receipt)}
                    </Text>
                  </View>
                  <Text style={styles.attentionBadge}>Date needed</Text>
                </View>
                <View style={styles.attentionActions}>
                  <Pressable onPress={() => router.push(`/receipt/${receipt.id}`)}>
                    <Text style={styles.viewText}>View</Text>
                  </Pressable>
                  <Pressable onPress={() => router.push(`/receipt/${receipt.id}/edit?focus=date`)}>
                    <Text style={styles.addDateText}>Add date</Text>
                  </Pressable>
                  <Pressable onPress={() => void removeReceipt(receipt)}>
                    <Text style={styles.deleteText}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <View style={styles.searchBox}>
        <TextInput
          value={effectiveQuery}
          onChangeText={setQuery}
          placeholder="Search receipts"
          autoCapitalize="none"
          style={styles.input}
        />
      </View>
      {hasDrilldownFilters ? (
        <View style={styles.filterBanner}>
          <View style={styles.filterCopy}>
            <Text style={styles.filterLabel}>Active drilldown</Text>
            <Text style={styles.filterText}>
              {[
                params.duplicate === "review" ? "Duplicate review" : null,
                activeCategory,
                activeMonthLabel,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </View>
          <Pressable
            onPress={() =>
              router.replace({
                pathname: "/(tabs)/search",
                params: effectiveQuery.trim() ? { query: effectiveQuery.trim() } : {},
              })
            }
          >
            <Text style={styles.clearText}>Clear</Text>
          </Pressable>
        </View>
      ) : null}
      <ReceiptList
        title="Search"
        description={description}
        receipts={regularFilteredReceipts}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={reload}
        onDelete={removeReceipt}
        emptyLabel="No receipts matched your search."
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  duplicateSection: {
    marginBottom: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e9d5ff",
    backgroundColor: "#faf5ff",
    padding: 18,
    gap: 14,
  },
  duplicateSectionActive: {
    borderColor: "#c084fc",
  },
  duplicateHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  duplicateCopy: {
    flex: 1,
    gap: 4,
  },
  duplicateTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  duplicateDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: "#5b5563",
  },
  deleteAllText: {
    color: "#b91c1c",
    fontWeight: "700",
  },
  deleteAllTextDisabled: {
    opacity: 0.55,
  },
  duplicateList: {
    gap: 10,
  },
  duplicateCard: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e9d5ff",
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  duplicateCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  duplicateCardCopy: {
    flex: 1,
    gap: 4,
  },
  duplicateRetailer: {
    fontSize: 17,
    fontWeight: "700",
    color: "#18181b",
  },
  duplicateMeta: {
    fontSize: 14,
    color: "#71717a",
  },
  duplicateBadge: {
    color: "#6b21a8",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  duplicateActions: {
    flexDirection: "row",
    gap: 16,
  },
  attentionSection: {
    marginBottom: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#fed7aa",
    backgroundColor: "#fff7ed",
    padding: 18,
    gap: 14,
  },
  attentionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  attentionCopy: {
    flex: 1,
    gap: 4,
  },
  attentionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  attentionDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: "#5c5146",
  },
  attentionList: {
    gap: 10,
  },
  attentionCard: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#fed7aa",
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  attentionCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  attentionCardCopy: {
    flex: 1,
    gap: 4,
  },
  attentionRetailer: {
    fontSize: 17,
    fontWeight: "700",
    color: "#18181b",
  },
  attentionMeta: {
    fontSize: 14,
    color: "#71717a",
  },
  attentionBadge: {
    color: "#c2410c",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  attentionActions: {
    flexDirection: "row",
    gap: 16,
  },
  viewText: {
    color: "#0f766e",
    fontWeight: "600",
  },
  addDateText: {
    color: "#0f766e",
    fontWeight: "700",
  },
  deleteText: {
    color: "#b91c1c",
    fontWeight: "600",
  },
  searchBox: {
    marginBottom: 16,
  },
  filterBanner: {
    marginBottom: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#bbf7d0",
    backgroundColor: "#f0fdf4",
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  filterCopy: {
    flex: 1,
    gap: 4,
  },
  filterLabel: {
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: "#166534",
    fontWeight: "700",
  },
  filterText: {
    fontSize: 15,
    color: "#14532d",
    fontWeight: "600",
  },
  clearText: {
    color: "#0f766e",
    fontWeight: "700",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
});
