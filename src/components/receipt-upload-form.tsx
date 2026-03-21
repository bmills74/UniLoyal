import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

import { ReceiptFileInput, ReceiptSourceType, ReceiptUploadInput } from "@/src/types/receipt";

type PendingPage = {
  id: string;
  sourceType: ReceiptSourceType;
  file: ReceiptFileInput;
};

type ReceiptUploadFormProps = {
  onSubmit: (values: ReceiptUploadInput) => Promise<void>;
};

function makePendingPage(sourceType: ReceiptSourceType, file: ReceiptFileInput): PendingPage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    sourceType,
    file,
  };
}

export function ReceiptUploadForm({ onSubmit }: ReceiptUploadFormProps) {
  const [pages, setPages] = useState<PendingPage[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addPage(sourceType: ReceiptSourceType, file: ReceiptFileInput) {
    setPages((current) => [...current, makePendingPage(sourceType, file)]);
  }

  async function pickFromLibrary() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsMultipleSelection: true,
      selectionLimit: 50,
    });

    if (result.canceled) {
      return;
    }

    result.assets.forEach((asset) => {
      addPage("image_picker", {
        uri: asset.uri,
        name: asset.fileName ?? `receipt-${Date.now()}.jpg`,
        mimeType: asset.mimeType ?? "image/jpeg",
      });
    });
  }

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      Alert.alert("Camera access required", "Allow camera access to capture receipts.");
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
    });

    if (result.canceled) {
      return;
    }

    const asset = result.assets[0];
    addPage("camera", {
      uri: asset.uri,
      name: asset.fileName ?? `receipt-${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? "image/jpeg",
    });
  }

  async function pickDocument() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
      copyToCacheDirectory: true,
      multiple: true,
    });

    if (result.canceled) {
      return;
    }

    result.assets.forEach((asset) => {
      addPage("document_picker", {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType ?? "application/octet-stream",
      });
    });
  }

  async function handleSubmit() {
    if (pages.length === 0) {
      setError("Add one or more photos or documents before queueing.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        pages: pages.map((page) => ({
          sourceType: page.sourceType,
          file: page.file,
        })),
      });
      setPages([]);
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Unable to queue receipt batch.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Queue Receipt Photos</Text>
      <Text style={styles.description}>
        Add as many photos or documents as you want, then send the whole batch to processing.
        You will be taken straight to the queue afterwards.
      </Text>
      <View style={styles.fileActions}>
        <TouchableOpacity
          style={[styles.secondaryButton, submitting ? styles.secondaryButtonDisabled : null]}
          onPress={() => void takePhoto()}
          disabled={submitting}
        >
          <Text style={styles.secondaryButtonText}>
            {pages.length === 0 ? "Take Photo" : "Take Another Photo"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryButton, submitting ? styles.secondaryButtonDisabled : null]}
          onPress={() => void pickFromLibrary()}
          disabled={submitting}
        >
          <Text style={styles.secondaryButtonText}>Choose Photos</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryButton, submitting ? styles.secondaryButtonDisabled : null]}
          onPress={() => void pickDocument()}
          disabled={submitting}
        >
          <Text style={styles.secondaryButtonText}>Add Documents</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.pageList}>
        {pages.length === 0 ? (
          <Text style={styles.fileLabel}>No photos queued yet.</Text>
        ) : (
          pages.map((page, index) => (
            <View key={page.id} style={styles.pageCard}>
              <View style={styles.pageCopy}>
                <Text style={styles.pageTitle}>Capture {index + 1}</Text>
                <Text style={styles.fileLabel}>{page.file.name}</Text>
              </View>
              <TouchableOpacity
                disabled={submitting}
                onPress={() => {
                  setPages((current) => current.filter((item) => item.id !== page.id));
                }}
              >
                <Text style={[styles.removeText, submitting ? styles.removeTextDisabled : null]}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>
      {pages.length > 0 ? (
        <Text style={styles.helperCopy}>
          Everything you add here will be queued together. Long-receipt grouping will be handled later by the matcher.
        </Text>
      ) : null}
      {submitting ? (
        <Text style={styles.uploadWarning}>
          Uploading now. Keep this screen open and avoid switching apps until your batch reaches the queue.
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <TouchableOpacity
        style={styles.submitButton}
        onPress={() => void handleSubmit()}
        disabled={submitting}
      >
        {submitting ? (
          <View style={styles.submitLoading}>
            <ActivityIndicator color="#ffffff" />
            <Text style={styles.submitButtonText}>Uploading</Text>
          </View>
        ) : (
          <Text style={styles.submitButtonText}>
            {pages.length <= 1 ? "Queue Receipt" : `Queue ${pages.length} Receipts`}
          </Text>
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
  fileActions: {
    gap: 8,
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#fafaf9",
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#18181b",
  },
  secondaryButtonDisabled: {
    opacity: 0.55,
  },
  pageList: {
    gap: 8,
  },
  pageCard: {
    borderWidth: 1,
    borderColor: "#e7e5e4",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fafaf9",
  },
  pageCopy: {
    flex: 1,
    gap: 4,
  },
  pageTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#18181b",
  },
  fileLabel: {
    fontSize: 14,
    color: "#52525b",
  },
  helperCopy: {
    fontSize: 14,
    lineHeight: 20,
    color: "#3f3f46",
  },
  removeText: {
    color: "#b91c1c",
    fontSize: 14,
    fontWeight: "600",
  },
  removeTextDisabled: {
    opacity: 0.5,
  },
  error: {
    color: "#b91c1c",
    fontSize: 14,
  },
  uploadWarning: {
    fontSize: 13,
    lineHeight: 18,
    color: "#92400e",
  },
  submitButton: {
    minHeight: 52,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#18181b",
  },
  submitLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  submitButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
