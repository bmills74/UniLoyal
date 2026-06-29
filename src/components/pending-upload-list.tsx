import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { PendingUpload } from "@/src/hooks/use-pending-uploads";

type PendingUploadListProps = {
  uploads: PendingUpload[];
  onDismiss: (id: string) => void;
};

function pluralizeCapture(count: number) {
  return `${count} ${count === 1 ? "capture" : "captures"}`;
}

function getUploadTitle(upload: PendingUpload) {
  if (upload.status === "failed") {
    return "Upload failed";
  }

  if (upload.status === "queued") {
    return "Upload complete";
  }

  return "Uploading captures";
}

function getUploadBody(upload: PendingUpload) {
  if (upload.status === "failed") {
    return upload.error ?? "Unable to upload this batch. Try adding the photos again.";
  }

  if (upload.status === "queued") {
    return "Processing is starting. The batch will appear in the queue shortly.";
  }

    return "Keep the app open until the upload finishes. Processing will start automatically.";
}

export function PendingUploadList({ uploads, onDismiss }: PendingUploadListProps) {
  if (uploads.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      {uploads.map((upload) => (
        <View
          key={upload.id}
          style={[styles.card, upload.status === "failed" ? styles.failedCard : null]}
        >
          <View style={styles.topRow}>
            <View style={styles.titleRow}>
              {upload.status === "uploading" ? (
                <ActivityIndicator color="#075985" />
              ) : (
                <Ionicons
                  name={upload.status === "failed" ? "alert-circle-outline" : "checkmark-circle-outline"}
                  size={22}
                  color={upload.status === "failed" ? "#b91c1c" : "#075985"}
                />
              )}
              <View style={styles.copy}>
                <Text style={styles.title}>{getUploadTitle(upload)}</Text>
                <Text style={styles.meta}>{pluralizeCapture(upload.assetCount)}</Text>
              </View>
            </View>
            {upload.status !== "uploading" ? (
              <Pressable
                accessibilityLabel="Dismiss upload status"
                onPress={() => onDismiss(upload.id)}
              >
                <Ionicons name="close" size={20} color="#52525b" />
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.body}>{getUploadBody(upload)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  card: {
    borderWidth: 1,
    borderColor: "#bae6fd",
    borderRadius: 18,
    padding: 16,
    gap: 10,
    backgroundColor: "#f0f9ff",
  },
  failedCard: {
    borderColor: "#fecaca",
    backgroundColor: "#fef2f2",
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  titleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: "#18181b",
  },
  meta: {
    fontSize: 13,
    color: "#52525b",
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: "#3f3f46",
  },
});
