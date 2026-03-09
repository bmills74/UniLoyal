import { Alert } from "react-native";

import { ReceiptUploadForm } from "@/src/components/receipt-upload-form";
import { ScreenContainer } from "@/src/components/screen-container";
import { useReceipts } from "@/src/hooks/use-receipts";

export default function AddReceiptScreen() {
  const { createReceipt } = useReceipts();

  return (
    <ScreenContainer scrollable>
      <ReceiptUploadForm
        onSubmit={async (values) => {
          await createReceipt(values);
          Alert.alert(
            "Receipt uploaded",
            "The original file is stored. OCR processing can now run asynchronously.",
          );
        }}
      />
    </ScreenContainer>
  );
}
