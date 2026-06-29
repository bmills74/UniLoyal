import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { CaptureBatch } from "@/src/types/capture";

type CaptureBatchListProps = {
  batches: CaptureBatch[];
  onDelete: (batch: CaptureBatch) => Promise<void>;
};

const statusCopy: Record<CaptureBatch["status"], string> = {
  uploading: "Uploading captures",
  queued: "Queued for OCR",
  processing: "Processing captures",
  completed: "Completed",
  needs_review: "Needs review",
  failed: "Failed",
};

function pluralizeCapture(count: number) {
  return `${count} ${count === 1 ? "capture" : "captures"}`;
}

const batchTimeoutMs = 12 * 60 * 1000;

function formatRelativeAge(updatedAt: string) {
  const ageMs = Date.now() - new Date(updatedAt).getTime();

  if (ageMs < 60_000) {
    return "Updated just now";
  }

  const minutes = Math.floor(ageMs / 60_000);

  if (minutes < 60) {
    return `Updated ${minutes}m ago`;
  }

  return `Updated ${Math.floor(minutes / 60)}h ago`;
}

function isTimedOut(batch: CaptureBatch) {
  return (
    ["uploading", "queued", "processing"].includes(batch.status) &&
    Date.now() - new Date(batch.updatedAt).getTime() >= batchTimeoutMs
  );
}

export function CaptureBatchList({ batches, onDelete }: CaptureBatchListProps) {
  if (batches.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Processing queue</Text>
        <Text style={styles.description}>
          Newly uploaded batches appear here immediately, even before receipts are created.
        </Text>
      </View>
      {batches.map((batch) => (
        <View key={batch.id} style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.copy}>
              <Text style={styles.cardTitle}>{statusCopy[batch.status]}</Text>
              <Text style={styles.cardMeta}>{pluralizeCapture(batch.assetCount)}</Text>
            </View>
            <View style={[styles.badge, badgeStyles[batch.status]]}>
              <Text style={[styles.badgeText, badgeTextStyles[batch.status]]}>
                {batch.status.replace("_", " ")}
              </Text>
            </View>
          </View>
          <Text style={styles.supporting}>
            {isTimedOut(batch)
              ? "This batch appears to have timed out. You can delete it and try the upload again."
              : batch.status === "failed" && batch.failureReason
              ? batch.failureReason
              : batch.status === "needs_review"
              ? "Some captures could not be grouped cleanly yet."
              : "Receipts will appear below once the worker creates them."}
          </Text>
          <View style={styles.footer}>
            <Text style={styles.timestamp}>{formatRelativeAge(batch.updatedAt)}</Text>
            {isTimedOut(batch) || batch.status === "failed" || batch.status === "needs_review" ? (
              <TouchableOpacity
                onPress={() =>
                  Alert.alert(
                    "Delete batch?",
                    "This will remove the queued captures and any unprocessed batch data.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Delete",
                        style: "destructive",
                        onPress: () => {
                          void onDelete(batch);
                        },
                      },
                    ],
                  )
                }
              >
                <Text style={styles.delete}>Delete</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  header: {
    gap: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    color: "#52525b",
  },
  card: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 18,
    padding: 18,
    gap: 10,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181b",
  },
  cardMeta: {
    fontSize: 14,
    color: "#52525b",
  },
  supporting: {
    fontSize: 14,
    lineHeight: 20,
    color: "#3f3f46",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  timestamp: {
    fontSize: 13,
    color: "#71717a",
  },
  delete: {
    color: "#b91c1c",
    fontWeight: "600",
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});

const badgeStyles = StyleSheet.create({
  uploading: {
    backgroundColor: "#e0f2fe",
  },
  queued: {
    backgroundColor: "#e0f2fe",
  },
  processing: {
    backgroundColor: "#fef3c7",
  },
  completed: {
    backgroundColor: "#dcfce7",
  },
  needs_review: {
    backgroundColor: "#e9d5ff",
  },
  failed: {
    backgroundColor: "#fee2e2",
  },
});

const badgeTextStyles = StyleSheet.create({
  uploading: {
    color: "#075985",
  },
  queued: {
    color: "#075985",
  },
  processing: {
    color: "#92400e",
  },
  completed: {
    color: "#166534",
  },
  needs_review: {
    color: "#6b21a8",
  },
  failed: {
    color: "#b91c1c",
  },
});
