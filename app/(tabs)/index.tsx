import { ReceiptList } from "@/src/components/receipt-list";
import { ScreenContainer } from "@/src/components/screen-container";
import { useReceipts } from "@/src/hooks/use-receipts";

export default function HomeScreen() {
  const { receipts, loading, refreshing, error, reload, removeReceipt } = useReceipts();

  return (
    <ScreenContainer>
      <ReceiptList
        title="Recent Receipts"
        description="Your uploaded receipts and their current processing state."
        receipts={receipts}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={reload}
        onDelete={removeReceipt}
      />
    </ScreenContainer>
  );
}
