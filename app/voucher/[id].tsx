import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useVouchers } from "@/src/hooks/use-vouchers";
import { Voucher } from "@/src/types/voucher";

function formatDate(value: string | null) {
  if (!value) {
    return "Not set";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
  }).format(date);
}

function formatOfferValue(voucher: Voucher) {
  if (voucher.offerType === "money_off" && voucher.valueAmount !== null) {
    return `GBP ${voucher.valueAmount.toFixed(2)}`;
  }

  if (voucher.offerType === "points" && voucher.pointsAmount !== null) {
    return `${voucher.pointsAmount} points`;
  }

  return voucher.offerType.replace("_", " ");
}

export default function VoucherDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    vouchers,
    loading,
    error,
    getVoucher,
    getVoucherPreviewUrl,
    setVoucherStatus,
    removeVoucher,
  } = useVouchers();
  const [voucher, setVoucher] = useState<Voucher | null>(
    vouchers.find((item) => item.id === id) ?? null,
  );
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!id) {
      return;
    }

    const existing = vouchers.find((item) => item.id === id);

    if (existing) {
      setVoucher(existing);
      return;
    }

    void getVoucher(id)
      .then(setVoucher)
      .catch((loadError) => {
        setDetailError(loadError instanceof Error ? loadError.message : "Unable to load voucher.");
      });
  }, [id, vouchers]);

  useEffect(() => {
    if (!voucher || voucher.originalFilePath === "pending") {
      return;
    }

    void getVoucherPreviewUrl(voucher)
      .then(setImageUrl)
      .catch(() => setImageUrl(null));
  }, [voucher?.id, voucher?.updatedAt]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0f766e" />
        </View>
      </SafeAreaView>
    );
  }

  if (!voucher) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <Text>{detailError ?? error ?? "Voucher not found."}</Text>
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
            <Text style={styles.store}>{voucher.storeName ?? "Store needed"}</Text>
            <Text style={styles.status}>{voucher.status.replace("_", " ")}</Text>
          </View>
          <Text style={styles.offer}>{voucher.offerTitle ?? "Voucher details needed"}</Text>
          <Text style={styles.value}>{formatOfferValue(voucher)}</Text>
          <Text style={styles.meta}>Expires {formatDate(voucher.expiresAt)}</Text>

          {imageUrl ? (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => {
                void Linking.openURL(imageUrl);
              }}
            >
              <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="contain" />
            </TouchableOpacity>
          ) : (
            <View style={styles.imagePlaceholder}>
              <Text style={styles.imagePlaceholderText}>Voucher image unavailable.</Text>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Scan details</Text>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Barcode</Text>
              <Text style={styles.fieldValue}>{voucher.barcodeValue ?? "Use image above"}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Source</Text>
              <Text style={styles.fieldValue}>{voucher.sourceType}</Text>
            </View>
            <View style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>Stored path</Text>
              <Text style={styles.pathValue}>{voucher.originalFilePath}</Text>
            </View>
          </View>

          {voucher.termsText ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Terms</Text>
              <Text style={styles.terms}>{voucher.termsText}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            {voucher.status === "redeemed" ? (
              <TouchableOpacity
                style={styles.secondaryButton}
                disabled={working}
                onPress={() => {
                  setWorking(true);
                  void setVoucherStatus(voucher.id, "active")
                    .then(setVoucher)
                    .finally(() => setWorking(false));
                }}
              >
                <Text style={styles.secondaryButtonText}>Reopen Voucher</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.primaryButton}
                disabled={working}
                onPress={() => {
                  setWorking(true);
                  void setVoucherStatus(voucher.id, "redeemed")
                    .then(setVoucher)
                    .finally(() => setWorking(false));
                }}
              >
                <Text style={styles.primaryButtonText}>Mark Used</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.deleteButton}
              disabled={working}
              onPress={() => {
                Alert.alert("Delete voucher?", "This removes the voucher image and details.", [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: () => {
                      setWorking(true);
                      void removeVoucher(voucher)
                        .then(() => router.back())
                        .finally(() => setWorking(false));
                    },
                  },
                ]);
              }}
            >
              <Text style={styles.deleteButtonText}>Delete Voucher</Text>
            </TouchableOpacity>
          </View>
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
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  store: {
    flex: 1,
    fontSize: 28,
    fontWeight: "700",
    color: "#18181b",
  },
  status: {
    color: "#0f766e",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  offer: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  value: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0f766e",
    textTransform: "capitalize",
  },
  meta: {
    fontSize: 15,
    color: "#3f3f46",
  },
  image: {
    width: "100%",
    height: 420,
    borderRadius: 14,
    backgroundColor: "#fafaf9",
  },
  imagePlaceholder: {
    minHeight: 220,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e7e5e4",
    backgroundColor: "#fafaf9",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  imagePlaceholderText: {
    color: "#52525b",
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
  terms: {
    fontSize: 16,
    lineHeight: 24,
    color: "#18181b",
  },
  actions: {
    gap: 10,
  },
  primaryButton: {
    borderRadius: 14,
    backgroundColor: "#18181b",
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#fafaf9",
  },
  secondaryButtonText: {
    color: "#18181b",
    fontSize: 16,
    fontWeight: "600",
  },
  deleteButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#fecaca",
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#fef2f2",
  },
  deleteButtonText: {
    color: "#b91c1c",
    fontSize: 16,
    fontWeight: "600",
  },
});
