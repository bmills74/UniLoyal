import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { ReceiptFileInput, ReceiptSourceType } from "@/src/types/receipt";
import { VoucherCreateInput, VoucherOfferType } from "@/src/types/voucher";

type VoucherUploadFormProps = {
  onSubmit: (values: VoucherCreateInput) => Promise<void>;
};

type PendingVoucherFile = {
  sourceType: ReceiptSourceType;
  file: ReceiptFileInput;
};

function parseOptionalNumber(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseExpiryDate(value: string) {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const ukMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);

  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T23:59:59.000Z`;
  }

  if (ukMatch) {
    const day = ukMatch[1].padStart(2, "0");
    const month = ukMatch[2].padStart(2, "0");
    const year = ukMatch[3].length === 2 ? `20${ukMatch[3]}` : ukMatch[3];
    return `${year}-${month}-${day}T23:59:59.000Z`;
  }

  return null;
}

export function VoucherUploadForm({ onSubmit }: VoucherUploadFormProps) {
  const cameraRef = useRef<CameraView>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraSaving, setCameraSaving] = useState(false);
  const [pendingFile, setPendingFile] = useState<PendingVoucherFile | null>(null);
  const [storeName, setStoreName] = useState("Morrisons");
  const [offerTitle, setOfferTitle] = useState("");
  const [offerType, setOfferType] = useState<VoucherOfferType>("unknown");
  const [valueAmount, setValueAmount] = useState("");
  const [pointsAmount, setPointsAmount] = useState("");
  const [barcodeValue, setBarcodeValue] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [termsText, setTermsText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickFromLibrary() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      allowsMultipleSelection: false,
    });

    if (result.canceled) {
      return;
    }

    const asset = result.assets[0];
    setPendingFile({
      sourceType: "image_picker",
      file: {
        uri: asset.uri,
        name: asset.fileName ?? `voucher-${Date.now()}.jpg`,
        mimeType: asset.mimeType ?? "image/jpeg",
      },
    });
  }

  async function openCamera() {
    const permission = cameraPermission?.granted
      ? cameraPermission
      : await requestCameraPermission();

    if (!permission.granted) {
      Alert.alert("Camera access required", "Allow camera access to capture vouchers.");
      return;
    }

    setCameraReady(false);
    setCameraOpen(true);
  }

  async function captureCameraPhoto() {
    if (!cameraReady || cameraSaving || submitting) {
      return;
    }

    setCameraSaving(true);

    try {
      const asset = await cameraRef.current?.takePictureAsync({ quality: 0.8 });

      if (!asset) {
        return;
      }

      setPendingFile({
        sourceType: "camera",
        file: {
          uri: asset.uri,
          name: `voucher-${Date.now()}.jpg`,
          mimeType: "image/jpeg",
        },
      });
      setCameraOpen(false);
    } catch (captureError) {
      Alert.alert(
        "Photo not captured",
        captureError instanceof Error ? captureError.message : "Unable to take a photo.",
      );
    } finally {
      setCameraSaving(false);
    }
  }

  async function handleSubmit() {
    if (!pendingFile) {
      setError("Take or choose a voucher photo before saving.");
      return;
    }

    const parsedExpiry = parseExpiryDate(expiresAt);

    if (expiresAt.trim() && !parsedExpiry) {
      setError("Use an expiry date like 2026-07-03 or 03/07/26.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        sourceType: pendingFile.sourceType,
        file: pendingFile.file,
        storeName: storeName.trim() || null,
        offerTitle: offerTitle.trim() || null,
        offerType,
        valueAmount: parseOptionalNumber(valueAmount),
        pointsAmount: parseOptionalNumber(pointsAmount),
        barcodeValue: barcodeValue.trim() || null,
        expiresAt: parsedExpiry,
        termsText: termsText.trim() || null,
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save voucher.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Add Voucher</Text>
      <Text style={styles.description}>
        Save the paper voucher and enough details to find it at checkout.
      </Text>

      <View style={styles.fileActions}>
        <TouchableOpacity
          style={[styles.secondaryButton, submitting ? styles.secondaryButtonDisabled : null]}
          onPress={() => void openCamera()}
          disabled={submitting}
        >
          <View style={styles.secondaryButtonContent}>
            <Ionicons name="camera-outline" size={20} color="#18181b" />
            <Text style={styles.secondaryButtonText}>Take Photo</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryButton, submitting ? styles.secondaryButtonDisabled : null]}
          onPress={() => void pickFromLibrary()}
          disabled={submitting}
        >
          <View style={styles.secondaryButtonContent}>
            <Ionicons name="images-outline" size={20} color="#18181b" />
            <Text style={styles.secondaryButtonText}>Choose Photo</Text>
          </View>
        </TouchableOpacity>
      </View>

      {pendingFile ? (
        <View style={styles.fileCard}>
          <View style={styles.fileCopy}>
            <Text style={styles.fileTitle}>Voucher image</Text>
            <Text style={styles.fileLabel}>{pendingFile.file.name}</Text>
          </View>
          <TouchableOpacity disabled={submitting} onPress={() => setPendingFile(null)}>
            <Text style={styles.removeText}>Remove</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.formGroup}>
        <Text style={styles.label}>Store</Text>
        <TextInput value={storeName} onChangeText={setStoreName} style={styles.input} />
      </View>
      <View style={styles.formGroup}>
        <Text style={styles.label}>Offer</Text>
        <TextInput
          value={offerTitle}
          onChangeText={setOfferTitle}
          placeholder="£6 off, 500 More Points..."
          style={styles.input}
        />
      </View>
      <View style={styles.typeRow}>
        {(["money_off", "points", "product_offer", "unknown"] as VoucherOfferType[]).map((type) => (
          <TouchableOpacity
            key={type}
            style={[styles.typeButton, offerType === type ? styles.typeButtonActive : null]}
            onPress={() => setOfferType(type)}
          >
            <Text style={[styles.typeButtonText, offerType === type ? styles.typeButtonTextActive : null]}>
              {type.replace("_", " ")}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.inlineFields}>
        <View style={styles.inlineField}>
          <Text style={styles.label}>Value</Text>
          <TextInput
            value={valueAmount}
            onChangeText={setValueAmount}
            keyboardType="decimal-pad"
            placeholder="6"
            style={styles.input}
          />
        </View>
        <View style={styles.inlineField}>
          <Text style={styles.label}>Points</Text>
          <TextInput
            value={pointsAmount}
            onChangeText={setPointsAmount}
            keyboardType="number-pad"
            placeholder="500"
            style={styles.input}
          />
        </View>
      </View>
      <View style={styles.formGroup}>
        <Text style={styles.label}>Expiry</Text>
        <TextInput
          value={expiresAt}
          onChangeText={setExpiresAt}
          placeholder="03/07/26"
          style={styles.input}
        />
      </View>
      <View style={styles.formGroup}>
        <Text style={styles.label}>Barcode number</Text>
        <TextInput value={barcodeValue} onChangeText={setBarcodeValue} style={styles.input} />
      </View>
      <View style={styles.formGroup}>
        <Text style={styles.label}>Terms</Text>
        <TextInput
          value={termsText}
          onChangeText={setTermsText}
          multiline
          placeholder="Valid on one shop only..."
          style={[styles.input, styles.multilineInput]}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <TouchableOpacity style={styles.submitButton} onPress={() => void handleSubmit()} disabled={submitting}>
        {submitting ? (
          <View style={styles.submitLoading}>
            <ActivityIndicator color="#ffffff" />
            <Text style={styles.submitButtonText}>Saving</Text>
          </View>
        ) : (
          <Text style={styles.submitButtonText}>Save Voucher</Text>
        )}
      </TouchableOpacity>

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
    width: 140,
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
  fileCard: {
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
  fileCopy: {
    flex: 1,
    gap: 4,
  },
  fileTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#18181b",
  },
  fileLabel: {
    fontSize: 14,
    color: "#52525b",
  },
  removeText: {
    color: "#b91c1c",
    fontSize: 14,
    fontWeight: "600",
  },
  formGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: "#71717a",
    fontWeight: "700",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  multilineInput: {
    minHeight: 88,
    textAlignVertical: "top",
  },
  typeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  typeButton: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fafaf9",
  },
  typeButtonActive: {
    borderColor: "#0f766e",
    backgroundColor: "#ecfdf5",
  },
  typeButtonText: {
    color: "#3f3f46",
    fontWeight: "700",
    textTransform: "capitalize",
  },
  typeButtonTextActive: {
    color: "#0f766e",
  },
  inlineFields: {
    flexDirection: "row",
    gap: 12,
  },
  inlineField: {
    flex: 1,
    gap: 6,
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
  },
  cameraIconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  cameraControls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 34,
    paddingHorizontal: 24,
    alignItems: "center",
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
  cameraControlDisabled: {
    opacity: 0.45,
  },
});
