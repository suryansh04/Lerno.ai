import { Link, useLocation } from "react-router";

import AuthForm, { GoogleSignIn } from "@/components/auth/AuthForm";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthSwitch from "@/components/auth/AuthSwitch";
import EmailField from "@/components/auth/EmailField";
import { Message } from "@/components/auth/Field";
import PasswordField from "@/components/auth/PasswordField";
import { SURFACES } from "@/components/auth/shapes";
import SubmitButton from "@/components/auth/SubmitButton";
import useAuthForm from "@/hooks/useAuthForm";
import usePageTitle from "@/hooks/usePageTitle";
import { authMessage } from "@/lib/auth";
import { UNDERLINE } from "@/lib/styles";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

// On success the route gate moves the reader on to the app.
async function signIn(data: FormData) {
  const { error } = await supabase.auth.signInWithPassword({
    email: String(data.get("email")),
    password: String(data.get("password")),
  });
  if (error) return authMessage(error);
}

export default function Login() {
  usePageTitle("Sign in");
  const state = useLocation().state as { refused?: string | null; deleted?: boolean } | null;
  const { errors, failure, pending, clearError, submit } = useAuthForm(signIn);

  return (
    <AuthLayout shapes={SURFACES}>
      <AuthForm
        title={state?.deleted ? "Your account is deleted" : "Sign in to Lerno"}
        subtitle={
          state?.deleted
            ? "Your data will be removed in about 24 hours. After that, you can create a new account with the same email."
            : "Pick up your lessons where you left off."
        }
        onSubmit={submit}
      >
        <GoogleSignIn />
        <div className="flex flex-col gap-4">
          <EmailField error={errors.email} onChange={() => clearError("email")} />
          <PasswordField
            autoComplete="current-password"
            placeholder="Your password"
            error={errors.password}
            onChange={() => clearError("password")}
            action={
              <Link
                to="/forgot-password"
                className={cn("text-secondary-foreground hover:text-foreground tap relative text-sm", UNDERLINE)}
              >
                Forgot password?
              </Link>
            }
          />
        </div>

        <Message text={failure || (state?.refused ? authMessage({ code: state.refused }) : undefined)} error />
        <SubmitButton pending={pending}>{pending ? "Signing in…" : "Sign in"}</SubmitButton>

        <AuthSwitch prompt="Don't have an account?" label="Create account" to="/signup" />
      </AuthForm>
    </AuthLayout>
  );
}
