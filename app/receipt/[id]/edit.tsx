import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Text } from "react-native";

import { ReceiptEditForm } from "@/src/components/receipt-edit-form";
import { ScreenContainer } from "@/src/components/screen-container";
import { useReceipts } from "@/src/hooks/use-receipts";
import { Receipt } from "@/src/types/receipt";

export default function EditReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { receipts, updateReceipt, getReceipt } = useReceipts();
  const [receipt, setReceipt] = useState<Receipt | null>(
    receipts.find((item) => item.id === id) ?? null,
  );

  useEffect(() => {
    if (!id) {
      return;
    }

    const existing = receipts.find((item) => item.id === id);

    if (existing) {
      setReceipt(existing);
      return;
    }

    void getReceipt(id).then(setReceipt).catch(() => {
      setReceipt(null);
    });
  }, [id, receipts]);

  if (!receipt) {
    return (
      <ScreenContainer>
        <Text>Receipt not found.</Text>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable>
      <ReceiptEditForm
        receipt={receipt}
        onSubmit={async (values) => {
          const updated = await updateReceipt(receipt.id, values);
          setReceipt(updated);
          Alert.alert("Receipt updated", "Your changes have been saved.");
        }}
      />
    </ScreenContainer>
  );
}
