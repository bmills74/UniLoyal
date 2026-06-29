import { Redirect, Stack, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AppLoader } from "@/src/components/app-loader";
import { AuthProvider, useAuth } from "@/src/hooks/use-auth";
import { PendingUploadsProvider } from "@/src/hooks/use-pending-uploads";

function RootNavigator() {
  const { initialized, session } = useAuth();
  const segments = useSegments();

  if (!initialized) {
    return <AppLoader label="Loading session..." />;
  }

  const inAuthGroup = segments[0] === "(auth)";

  if (!session && !inAuthGroup) {
    return <Redirect href="/(auth)/sign-in" />;
  }

  if (session && inAuthGroup) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen
        name="receipt/[id]"
        options={{ headerShown: true, title: "Receipt" }}
      />
      <Stack.Screen
        name="receipt/[id]/edit"
        options={{ headerShown: true, title: "Edit Receipt" }}
      />
      <Stack.Screen
        name="voucher/[id]"
        options={{ headerShown: true, title: "Voucher" }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <PendingUploadsProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </PendingUploadsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
