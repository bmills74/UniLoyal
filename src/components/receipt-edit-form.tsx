import { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";

import { findLikelyTotal } from "@/src/lib/receipt-total-candidates";
import { DashboardCategory } from "@/src/types/dashboard";
import { Receipt, ReceiptUpdateInput } from "@/src/types/receipt";

type ReceiptEditFormProps = {
  receipt: Receipt;
  onSubmit: (values: ReceiptUpdateInput) => Promise<void>;
};

const categoryOptions: DashboardCategory[] = [
  "Groceries",
  "Fuel",
  "Shopping",
  "Eating Out",
  "Travel",
  "Other",
];

function parseReceiptDate(value: string | null) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatEditableDate(value: Date | null) {
  if (!value) {
    return "No purchase date set";
  }

  return new Intl.DateTimeFormat(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

export function ReceiptEditForm({ receipt, onSubmit }: ReceiptEditFormProps) {
  const [retailerName, setRetailerName] = useState(receipt.retailerName ?? "");
  const [purchaseDate, setPurchaseDate] = useState<Date | null>(
    parseReceiptDate(receipt.purchaseAt),
  );
  const [pickerMode, setPickerMode] = useState<"date" | "time" | null>(null);
  const [totalAmount, setTotalAmount] = useState(
    receipt.totalAmount !== null ? String(receipt.totalAmount) : "",
  );
  const [currency, setCurrency] = useState(receipt.currency ?? "");
  const [vatAmount, setVatAmount] = useState(
    receipt.vatAmount !== null ? String(receipt.vatAmount) : "",
  );
  const [paymentMethod, setPaymentMethod] = useState(receipt.paymentMethod ?? "");
  const [category, setCategory] = useState<string | null>(receipt.category);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const suggestedTotal = findLikelyTotal(receipt.rawText);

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
        purchaseAt: purchaseDate ? purchaseDate.toISOString() : null,
        totalAmount: parsedTotal,
        currency: currency.trim() ? currency.trim().toUpperCase() : null,
        vatAmount: parsedVat,
        paymentMethod: paymentMethod.trim() || null,
        category,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Unable to update receipt.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handlePurchaseDateChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS !== "ios") {
      setPickerMode(null);
    }

    if (event.type === "dismissed" || !selected) {
      return;
    }

    setPurchaseDate((current) => {
      const base = current ?? new Date();
      const next = new Date(base);

      if (pickerMode === "date") {
        next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
      } else {
        next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
      }

      return next;
    });
  }

  const pickerValue = purchaseDate ?? new Date();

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
      <View style={styles.dateField}>
        <Text style={styles.fieldLabel}>Purchase date</Text>
        <Text style={styles.dateValue}>{formatEditableDate(purchaseDate)}</Text>
        <View style={styles.dateActions}>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => setPickerMode("date")}
          >
            <Text style={styles.secondaryButtonText}>
              {purchaseDate ? "Change date" : "Set date"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => setPickerMode("time")}
          >
            <Text style={styles.secondaryButtonText}>
              {purchaseDate ? "Change time" : "Set time"}
            </Text>
          </TouchableOpacity>
          {purchaseDate ? (
            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => setPurchaseDate(null)}
            >
              <Text style={styles.clearButtonText}>Clear</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
      {pickerMode ? (
        <DateTimePicker
          value={pickerValue}
          mode={pickerMode}
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={handlePurchaseDateChange}
        />
      ) : null}
      <TextInput
        value={totalAmount}
        onChangeText={setTotalAmount}
        placeholder="Total amount"
        keyboardType="decimal-pad"
        style={styles.input}
      />
      {suggestedTotal &&
      (!totalAmount.trim() || Number(totalAmount) !== suggestedTotal.amount) ? (
        <View style={styles.suggestionBox}>
          <View style={styles.suggestionCopy}>
            <Text style={styles.suggestionLabel}>Suggested total</Text>
            <Text style={styles.suggestionText}>
              {suggestedTotal.amount.toFixed(2)} from {suggestedTotal.label}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.suggestionButton}
            onPress={() => setTotalAmount(suggestedTotal.amount.toFixed(2))}
          >
            <Text style={styles.suggestionButtonText}>Use</Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
      <View style={styles.categoryField}>
        <Text style={styles.fieldLabel}>Category</Text>
        <View style={styles.categoryOptions}>
          {categoryOptions.map((option) => (
            <TouchableOpacity
              key={option}
              style={[
                styles.categoryButton,
                category === option ? styles.categoryButtonActive : null,
              ]}
              onPress={() => setCategory(option)}
            >
              <Text
                style={[
                  styles.categoryButtonText,
                  category === option ? styles.categoryButtonTextActive : null,
                ]}
              >
                {option}
              </Text>
            </TouchableOpacity>
          ))}
          {category ? (
            <TouchableOpacity
              style={styles.clearButton}
              onPress={() => setCategory(null)}
            >
              <Text style={styles.clearButtonText}>Auto</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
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
  suggestionBox: {
    borderWidth: 1,
    borderColor: "#bbf7d0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#f0fdf4",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  suggestionCopy: {
    flex: 1,
    gap: 2,
  },
  suggestionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#166534",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  suggestionText: {
    fontSize: 15,
    color: "#14532d",
  },
  suggestionButton: {
    borderRadius: 12,
    backgroundColor: "#18181b",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  suggestionButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
  },
  dateField: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 14,
    padding: 16,
    gap: 10,
    backgroundColor: "#ffffff",
  },
  categoryField: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 14,
    padding: 16,
    gap: 10,
    backgroundColor: "#ffffff",
  },
  categoryOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryButton: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fafaf9",
  },
  categoryButtonActive: {
    borderColor: "#0f766e",
    backgroundColor: "#ccfbf1",
  },
  categoryButtonText: {
    color: "#18181b",
    fontSize: 14,
    fontWeight: "600",
  },
  categoryButtonTextActive: {
    color: "#0f766e",
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#71717a",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  dateValue: {
    fontSize: 16,
    color: "#18181b",
  },
  dateActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fafaf9",
  },
  secondaryButtonText: {
    color: "#18181b",
    fontSize: 14,
    fontWeight: "600",
  },
  clearButton: {
    borderWidth: 1,
    borderColor: "#fecaca",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fff1f2",
  },
  clearButtonText: {
    color: "#b91c1c",
    fontSize: 14,
    fontWeight: "600",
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
