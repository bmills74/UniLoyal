import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";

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
  const pagesRef = useRef<PendingPage[]>([]);
  const cameraRef = useRef<CameraView>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraSaving, setCameraSaving] = useState(false);
  const [cameraCaptureCount, setCameraCaptureCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addPage(sourceType: ReceiptSourceType, file: ReceiptFileInput) {
    const page = makePendingPage(sourceType, file);
    setPages((current) => {
      const nextPages = [...current, page];
      pagesRef.current = nextPages;
      return nextPages;
    });
    return page;
  }

  function removePage(pageId: string) {
    setPages((current) => {
      const nextPages = current.filter((item) => item.id !== pageId);
      pagesRef.current = nextPages;
      return nextPages;
    });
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

  async function openCamera() {
    const permission = cameraPermission?.granted
      ? cameraPermission
      : await requestCameraPermission();

    if (!permission.granted) {
      Alert.alert("Camera access required", "Allow camera access to capture receipts.");
      return;
    }

    setError(null);
    setCameraCaptureCount(0);
    setCameraReady(false);
    setCameraOpen(true);
  }

  async function captureCameraPhoto() {
    if (!cameraReady || cameraSaving || submitting) {
      return;
    }

    setCameraSaving(true);

    try {
      const asset = await cameraRef.current?.takePictureAsync({
        quality: 0.7,
      });

      if (!asset) {
        return;
      }

      addPage("camera", {
        uri: asset.uri,
        name: `receipt-${Date.now()}.jpg`,
        mimeType: "image/jpeg",
      });
      setCameraCaptureCount((current) => current + 1);
    } catch (captureError) {
      Alert.alert(
        "Photo not captured",
        captureError instanceof Error ? captureError.message : "Unable to take a photo.",
      );
    } finally {
      setCameraSaving(false);
    }
  }

  async function saveCameraBatch() {
    if (pagesRef.current.length === 0) {
      setCameraOpen(false);
      return;
    }

    setCameraOpen(false);
    await handleSubmit();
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

  async function handleSubmit(pagesToSubmit = pagesRef.current) {
    if (pagesToSubmit.length === 0) {
      setError("Add one or more photos or documents before saving.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        pages: pagesToSubmit.map((page) => ({
          sourceType: page.sourceType,
          file: page.file,
        })),
      });
      pagesRef.current = [];
      setPages([]);
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "Unable to save receipt files.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Add Receipt Files</Text>
      <Text style={styles.description}>
        Take photos, choose images, or add documents. When you save, upload and processing will
        continue from Search.
      </Text>
      <View style={styles.fileActions}>
        <TouchableOpacity
          style={[styles.secondaryButton, submitting ? styles.secondaryButtonDisabled : null]}
          onPress={() => void openCamera()}
          disabled={submitting}
        >
          <View style={styles.secondaryButtonContent}>
            <Ionicons name="camera-outline" size={20} color="#18181b" />
            <Text style={styles.secondaryButtonText}>Take Photo/s</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryButton, submitting ? styles.secondaryButtonDisabled : null]}
          onPress={() => void pickFromLibrary()}
          disabled={submitting}
        >
          <View style={styles.secondaryButtonContent}>
            <Ionicons name="images-outline" size={20} color="#18181b" />
            <Text style={styles.secondaryButtonText}>Choose Photos</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryButton, submitting ? styles.secondaryButtonDisabled : null]}
          onPress={() => void pickDocument()}
          disabled={submitting}
        >
          <View style={styles.secondaryButtonContent}>
            <Ionicons name="document-text-outline" size={20} color="#18181b" />
            <Text style={styles.secondaryButtonText}>Add Documents</Text>
          </View>
        </TouchableOpacity>
      </View>
      {pages.length > 0 ? (
        <View style={styles.pageList}>
          {pages.map((page, index) => (
            <View key={page.id} style={styles.pageCard}>
              <View style={styles.pageCopy}>
                <Text style={styles.pageTitle}>Capture {index + 1}</Text>
                <Text style={styles.fileLabel}>{page.file.name}</Text>
              </View>
              <TouchableOpacity
                disabled={submitting}
                onPress={() => {
                  removePage(page.id);
                }}
              >
                <Text style={[styles.removeText, submitting ? styles.removeTextDisabled : null]}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : null}
      {pages.length > 0 ? (
        <Text style={styles.helperCopy}>
          Everything you add here will be saved together. Long-receipt grouping will be handled later by the matcher.
        </Text>
      ) : null}
      {submitting ? (
        <Text style={styles.uploadWarning}>
          Uploading now. Keep this screen open and avoid switching apps until your batch reaches the queue.
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {pages.length > 0 ? (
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
              {pages.length <= 1 ? "Save & Process Receipt" : `Save & Process ${pages.length} Receipts`}
            </Text>
          )}
        </TouchableOpacity>
      ) : null}
      <Modal visible={cameraOpen} animationType="slide" onRequestClose={() => setCameraOpen(false)}>
        <View style={styles.cameraScreen}>
          <CameraView
            ref={cameraRef}
            style={styles.cameraPreview}
            facing="back"
            flash="auto"
            onCameraReady={() => setCameraReady(true)}
          />
          <View style={styles.cameraTopBar}>
            <Pressable
              accessibilityLabel="Close camera"
              style={styles.cameraIconButton}
              onPress={() => setCameraOpen(false)}
            >
              <Ionicons name="close" size={24} color="#ffffff" />
            </Pressable>
            <View style={styles.cameraCounter}>
              <Text style={styles.cameraCounterText}>
                {cameraCaptureCount === 1 ? "1 photo" : `${cameraCaptureCount} photos`}
              </Text>
            </View>
          </View>
          <View style={styles.cameraControls}>
            <Pressable
              accessibilityLabel="Take photo"
              disabled={!cameraReady || cameraSaving || submitting}
              style={[
                styles.shutterButton,
                !cameraReady || cameraSaving || submitting ? styles.cameraControlDisabled : null,
              ]}
              onPress={() => void captureCameraPhoto()}
            >
              <View style={styles.shutterButtonInner} />
            </Pressable>
            <TouchableOpacity
              disabled={cameraCaptureCount === 0 || cameraSaving || submitting}
              style={[
                styles.cameraSaveButton,
                cameraCaptureCount === 0 || cameraSaving || submitting
                  ? styles.cameraControlDisabled
                  : null,
              ]}
              onPress={() => void saveCameraBatch()}
            >
              <Text style={styles.cameraSaveText}>
                {cameraCaptureCount <= 1
                  ? "Save & Process"
                  : `Save & Process ${cameraCaptureCount}`}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
    justifyContent: "center",
    backgroundColor: "#fafaf9",
  },
  secondaryButtonContent: {
    width: 170,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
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
  cameraScreen: {
    flex: 1,
    backgroundColor: "#000000",
  },
  cameraPreview: {
    ...StyleSheet.absoluteFillObject,
  },
  cameraTopBar: {
    paddingTop: 56,
    paddingHorizontal: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cameraIconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  cameraCounter: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  cameraCounterText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
  },
  cameraControls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 34,
    paddingHorizontal: 24,
    alignItems: "center",
    gap: 18,
  },
  shutterButton: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 5,
    borderColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  shutterButtonInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#ffffff",
  },
  cameraSaveButton: {
    minHeight: 50,
    alignSelf: "stretch",
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#ffffff",
  },
  cameraSaveText: {
    color: "#18181b",
    fontSize: 16,
    fontWeight: "700",
  },
  cameraControlDisabled: {
    opacity: 0.45,
  },
});
