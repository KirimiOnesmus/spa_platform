import { useState } from "react";
import { Link } from "react-router-dom";
import { RiMailLockLine } from "react-icons/ri";
import { authApi } from "../../lib/api";
import Button from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormField";
import AuthScreen from "../../components/ui/AuthScreen";
import { FieldError } from "../../components/ui/States";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim()) {
      setError("Enter the email address on your account.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await authApi.requestPasswordReset(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message ?? "Could not send the reset link. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen
      icon={RiMailLockLine}
      title="Reset your password"
      lede="We will email you a link to choose a new password."
    >
      {sent ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-300">
            If an account exists for <span className="font-medium text-white">{email}</span>,
            a reset link is on its way. The link expires shortly and can only be used once.
          </p>
          <Link
            to="/login"
            className="inline-flex min-h-11 w-full items-center justify-center text-sm text-slate-500 hover:text-slate-300"
          >
            Back to sign in
          </Link>
        </div>
      ) : (
        <>
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField label="Email" required>
              <Input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoFocus
              />
            </FormField>
            <FieldError message={error} />
            <Button type="submit" loading={submitting} loadingText="Sending…" className="w-full" size="lg">
              Send reset link
            </Button>
          </form>
          <Link
            to="/login"
            className="inline-flex min-h-11 w-full items-center justify-center mt-2 text-sm text-slate-500 hover:text-slate-300"
          >
            Back to sign in
          </Link>
        </>
      )}
    </AuthScreen>
  );
}
