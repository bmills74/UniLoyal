import { Link, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ScreenContainer } from "@/src/components/screen-container";
import { useReceipts } from "@/src/hooks/use-receipts";
import { formatDashboardDate, formatReceiptCurrency, getDominantCurrency } from "@/src/lib/dashboard";
import { Receipt, ReceiptItem } from "@/src/types/receipt";

type PriceBasis = "line" | "unit" | "per-unit";

type ItemOption = {
  name: string;
  label: string;
  count: number;
};

type PricePoint = {
  item: ReceiptItem;
  receipt: Receipt;
  price: number;
  currency: string | null;
  date: Date;
  retailer: string;
};

type RetailerAverage = {
  retailer: string;
  color: string;
  average: number;
  count: number;
};

const chartHeight = 170;
const retailerColors = [
  "#0f766e",
  "#2563eb",
  "#d97706",
  "#7c3aed",
  "#be123c",
  "#0891b2",
];
const knownRetailerColors: Array<{
  pattern: RegExp;
  color: string;
  label: string;
}> = [
  { pattern: /tesco/i, color: "#00539f", label: "Tesco" },
  { pattern: /sainsbury/i, color: "#f06c00", label: "Sainsbury's" },
  { pattern: /morrisons/i, color: "#007a3d", label: "Morrisons" },
  { pattern: /asda/i, color: "#78be20", label: "Asda" },
  { pattern: /aldi/i, color: "#004b93", label: "Aldi" },
  { pattern: /lidl/i, color: "#0050aa", label: "Lidl" },
];

function titleCase(value: string) {
  return value
    .toLowerCase()
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getItemLabel(item: ReceiptItem) {
  const baseLabel = titleCase(item.normalizedName || item.description);
  return item.sizeLabel ? `${baseLabel} ${item.sizeLabel.toUpperCase()}` : baseLabel;
}

function getComparableItemKey(item: ReceiptItem) {
  const name = item.normalizedName.trim();
  const size = item.sizeLabel?.trim().toLowerCase() ?? "";

  return size ? `${name}__${size}` : name;
}

function getPriceForBasis(item: ReceiptItem, basis: PriceBasis) {
  if (basis === "per-unit") {
    return item.pricePerUnit;
  }

  if (basis === "unit") {
    return item.unitPrice;
  }

  return item.lineTotal ?? item.unitPrice ?? item.pricePerUnit;
}

function getPriceBasisLabel(basis: PriceBasis) {
  switch (basis) {
    case "per-unit":
      return "Price per unit";
    case "unit":
      return "Unit price";
    default:
      return "Line total";
  }
}

function buildItemOptions(items: ReceiptItem[]) {
  const grouped = new Map<string, ItemOption>();

  for (const item of items) {
    const name = getComparableItemKey(item);

    if (!item.normalizedName.trim()) {
      continue;
    }

    const existing = grouped.get(name);
    grouped.set(name, {
      name,
      label: existing?.label ?? getItemLabel(item),
      count: (existing?.count ?? 0) + 1,
    });
  }

  return [...grouped.values()].sort((left, right) => {
    if (right.count !== left.count) {
      return right.count - left.count;
    }

    return left.label.localeCompare(right.label);
  });
}

function normalizeRetailerLabel(retailer: string) {
  const known = knownRetailerColors.find((item) => item.pattern.test(retailer));

  if (known) {
    return known.label;
  }

  return titleCase(retailer);
}

function getRetailerColor(retailer: string) {
  const known = knownRetailerColors.find((item) => item.pattern.test(retailer));

  if (known) {
    return known.color;
  }

  let hash = 0;

  for (let index = 0; index < retailer.length; index += 1) {
    hash = (hash + retailer.charCodeAt(index) * (index + 1)) % retailerColors.length;
  }

  return retailerColors[hash];
}

function buildRetailerLegend(points: PricePoint[]) {
  return [...new Set(points.map((point) => normalizeRetailerLabel(point.retailer)))]
    .sort((left, right) => left.localeCompare(right))
    .map((retailer) => ({
      retailer,
      color: getRetailerColor(retailer),
    }));
}

function buildRetailerAverages(points: PricePoint[], now = new Date()): RetailerAverage[] {
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
  const grouped = new Map<string, { color: string; total: number; count: number }>();

  for (const point of points) {
    if (point.date.getTime() < sixMonthsAgo.getTime()) {
      continue;
    }

    const retailer = normalizeRetailerLabel(point.retailer);
    const existing = grouped.get(retailer) ?? {
      color: getRetailerColor(retailer),
      total: 0,
      count: 0,
    };

    grouped.set(retailer, {
      ...existing,
      total: existing.total + point.price,
      count: existing.count + 1,
    });
  }

  return [...grouped.entries()]
    .map(([retailer, value]) => ({
      retailer,
      color: value.color,
      average: value.total / value.count,
      count: value.count,
    }))
    .sort((left, right) => left.average - right.average);
}

function formatAxisDate(value: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "2-digit",
  }).format(value);
}

