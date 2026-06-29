import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ScreenContainer } from "@/src/components/screen-container";
import { VoucherList } from "@/src/components/voucher-list";
import { VoucherUploadForm } from "@/src/components/voucher-upload-form";
import { useVouchers } from "@/src/hooks/use-vouchers";
import { Voucher } from "@/src/types/voucher";

function isActiveForCheckout(voucher: Voucher) {
  if (voucher.status !== "active") {
    return false;
  }

  if (!voucher.expiresAt) {
    return false;
  }

  return new Date(voucher.expiresAt).getTime() >= Date.now();
}

export default function VouchersScreen() {
  const [mode, setMode] = useState<"wallet" | "add">("wallet");
  const [storeFilter, setStoreFilter] = useState("Morrisons");
  const {
    vouchers,
    loading,
    refreshing,
    error,
    reload,
    createVoucher,
    setVoucherStatus,
    removeVoucher,
  } = useVouchers();

  const stores = useMemo(() => {
    const names = vouchers
      .map((voucher) => voucher.storeName)
      .filter((storeName): storeName is string => Boolean(storeName));
    return [...new Set(names)].sort((left, right) => left.localeCompare(right));
  }, [vouchers]);

  const checkoutVouchers = useMemo(
    () =>
      vouchers.filter(
        (voucher) =>
          isActiveForCheckout(voucher) &&
          voucher.storeName?.toLowerCase() === storeFilter.trim().toLowerCase(),
      ),
    [storeFilter, vouchers],
  );

  const reviewVouchers = useMemo(
    () => vouchers.filter((voucher) => voucher.status === "needs_review"),
    [vouchers],
  );

  return (
    <ScreenContainer
      scrollable
      refreshing={refreshing}
      onRefresh={() => {
        void reload({ silent: true });
      }}
    >
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Vouchers</Text>
          <Text style={styles.description}>
            Pick a store at checkout and show valid paper vouchers fast.
          </Text>
        </View>
        <Pressable
          accessibilityLabel={mode === "wallet" ? "Add voucher" : "View vouchers"}
          style={styles.iconButton}
          onPress={() => setMode(mode === "wallet" ? "add" : "wallet")}
        >
          <Ionicons
            name={mode === "wallet" ? "add" : "wallet-outline"}
            size={22}
            color="#ffffff"
          />
        </Pressable>
      </View>

      {mode === "add" ? (
        <VoucherUploadForm
          onSubmit={async (values) => {
            await createVoucher(values);
            setMode("wallet");
            void reload({ silent: true });
          }}
        />
      ) : (
        <>
          <View style={styles.checkoutPanel}>
            <Text style={styles.panelTitle}>Checkout view</Text>
            <View style={styles.storeRow}>
              <TextInput
                value={storeFilter}
                onChangeText={setStoreFilter}
                placeholder="Store"
                style={styles.storeInput}
              />
            </View>
            {stores.length > 0 ? (
              <View style={styles.storeChips}>
                {stores.map((store) => (
                  <Pressable
                    key={store}
                    style={[
                      styles.storeChip,
                      store.toLowerCase() === storeFilter.trim().toLowerCase()
                        ? styles.storeChipActive
                        : null,
                    ]}
                    onPress={() => setStoreFilter(store)}
                  >
                    <Text
                      style={[
                        styles.storeChipText,
                        store.toLowerCase() === storeFilter.trim().toLowerCase()
                          ? styles.storeChipTextActive
                          : null,
                      ]}
                    >
                      {store}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <VoucherList
              vouchers={checkoutVouchers}
              loading={loading}
              error={error}
              onDelete={removeVoucher}
              onMarkRedeemed={async (voucher) => {
                await setVoucherStatus(voucher.id, "redeemed");
              }}
            />
          </View>

          {reviewVouchers.length > 0 ? (
            <View style={styles.reviewPanel}>
              <Text style={styles.panelTitle}>Needs review</Text>
              <Text style={styles.reviewCopy}>
                These vouchers need a store, offer, or expiry before they appear at checkout.
              </Text>
              <VoucherList
                vouchers={reviewVouchers}
                loading={false}
                error={null}
                onDelete={removeVoucher}
                onMarkRedeemed={async (voucher) => {
                  await setVoucherStatus(voucher.id, "redeemed");
                }}
              />
            </View>
          ) : null}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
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
  iconButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#18181b",
  },
  checkoutPanel: {
    gap: 12,
  },
  panelTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  storeRow: {
    gap: 8,
  },
  storeInput: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
  storeChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  storeChip: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#ffffff",
  },
  storeChipActive: {
    borderColor: "#0f766e",
    backgroundColor: "#ecfdf5",
  },
  storeChipText: {
    color: "#3f3f46",
    fontWeight: "700",
  },
  storeChipTextActive: {
    color: "#0f766e",
  },
  reviewPanel: {
    marginTop: 10,
    gap: 10,
  },
  reviewCopy: {
    fontSize: 14,
    lineHeight: 20,
    color: "#52525b",
  },
});
