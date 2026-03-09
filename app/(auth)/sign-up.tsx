import { Link } from "expo-router";

import { AuthForm } from "@/src/components/auth-form";
import { ScreenContainer } from "@/src/components/screen-container";
import { useAuth } from "@/src/hooks/use-auth";

export default function SignUpScreen() {
  const { signUp } = useAuth();

  return (
    <ScreenContainer>
      <AuthForm
        title="Create Account"
        description="Create a private account for secure receipt storage."
        submitLabel="Create Account"
        onSubmit={signUp}
        footer={<Link href="/(auth)/sign-in">Already have an account?</Link>}
      />
    </ScreenContainer>
  );
}