function PriceTrendChart({ points }: { points: PricePoint[] }) {
  if (points.length === 0) {
    return (
      <View style={styles.emptyChart}>
        <Text style={styles.emptyCopy}>No prices available for this view.</Text>
      </View>
    );
  }

  if (points.length === 1) {
    return (
      <View style={styles.singlePointChart}>
        <View style={styles.singlePoint} />
        <Text style={styles.axisLabel}>One purchase so far</Text>
      </View>
    );
  }

  const prices = points.map((point) => point.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = Math.max(maxPrice - minPrice, 0.01);
  const axisDates = [
    points[0],
    points.length > 2 ? points[Math.floor(points.length / 2)] : null,
    points[points.length - 1],
  ].filter((point): point is PricePoint => point !== null);

  return (
    <View style={styles.chartWrap}>
      <View style={styles.chart}>
        <View style={styles.chartGrid}>
          <View style={styles.gridLine} />
          <View style={styles.gridLine} />
          <View style={styles.gridLine} />
        </View>
        {points.map((point, index) => {
          const leftPercent = points.length === 1 ? 50 : (index / (points.length - 1)) * 100;
          const bottom = ((point.price - minPrice) / range) * (chartHeight - 28) + 8;

          return (
            <View
              key={`${point.item.id}-${point.receipt.id}`}
              style={[
                styles.chartPointColumn,
                {
                  left: `${leftPercent}%`,
                  bottom,
                },
              ]}
            >
              <View
                style={[
                  styles.chartStem,
                  { backgroundColor: getRetailerColor(normalizeRetailerLabel(point.retailer)) },
                ]}
              />
              <View
                style={[
                  styles.chartPoint,
                  { backgroundColor: getRetailerColor(normalizeRetailerLabel(point.retailer)) },
                ]}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.chartAxis}>
        <Text style={styles.axisLabel}>{formatReceiptCurrency(minPrice, points[0]?.currency ?? null)}</Text>
        <Text style={styles.axisLabel}>{formatReceiptCurrency(maxPrice, points[0]?.currency ?? null)}</Text>
      </View>
      <View style={styles.dateAxis}>
        {axisDates.map((point) => (
          <Text key={`${point.receipt.id}-${point.date.toISOString()}`} style={styles.axisLabel}>
            {formatAxisDate(point.date)}
          </Text>
        ))}
      </View>
    </View>
  );
}

export default function InsightsScreen() {
  const [query, setQuery] = useState("");
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [priceBasis, setPriceBasis] = useState<PriceBasis>("line");
  const { receipts, items, loading, refreshing, error, reload } = useReceipts({
    enablePolling: false,
    includeItems: true,
  });

  useFocusEffect(
    useCallback(() => {
      void reload({ silent: true });
    }, [reload]),
  );

  const receiptById = useMemo(
    () => new Map(receipts.map((receipt) => [receipt.id, receipt] as const)),
    [receipts],
  );
  const itemOptions = useMemo(() => buildItemOptions(items), [items]);
  const filteredItemOptions = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    if (!normalized) {
      return itemOptions.slice(0, 8);
    }

    return itemOptions
      .filter((option) => option.label.toLowerCase().includes(normalized))
      .slice(0, 8);
  }, [itemOptions, query]);
  const effectiveSelectedName = selectedName ?? itemOptions[0]?.name ?? null;
  const selectedOption = itemOptions.find((option) => option.name === effectiveSelectedName) ?? null;
  const pricePoints = useMemo(() => {
    if (!effectiveSelectedName) {
      return [];
    }

    return items
      .filter((item) => getComparableItemKey(item) === effectiveSelectedName)
      .map((item) => {
        const receipt = receiptById.get(item.receiptId);
        const price = getPriceForBasis(item, priceBasis);

        if (!receipt || !receipt.purchaseAt || price === null || price <= 0) {
          return null;
        }

        const date = new Date(receipt.purchaseAt);

        if (Number.isNaN(date.getTime())) {
          return null;
        }

        return {
          item,
          receipt,
          price,
          currency: item.currency ?? receipt.currency,
          date,
          retailer: receipt.retailerName ?? "Receipt",
        };
      })
      .filter((point): point is PricePoint => point !== null)
      .sort((left, right) => left.date.getTime() - right.date.getTime());
  }, [effectiveSelectedName, items, priceBasis, receiptById]);
  const dominantCurrency = getDominantCurrency(pricePoints.map((point) => point.receipt));
  const comparablePoints = dominantCurrency
    ? pricePoints.filter((point) => point.currency === dominantCurrency)
    : pricePoints;
  const prices = comparablePoints.map((point) => point.price);
  const averagePrice =
    prices.length > 0 ? prices.reduce((sum, price) => sum + price, 0) / prices.length : null;
  const lowestPoint = [...comparablePoints].sort((left, right) => left.price - right.price)[0] ?? null;
  const highestPoint = [...comparablePoints].sort((left, right) => right.price - left.price)[0] ?? null;
  const latestPoint = comparablePoints[comparablePoints.length - 1] ?? null;
  const hasMixedCurrencies =
    Boolean(dominantCurrency) && pricePoints.some((point) => point.currency !== dominantCurrency);
  const retailerLegend = buildRetailerLegend(comparablePoints);
  const retailerAverages = buildRetailerAverages(comparablePoints);
  const comparableRetailerAverages = retailerAverages.filter((item) => item.count >= 2);
  const cheapestRetailer = comparableRetailerAverages[0] ?? null;
  const mostExpensiveRetailer =
    comparableRetailerAverages[comparableRetailerAverages.length - 1] ?? null;
  const retailerComparisonPercent =
    cheapestRetailer && mostExpensiveRetailer && cheapestRetailer.retailer !== mostExpensiveRetailer.retailer
      ? ((mostExpensiveRetailer.average - cheapestRetailer.average) /
          mostExpensiveRetailer.average) *
        100
      : null;

  return (
    <ScreenContainer
      scrollable
      refreshing={refreshing}
      onRefresh={() => {
        void reload({ silent: true });
      }}
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>Insights</Text>
        <Text style={styles.title}>Track item prices over time</Text>
        <Text style={styles.description}>
          Pick an item to see what you paid, where you bought it, and how the price is moving.
        </Text>
      </View>

      {loading ? (
        <View style={styles.stateCard}>
          <ActivityIndicator size="large" color="#0f766e" />
        </View>
      ) : error ? (
        <View style={styles.stateCard}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Item Price Tracker</Text>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search item names"
              autoCapitalize="none"
              style={styles.input}
            />
            <ScrollView
              style={styles.itemListScroller}
              contentContainerStyle={styles.itemList}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              {filteredItemOptions.length > 0 ? (
                filteredItemOptions.map((option) => (
                  <Pressable
                    key={option.name}
                    style={[
                      styles.itemOption,
                      option.name === effectiveSelectedName ? styles.itemOptionActive : null,
                    ]}
                    onPress={() => setSelectedName(option.name)}
                  >
                    <Text
                      style={[
                        styles.itemOptionText,
                        option.name === effectiveSelectedName ? styles.itemOptionTextActive : null,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text style={styles.itemOptionCount}>{option.count}</Text>
                  </Pressable>
                ))
              ) : (
                <Text style={styles.emptyCopy}>No matching items yet.</Text>
              )}
            </ScrollView>
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionCopy}>
                <Text style={styles.cardTitle}>
                  {selectedOption?.label ?? "No item selected"}
                </Text>
                <Text style={styles.cardMeta}>{getPriceBasisLabel(priceBasis)}</Text>
              </View>
            </View>
            <View style={styles.segmentedControl}>
              {(["line", "unit", "per-unit"] as PriceBasis[]).map((basis) => (
                <Pressable
                  key={basis}
                  style={[
                    styles.segment,
                    priceBasis === basis ? styles.segmentActive : null,
                  ]}
                  onPress={() => setPriceBasis(basis)}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      priceBasis === basis ? styles.segmentTextActive : null,
                    ]}
                  >
                    {basis === "per-unit" ? "Per unit" : basis === "unit" ? "Unit" : "Line"}
                  </Text>
                </Pressable>
              ))}
            </View>
            <PriceTrendChart points={comparablePoints} />
            {retailerLegend.length > 0 ? (
              <View style={styles.legend}>
                {retailerLegend.map((item) => (
                  <View key={item.retailer} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                    <Text style={styles.legendText} numberOfLines={1}>
                      {item.retailer}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {hasMixedCurrencies ? (
              <Text style={styles.helperText}>
                Showing {dominantCurrency} purchases only for comparison.
              </Text>
            ) : null}
            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Latest</Text>
                <Text style={styles.statValue}>
                  {latestPoint
                    ? formatReceiptCurrency(latestPoint.price, latestPoint.currency)
                    : "None"}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Average</Text>
                <Text style={styles.statValue}>
                  {averagePrice !== null
                    ? formatReceiptCurrency(averagePrice, dominantCurrency)
                    : "None"}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Lowest</Text>
                <Text style={styles.statValue}>
                  {lowestPoint
                    ? formatReceiptCurrency(lowestPoint.price, lowestPoint.currency)
                    : "None"}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Highest</Text>
                <Text style={styles.statValue}>
                  {highestPoint
                    ? formatReceiptCurrency(highestPoint.price, highestPoint.currency)
                    : "None"}
                </Text>
              </View>
            </View>
            <View style={styles.comparisonCard}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionCopy}>
                  <Text style={styles.comparisonTitle}>Retailer comparison</Text>
                  <Text style={styles.cardMeta}>Last 6 months</Text>
                </View>
              </View>
              {retailerAverages.length > 0 ? (
                <View style={styles.retailerAverageList}>
                  {retailerAverages.map((item) => (
                    <View key={item.retailer} style={styles.retailerAverageRow}>
                      <View style={styles.retailerAverageCopy}>
                        <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                        <Text style={styles.retailerAverageName}>{item.retailer}</Text>
                      </View>
                      <Text style={styles.retailerAverageAmount}>
                        {formatReceiptCurrency(item.average, dominantCurrency)} · {item.count}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.emptyCopy}>
                  No purchases in the last 6 months for this item.
                </Text>
              )}
              {retailerComparisonPercent !== null && cheapestRetailer && mostExpensiveRetailer ? (
                <Text style={styles.comparisonInsight}>
                  Over the last 6 months, {cheapestRetailer.retailer} averaged{" "}
                  {Math.round(retailerComparisonPercent)}% lower than{" "}
                  {mostExpensiveRetailer.retailer}.
                </Text>
              ) : retailerAverages.length >= 2 ? (
                <Text style={styles.helperText}>
                  Add more recent purchases per retailer before comparing averages.
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Purchases</Text>
            {comparablePoints.length > 0 ? (
              <View style={styles.purchaseList}>
                {[...comparablePoints].reverse().map((point) => (
                  <Link key={`${point.item.id}-${point.receipt.id}`} href={`/receipt/${point.receipt.id}`} asChild>
                    <Pressable style={styles.purchaseRow}>
                      <View style={styles.purchaseCopy}>
                        <Text style={styles.purchaseTitle}>{point.retailer}</Text>
                        <Text style={styles.purchaseMeta}>
                          {formatDashboardDate(point.receipt.purchaseAt)}
                          {point.item.sizeLabel ? ` · ${point.item.sizeLabel}` : ""}
                        </Text>
                      </View>
                      <Text style={styles.purchaseAmount}>
                        {formatReceiptCurrency(point.price, point.currency)}
                      </Text>
                    </Pressable>
                  </Link>
                ))}
              </View>
            ) : (
              <Text style={styles.emptyCopy}>
                Choose another item or price basis to see matching purchases.
              </Text>
            )}
          </View>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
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
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "800",
    color: "#18181b",
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    color: "#52525b",
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#e7e5e4",
    padding: 18,
    gap: 14,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  cardMeta: {
    color: "#71717a",
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 16,
  },
  itemList: {
    gap: 8,
  },
  itemListScroller: {
    maxHeight: 136,
  },
  itemOption: {
    borderWidth: 1,
    borderColor: "#e7e5e4",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fafaf9",
  },
  itemOptionActive: {
    borderColor: "#0f766e",
    backgroundColor: "#ccfbf1",
  },
  itemOptionText: {
    flex: 1,
    color: "#18181b",
    fontSize: 15,
    fontWeight: "600",
  },
  itemOptionTextActive: {
    color: "#0f766e",
  },
  itemOptionCount: {
    color: "#71717a",
    fontSize: 13,
    fontWeight: "700",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  sectionCopy: {
    flex: 1,
    gap: 3,
  },
  segmentedControl: {
    flexDirection: "row",
    borderRadius: 14,
    padding: 4,
    backgroundColor: "#f5f5f4",
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentActive: {
    backgroundColor: "#18181b",
  },
  segmentText: {
    color: "#52525b",
    fontSize: 13,
    fontWeight: "700",
  },
  segmentTextActive: {
    color: "#ffffff",
  },
  chartWrap: {
    gap: 8,
  },
  chart: {
    height: chartHeight,
    borderRadius: 16,
    backgroundColor: "#f0fdf4",
    overflow: "hidden",
    position: "relative",
  },
  chartGrid: {
    position: "absolute",
    left: 18,
    right: 18,
    height: chartHeight,
    justifyContent: "space-evenly",
  },
  gridLine: {
    height: 1,
    backgroundColor: "#bbf7d0",
  },
  chartPointColumn: {
    position: "absolute",
    width: 18,
    marginLeft: -9,
    alignItems: "center",
  },
  chartStem: {
    position: "absolute",
    bottom: -180,
    width: 2,
    height: 180,
    backgroundColor: "#99f6e4",
  },
  chartPoint: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#0f766e",
    borderWidth: 2,
    borderColor: "#ffffff",
  },
  chartAxis: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  dateAxis: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  axisLabel: {
    color: "#71717a",
    fontSize: 12,
    fontWeight: "600",
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  legendItem: {
    maxWidth: "48%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "#e7e5e4",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#fafaf9",
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendText: {
    flexShrink: 1,
    color: "#3f3f46",
    fontSize: 12,
    fontWeight: "700",
  },
  emptyChart: {
    minHeight: chartHeight,
    borderRadius: 16,
    backgroundColor: "#f5f5f4",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  singlePointChart: {
    minHeight: chartHeight,
    borderRadius: 16,
    backgroundColor: "#f0fdf4",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  singlePoint: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#0f766e",
  },
  helperText: {
    color: "#52525b",
    fontSize: 13,
  },
  comparisonCard: {
    borderWidth: 1,
    borderColor: "#e7e5e4",
    borderRadius: 16,
    backgroundColor: "#fafaf9",
    padding: 14,
    gap: 12,
  },
  comparisonTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#18181b",
  },
  retailerAverageList: {
    gap: 8,
  },
  retailerAverageRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  retailerAverageCopy: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  retailerAverageName: {
    flex: 1,
    color: "#18181b",
    fontSize: 14,
    fontWeight: "700",
  },
  retailerAverageAmount: {
    color: "#18181b",
    fontSize: 14,
    fontWeight: "800",
  },
  comparisonInsight: {
    color: "#14532d",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statBox: {
    width: "48%",
    borderRadius: 14,
    backgroundColor: "#fafaf9",
    borderWidth: 1,
    borderColor: "#e7e5e4",
    padding: 12,
    gap: 4,
  },
  statLabel: {
    color: "#71717a",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  statValue: {
    color: "#18181b",
    fontSize: 17,
    fontWeight: "800",
  },
  purchaseList: {
    gap: 12,
  },
  purchaseRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
  },
  purchaseCopy: {
    flex: 1,
    gap: 3,
  },
  purchaseTitle: {
    color: "#18181b",
    fontSize: 16,
    fontWeight: "700",
  },
  purchaseMeta: {
    color: "#71717a",
    fontSize: 13,
  },
  purchaseAmount: {
    color: "#18181b",
    fontSize: 15,
    fontWeight: "800",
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
