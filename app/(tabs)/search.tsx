import { useMemo, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";

import { ReceiptList } from "@/src/components/receipt-list";
import { ScreenContainer } from "@/src/components/screen-container";
import { useReceiptSearch } from "@/src/hooks/use-receipt-search";
import { useReceipts } from "@/src/hooks/use-receipts";

export default function SearchScreen() {
  const [query, setQuery] = useState("");
  const { receipts, loading, refreshing, error, reload, removeReceipt } = useReceipts();
  const filteredReceipts = useReceiptSearch(receipts, query);
  const description = useMemo(() => {
    if (!query.trim()) {
      return "Search by retailer, OCR text, amount, status, or date.";
    }

    return `Showing results for "${query.trim()}".`;
  }, [query]);

  return (
    <ScreenContainer>
      <View style={styles.searchBox}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search receipts"
          autoCapitalize="none"
          style={styles.input}
        />
      </View>
      <ReceiptList
        title="Search"
        description={description}
        receipts={filteredReceipts}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={reload}
        onDelete={removeReceipt}
        emptyLabel="No receipts matched your search."
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    marginBottom: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
  },
});
