import { Link } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { Voucher } from "@/src/types/voucher";

type VoucherListProps = {
  vouchers: Voucher[];
  loading: boolean;
  error: string | null;
  onDelete: (voucher: Voucher) => Promise<void>;
  onMarkRedeemed: (voucher: Voucher) => Promise<void>;
};

function isExpired(voucher: Voucher) {
  if (!voucher.expiresAt) {
    return false;
  }

  return new Date(voucher.expiresAt).getTime() < Date.now();
}

function formatDate(value: string | null) {
  if (!value) {
    return "Expiry needed";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
  }).format(date);
}

function getOfferValue(voucher: Voucher) {
  if (voucher.offerType === "money_off" && voucher.valueAmount !== null) {
    return `GBP ${voucher.valueAmount.toFixed(2)}`;
  }

  if (voucher.offerType === "points" && voucher.pointsAmount !== null) {
    return `${voucher.pointsAmount} points`;
  }

  return voucher.offerType.replace("_", " ");
}

function getStatusLabel(voucher: Voucher) {
  if (voucher.status === "redeemed") {
    return "Redeemed";
  }

  if (isExpired(voucher)) {
    return "Expired";
  }

  if (voucher.status === "needs_review") {
    return "Review";
  }

  return "Active";
}

export function VoucherList({
  vouchers,
  loading,
  error,
  onDelete,
  onMarkRedeemed,
}: VoucherListProps) {
  if (loading) {
    return <ActivityIndicator size="large" color="#0f766e" />;
  }

  return (
    <View style={styles.container}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {vouchers.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No vouchers matched this view.</Text>
        </View>
      ) : null}
      {vouchers.map((voucher) => (
        <View key={voucher.id} style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.cardCopy}>
              <Text style={styles.offer}>{voucher.offerTitle ?? "Voucher details needed"}</Text>
              <Text style={styles.meta}>
                {voucher.storeName ?? "Store needed"} · Expires {formatDate(voucher.expiresAt)}
              </Text>
            </View>
            <Text
              style={[
                styles.status,
                getStatusLabel(voucher) === "Active" ? styles.activeStatus : null,
                getStatusLabel(voucher) === "Expired" ? styles.expiredStatus : null,
              ]}
            >
              {getStatusLabel(voucher)}
            </Text>
          </View>
          <Text style={styles.supporting}>{getOfferValue(voucher)}</Text>
          <View style={styles.actions}>
            <Link href={`/voucher/${voucher.id}` as never}>Show</Link>
            {voucher.status !== "redeemed" ? (
              <TouchableOpacity onPress={() => void onMarkRedeemed(voucher)}>
                <Text style={styles.redeem}>Mark used</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={() => void onDelete(voucher)}>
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
  offer: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  meta: {
    fontSize: 14,
    color: "#52525b",
  },
  status: {
    color: "#a16207",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  activeStatus: {
    color: "#0f766e",
  },
  expiredStatus: {
    color: "#71717a",
  },
  supporting: {
    fontSize: 15,
    color: "#3f3f46",
    lineHeight: 22,
    textTransform: "capitalize",
  },
  actions: {
    flexDirection: "row",
    gap: 16,
  },
  redeem: {
    color: "#0f766e",
    fontWeight: "600",
  },
  delete: {
    color: "#b91c1c",
    fontWeight: "600",
  },
});
