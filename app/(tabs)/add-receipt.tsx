import { useRouter } from "expo-router";

import { ReceiptUploadForm } from "@/src/components/receipt-upload-form";
import { ScreenContainer } from "@/src/components/screen-container";
import { usePendingUploads } from "@/src/hooks/use-pending-uploads";

export default function AddReceiptScreen() {
  const router = useRouter();
  const { startReceiptBatchUpload } = usePendingUploads();

  return (
    <ScreenContainer scrollable>
      <ReceiptUploadForm
        onSubmit={async (values) => {
          startReceiptBatchUpload(values);
          router.replace("/(tabs)/search");
        }}
      />
    </ScreenContainer>
  );
}
