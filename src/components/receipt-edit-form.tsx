import { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Receipt, ReceiptUpdateInput } from "@/src/types/receipt";

type ReceiptEditFormProps = {
  receipt: Receipt;
  onSubmit: (values: ReceiptUpdateInput) => Promise<void>;
};

export function ReceiptEditForm({ receipt, onSubmit }: ReceiptEditFormProps) {
  const [retailerName, setRetailerName] = useState(receipt.retailerName ?? "");
  const [purchaseAt, setPurchaseAt] = useState(receipt.purchaseAt ?? "");
  const [totalAmount, setTotalAmount] = useState(
    receipt.totalAmount !== null ? String(receipt.totalAmount) : "",
  );
  const [currency, setCurrency] = useState(receipt.currency ?? "");
  const [vatAmount, setVatAmount] = useState(
    receipt.vatAmount !== null ? String(receipt.vatAmount) : "",
  );
  const [paymentMethod, setPaymentMethod] = useState(receipt.paymentMethod ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    const parsedTotal = totalAmount.trim() ? Number(totalAmount) : null;
    const parsedVat = vatAmount.trim() ? Number(vatAmount) : null;

    if (totalAmount.trim() && Number.isNaN(parsedTotal)) {
      setError("Enter a valid total amount.");
      return;
    }

    if (vatAmount.trim() && Number.isNaN(parsedVat)) {
      setError("Enter a valid VAT amount.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        retailerName: retailerName.trim() || null,
        purchaseAt: purchaseAt.trim() || null,
        totalAmount: parsedTotal,
        currency: currency.trim() ? currency.trim().toUpperCase() : null,
        vatAmount: parsedVat,
        paymentMethod: paymentMethod.trim() || null,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Unable to update receipt.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Edit Extracted Fields</Text>
      <Text style={styles.description}>
        Correct only the core fields the vault uses for retrieval and display.
      </Text>
      <TextInput
        value={retailerName}
        onChangeText={setRetailerName}
        placeholder="Retailer name"
        style={styles.input}
      />
      <TextInput
        value={purchaseAt}
        onChangeText={setPurchaseAt}
        placeholder="Purchase date/time"
        style={styles.input}
      />
      <TextInput
        value={totalAmount}
        onChangeText={setTotalAmount}
        placeholder="Total amount"
        keyboardType="decimal-pad"
        style={styles.input}
      />
      <TextInput
        value={currency}
        onChangeText={setCurrency}
        placeholder="Currency"
        autoCapitalize="characters"
        style={styles.input}
      />
      <TextInput
        value={vatAmount}
        onChangeText={setVatAmount}
        placeholder="VAT amount"
        keyboardType="decimal-pad"
        style={styles.input}
      />
      <TextInput
        value={paymentMethod}
        onChangeText={setPaymentMethod}
        placeholder="Payment method"
        style={styles.input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <TouchableOpacity
        style={styles.submitButton}
        onPress={() => void handleSubmit()}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.submitButtonText}>Save Changes</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 20,
    backgroundColor: "#ffffff",
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#18181b",
  },
  description: {
    fontSize: 16,
    lineHeight: 22,
    color: "#3f3f46",
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#ffffff",
    fontSize: 16,
  },
  error: {
    color: "#b91c1c",
    fontSize: 14,
  },
  submitButton: {
    minHeight: 52,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#18181b",
  },
  submitButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
