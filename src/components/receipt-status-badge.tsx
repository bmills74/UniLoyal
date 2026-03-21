import { StyleSheet, Text, View } from "react-native";

import { ReceiptStatus } from "@/src/types/receipt";

const statusLabel: Record<ReceiptStatus, string> = {
  uploaded: "Uploaded",
  processing: "Processing",
  ready: "Ready",
  incomplete: "Incomplete",
  duplicate: "Duplicate",
  failed: "Failed",
};

export function ReceiptStatusBadge({ status }: { status: ReceiptStatus }) {
  return (
    <View style={[styles.badge, stylesByStatus[status]]}>
      <Text style={[styles.text, textStylesByStatus[status]]}>{statusLabel[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: "flex-start",
  },
  text: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});

const stylesByStatus = StyleSheet.create({
  uploaded: {
    backgroundColor: "#e0f2fe",
  },
  processing: {
    backgroundColor: "#fef3c7",
  },
  ready: {
    backgroundColor: "#dcfce7",
  },
  incomplete: {
    backgroundColor: "#e9d5ff",
  },
  duplicate: {
    backgroundColor: "#ffedd5",
  },
  failed: {
    backgroundColor: "#fee2e2",
  },
});

const textStylesByStatus = StyleSheet.create({
  uploaded: {
    color: "#075985",
  },
  processing: {
    color: "#92400e",
  },
  ready: {
    color: "#166534",
  },
  incomplete: {
    color: "#6b21a8",
  },
  duplicate: {
    color: "#9a3412",
  },
  failed: {
    color: "#b91c1c",
  },
});
