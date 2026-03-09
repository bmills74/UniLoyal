import { Link } from "expo-router";

import { AuthForm } from "@/src/components/auth-form";
import { ScreenContainer } from "@/src/components/screen-container";
import { useAuth } from "@/src/hooks/use-auth";

export default function SignInScreen() {
  const { signIn } = useAuth();

  return (
    <ScreenContainer>
      <AuthForm
        title="Sign In"
        description="Access your private receipt repository."
        submitLabel="Sign In"
        onSubmit={signIn}
        footer={<Link href="/(auth)/sign-up">Create an account</Link>}
      />
    </ScreenContainer>
  );
}
