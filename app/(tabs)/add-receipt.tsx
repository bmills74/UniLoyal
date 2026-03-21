import { useRouter } from "expo-router";

import { ReceiptUploadForm } from "@/src/components/receipt-upload-form";
import { ScreenContainer } from "@/src/components/screen-container";
import { useReceipts } from "@/src/hooks/use-receipts";

export default function AddReceiptScreen() {
  const router = useRouter();
  const { createReceiptBatch } = useReceipts();

  return (
    <ScreenContainer scrollable>
      <ReceiptUploadForm
        onSubmit={async (values) => {
          await createReceiptBatch(values);
          router.replace("/(tabs)/search");
        }}
      />
    </ScreenContainer>
  );
}
