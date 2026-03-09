import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

export function AppLoader({ label }: { label: string }) {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#0f766e" />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#f5f5f4",
  },
  label: {
    fontSize: 16,
    color: "#3f3f46",
  },
});
