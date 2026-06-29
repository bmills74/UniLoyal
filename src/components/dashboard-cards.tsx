import { Ionicons } from "@expo/vector-icons";
import { Link } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { formatDashboardDate, formatReceiptCurrency } from "@/src/lib/dashboard";
import { DashboardInsights } from "@/src/types/dashboard";

type DashboardHeaderProps = {
};

export function DashboardHeader({}: DashboardHeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.headerCopy}>
        <Text style={styles.eyebrow}>Receipt Vault</Text>
        <Text style={styles.title}>A calmer view of your spending.test</Text>
      </View>
      <View style={styles.headerActions}>
        <Link href="/(tabs)/add-receipt" asChild>
          <Pressable style={styles.addButton}>
            <Ionicons name="add" size={22} color="#ffffff" />
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

export function DashboardSearchCard() {
  return (
    <Link href="/(tabs)/search" asChild>
      <Pressable style={styles.searchCard}>
        <Ionicons name="search-outline" size={18} color="#71717a" />
        <Text style={styles.searchText}>Search receipts, stores, items</Text>
      </Pressable>
    </Link>
  );
}

type DashboardHeroCardProps = {
  insights: DashboardInsights;
  canGoNextMonth: boolean;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
};

export function DashboardHeroCard({
  insights,
  canGoNextMonth,
  onPreviousMonth,
  onNextMonth,
}: DashboardHeroCardProps) {
  return (
    <View style={styles.heroCard}>
      <View style={styles.heroHeader}>
        <View style={styles.heroSummary}>
          <Text style={styles.heroTitle}>{insights.heroTitle}</Text>
          <Text style={styles.heroAmount}>{insights.heroAmountLabel}</Text>
          {insights.heroReceiptCountLabel ? (
            <Text style={styles.heroReceiptCount}>{insights.heroReceiptCountLabel}</Text>
          ) : null}
        </View>
        <View style={styles.monthControl}>
          <Pressable
            accessibilityLabel="Previous month"
            style={styles.monthButton}
            onPress={onPreviousMonth}
          >
            <Ionicons name="chevron-back" size={18} color="#166534" />
          </Pressable>
          <View style={styles.heroPill}>
            <Text style={styles.heroPillText}>{insights.monthLabel}</Text>
          </View>
          <Pressable
            accessibilityLabel="Next month"
            disabled={!canGoNextMonth}
            style={[styles.monthButton, !canGoNextMonth ? styles.monthButtonDisabled : null]}
            onPress={onNextMonth}
          >
            <Ionicons name="chevron-forward" size={18} color="#166534" />
          </Pressable>
        </View>
      </View>
      <Text style={styles.heroSubtitle}>{insights.heroSubtitle}</Text>
      {insights.categorySpends.length > 0 ? (
        <View style={styles.categoryList}>
          {insights.categorySpends.map((item) => (
            <Link
              key={item.category}
              href={{
                pathname: "/(tabs)/search",
                params: {
                  category: item.category,
                  month: insights.monthKey,
                },
              }}
              asChild
            >
              <Pressable style={styles.categoryRow}>
                <View style={styles.categoryCopy}>
                  <Text style={styles.categoryLabel}>{item.category}</Text>
                  <Text style={styles.categoryAmount}>
                    {formatReceiptCurrency(item.amount, insights.dominantCurrency)}
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${Math.max(item.share * 100, 12)}%`, backgroundColor: item.color },
                    ]}
                  />
                </View>
              </Pressable>
            </Link>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyCopy}>No categorized spend yet. Add a few more receipts.</Text>
      )}
      {insights.mixedCurrencyNote ? (
        <Text style={styles.helperText}>{insights.mixedCurrencyNote}</Text>
      ) : null}
    </View>
  );
}

export function DashboardHighlightsCard({ insights }: { insights: DashboardInsights }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Month Highlights</Text>
      {insights.highlights.length > 0 ? (
        <View style={styles.highlightsList}>
          {insights.highlights.map((highlight) => (
            highlight.receiptId ? (
              <Link key={highlight.id} href={`/receipt/${highlight.receiptId}`} asChild>
                <Pressable style={styles.highlightRow}>
                  <View style={styles.highlightDot} />
                  <Text style={[styles.highlightText, styles.highlightTextLink]}>
                    {highlight.text}
                  </Text>
                </Pressable>
              </Link>
            ) : (
              <View key={highlight.id} style={styles.highlightRow}>
                <View style={styles.highlightDot} />
                <Text style={styles.highlightText}>{highlight.text}</Text>
              </View>
            )
          ))}
        </View>
      ) : (
        <Text style={styles.emptyCopy}>
          Add a few more receipts for this month and highlights will start to appear.
        </Text>
      )}
    </View>
  );
}

export function DashboardSpendingPatternsCard({ insights }: { insights: DashboardInsights }) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <Text style={styles.cardTitle}>Spending Patterns</Text>
        <Text style={styles.rangeText}>12 months</Text>
      </View>
      {insights.patternHighlights.length > 0 ? (
        <View style={styles.highlightsList}>
          {insights.patternHighlights.map((highlight) => (
            highlight.receiptId ? (
              <Link key={highlight.id} href={`/receipt/${highlight.receiptId}`} asChild>
                <Pressable style={styles.highlightRow}>
                  <View style={[styles.highlightDot, styles.patternDot]} />
                  <Text style={[styles.highlightText, styles.highlightTextLink]}>
                    {highlight.text}
                  </Text>
                </Pressable>
              </Link>
            ) : (
              <View key={highlight.id} style={styles.highlightRow}>
                <View style={[styles.highlightDot, styles.patternDot]} />
                <Text style={styles.highlightText}>{highlight.text}</Text>
              </View>
            )
          ))}
        </View>
      ) : (
        <Text style={styles.emptyCopy}>
          Patterns need a few repeat purchases or receipts across months before they can appear.
        </Text>
      )}
    </View>
  );
}

export function DashboardRecentReceiptsCard({ insights }: { insights: DashboardInsights }) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHeader}>
        <Text style={styles.cardTitle}>Recent Receipts</Text>
        <Link href="/(tabs)/search" style={styles.linkText}>
          View all
        </Link>
      </View>
      {insights.recentReceipts.length > 0 ? (
        <View style={styles.compactList}>
          {insights.recentReceipts.map(({ receipt, itemPreview }) => (
            <Link key={receipt.id} href={`/receipt/${receipt.id}`} asChild>
              <Pressable style={styles.compactRow}>
                <View style={styles.compactCopy}>
                  <Text style={styles.compactTitle}>{receipt.retailerName ?? "Receipt"}</Text>
                  <Text style={styles.compactMeta}>
                    {itemPreview ?? formatDashboardDate(receipt.purchaseAt)}
                  </Text>
                </View>
                <Text style={styles.compactAmount}>
                  {receipt.totalAmount !== null
                    ? formatReceiptCurrency(receipt.totalAmount, receipt.currency)
                    : "Pending"}
                </Text>
              </Pressable>
            </Link>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyCopy}>Processed receipts will appear here once OCR finishes.</Text>
      )}
    </View>
  );
}

export function DashboardDuplicateReviewCard({ insights }: { insights: DashboardInsights }) {
  if (insights.duplicateCount === 0) {
    return null;
  }

  return (
    <View style={styles.duplicateReviewCard}>
      <Text style={styles.cardTitle}>Duplicate Review</Text>
      <Text style={styles.reminderBody}>
        {insights.duplicateCount === 1
          ? "1 duplicate receipt needs review."
          : `${insights.duplicateCount} duplicate receipts need review.`}
      </Text>
      <Link
        href={{
          pathname: "/(tabs)/search",
          params: { duplicate: "review" },
        }}
        asChild
      >
        <Pressable style={styles.reminderButton}>
          <Text style={styles.reminderButtonText}>Review duplicates</Text>
        </Pressable>
      </Link>
    </View>
  );
}

export function DashboardReminderCard({ insights }: { insights: DashboardInsights }) {
  return (
    <View style={styles.reminderCard}>
      <Text style={styles.cardTitle}>Smart Reminder</Text>
      {insights.reminder ? (
        <>
          <Text style={styles.reminderTitle}>{insights.reminder.title}</Text>
          <Text style={styles.reminderBody} numberOfLines={3}>
            {insights.reminder.body}
          </Text>
          <Link href={`/receipt/${insights.reminder.receiptId}`} asChild>
            <Pressable style={styles.reminderButton}>
              <Text style={styles.reminderButtonText}>{insights.reminder.actionLabel}</Text>
            </Pressable>
          </Link>
        </>
      ) : (
        <Text style={styles.emptyCopy}>
          No urgent nudges right now. Your receipt queue looks healthy.
        </Text>
      )}
    </View>
  );
}

export function DashboardState({
  loading,
  error,
}: {
  loading: boolean;
  error: string | null;
}) {
  if (loading) {
    return (
      <View style={styles.stateCard}>
        <ActivityIndicator size="large" color="#0f766e" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.stateCard}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
  },
  headerCopy: {
    flex: 1,
    gap: 6,
  },
  eyebrow: {
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 1.2,
    color: "#0f766e",
    fontWeight: "700",
  },
  title: {
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "800",
    color: "#18181b",
  },
  headerActions: {
    alignItems: "flex-end",
    gap: 10,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f766e",
  },
  searchCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#e7e5e4",
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  searchText: {
    fontSize: 16,
    color: "#71717a",
  },
  heroCard: {
    backgroundColor: "#f0fdf4",
    borderRadius: 28,
    padding: 22,
    gap: 16,
    borderWidth: 1,
    borderColor: "#bbf7d0",
  },
  heroHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  heroTitle: {
    fontSize: 16,
    color: "#166534",
    fontWeight: "700",
  },
  heroSummary: {
    flex: 1,
  },
  heroAmount: {
    marginTop: 6,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "800",
    color: "#14532d",
  },
  heroReceiptCount: {
    marginTop: 6,
    fontSize: 13,
    color: "#166534",
    fontWeight: "600",
  },
  monthControl: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  monthButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#dcfce7",
  },
  monthButtonDisabled: {
    opacity: 0.38,
  },
  heroPill: {
    backgroundColor: "#dcfce7",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignSelf: "flex-start",
  },
  heroPillText: {
    color: "#166534",
    fontWeight: "700",
  },
  heroSubtitle: {
    color: "#3f3f46",
    fontSize: 15,
    lineHeight: 22,
  },
  categoryList: {
    gap: 12,
  },
  categoryRow: {
    gap: 8,
  },
  categoryCopy: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  categoryLabel: {
    fontSize: 15,
    color: "#18181b",
    fontWeight: "600",
  },
  categoryAmount: {
    fontSize: 15,
    color: "#18181b",
  },
  barTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: "#dcfce7",
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 999,
  },
  helperText: {
    fontSize: 13,
    color: "#52525b",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: "#e7e5e4",
    gap: 14,
  },
  reminderCard: {
    backgroundColor: "#fff7ed",
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: "#fed7aa",
    gap: 14,
  },
  duplicateReviewCard: {
    backgroundColor: "#faf5ff",
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: "#e9d5ff",
    gap: 14,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  linkText: {
    color: "#0f766e",
    fontWeight: "600",
  },
  rangeText: {
    color: "#71717a",
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  detailCopy: {
    flex: 1,
    gap: 4,
  },
  detailHeadline: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181b",
  },
  detailMeta: {
    color: "#52525b",
    fontSize: 14,
  },
  detailAmount: {
    fontSize: 22,
    fontWeight: "800",
    color: "#18181b",
  },
  compactList: {
    gap: 12,
  },
  highlightsList: {
    gap: 14,
  },
  highlightRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  highlightDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    marginTop: 7,
    backgroundColor: "#0f766e",
  },
  patternDot: {
    backgroundColor: "#5b8def",
  },
  highlightText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    color: "#3f3f46",
  },
  highlightTextLink: {
    color: "#0f766e",
  },
  compactRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
  },
  compactCopy: {
    flex: 1,
    gap: 2,
  },
  compactTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#18181b",
  },
  compactMeta: {
    fontSize: 13,
    color: "#71717a",
  },
  compactAmount: {
    fontSize: 15,
    fontWeight: "700",
    color: "#18181b",
  },
  reminderTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#9a3412",
  },
  reminderBody: {
    fontSize: 15,
    lineHeight: 22,
    color: "#9a3412",
  },
  reminderButton: {
    alignSelf: "flex-start",
    borderRadius: 999,
    backgroundColor: "#18181b",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  reminderButtonText: {
    color: "#ffffff",
    fontWeight: "700",
  },
  emptyCopy: {
    color: "#52525b",
    fontSize: 15,
    lineHeight: 22,
  },
  stateCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: "#e7e5e4",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 140,
  },
  errorText: {
    color: "#b91c1c",
    fontSize: 15,
    textAlign: "center",
  },
});
