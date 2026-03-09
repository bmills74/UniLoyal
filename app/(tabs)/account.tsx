import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { ScreenContainer } from "@/src/components/screen-container";
import { useAuth } from "@/src/hooks/use-auth";

export default function AccountScreen() {
  const { user, signOut } = useAuth();

  return (
    <ScreenContainer>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>Account</Text>
        <Text style={styles.email}>{user?.email ?? "Unknown user"}</Text>
        <Text style={styles.copy}>
          Receipts are private and scoped to your account.
        </Text>
        <TouchableOpacity style={styles.button} onPress={() => void signOut()}>
          <Text style={styles.buttonText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 20,
    padding: 24,
    backgroundColor: "#ffffff",
    gap: 12,
  },
  eyebrow: {
    fontSize: 12,
    textTransform: "uppercase",
    color: "#0f766e",
    fontWeight: "700",
    letterSpacing: 1,
  },
  email: {
    fontSize: 22,
    fontWeight: "700",
    color: "#18181b",
  },
  copy: {
    fontSize: 16,
    lineHeight: 22,
    color: "#3f3f46",
  },
  button: {
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: "#18181b",
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
});
