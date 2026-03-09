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

type ReceiptUploadFormProps = {
  onSubmit: (values: ReceiptUploadInput) => Promise<void>;
};

export function ReceiptUploadForm({ onSubmit }: ReceiptUploadFormProps) {
  const [file, setFile] = useState<ReceiptFileInput | null>(null);
  const [sourceType, setSourceType] = useState<ReceiptSourceType>("upload");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickFromLibrary() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsMultipleSelection: false,
    });

    if (result.canceled) {
      return;
    }

    const asset = result.assets[0];
    setSourceType("image_picker");
    setFile({
      uri: asset.uri,
      name: asset.fileName ?? `receipt-${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? "image/jpeg",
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
    setSourceType("camera");
    setFile({
      uri: asset.uri,
      name: asset.fileName ?? `receipt-${Date.now()}.jpg`,
      mimeType: asset.mimeType ?? "image/jpeg",
    });
  }

  async function pickDocument() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
      copyToCacheDirectory: true,
    });

    if (result.canceled) {
      return;
    }

    const asset = result.assets[0];
    setSourceType("document_picker");
    setFile({
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType ?? "application/octet-stream",
    });
  }

  async function handleSubmit() {
    if (!file) {
      setError("Attach a receipt image or PDF before uploading.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        sourceType,
        file,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Unable to upload receipt.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Upload Receipt</Text>
      <Text style={styles.description}>
        Capture or attach a receipt now. OCR and field extraction will run after upload.
      </Text>
      <View style={styles.fileActions}>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => void takePhoto()}>
          <Text style={styles.secondaryButtonText}>Take Photo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => void pickFromLibrary()}>
          <Text style={styles.secondaryButtonText}>Photo Library</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => void pickDocument()}>
          <Text style={styles.secondaryButtonText}>Document</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.fileLabel}>
        {file ? `Attached: ${file.name}` : "No file attached yet."}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <TouchableOpacity
        style={styles.submitButton}
        onPress={() => void handleSubmit()}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.submitButtonText}>Upload Receipt</Text>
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
  fileLabel: {
    fontSize: 14,
    color: "#52525b",
  },
  error: {
    color: "#b91c1c",
    fontSize: 14,
  },
  submitButton: {
    minHeight: 52,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#18181b",
  },
  submitButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
