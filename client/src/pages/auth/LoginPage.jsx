import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSession } from "../../stores/session";
import { postLoginPath } from "../../lib/auth";
import Button from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormField";
import { PasswordField } from "../../components/ui/PasswordField";
import ThemedLogo from "../../components/ui/ThemedLogo";
import AuthScreen from "../../components/ui/AuthScreen";
import { FieldError } from "../../components/ui/States";

export default function LoginPage() {
  const { login } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim()) {
      setError("Enter the email on your account.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (result?.mfaRequired) {
        navigate("/mfa", { replace: true, state: { from: location.state?.from } });
        return;
      }
      navigate(postLoginPath(result, fromPath), { replace: true });
    } catch (err) {
      setError(err.message ?? "Could not sign you in. Check your email and password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen
      title="Sign in"
      lede="Use your work email and password to open the management portal."
      mark={<ThemedLogo />}
      footer={
        <p className="text-sm text-center text-slate-600 mt-6">
          For authorized salon staff only.
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Email" required>
          <Input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </FormField>

        <FormField label="Password" required>
          <PasswordField
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="Your password"
          />
        </FormField>
        <div className="flex justify-end -mt-2">
          <Link
            to="/forgot-password"
            className="inline-flex min-h-11 items-center text-sm text-slate-500 hover:text-slate-300"
          >
            Forgot password?
          </Link>
        </div>

        <FieldError message={error} />

        <Button
          type="submit"
          loading={submitting}
          loadingText="Signing in…"
          className="w-full"
          size="lg"
        >
          Sign in
        </Button>
      </form>
    </AuthScreen>
  );
}
