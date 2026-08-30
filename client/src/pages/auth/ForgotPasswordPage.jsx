import { useState } from "react";
import { Link } from "react-router-dom";
import { RiMailLockLine } from "react-icons/ri";
import { authApi } from "../../lib/api";
import Button from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormField";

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
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center mb-4">
            <RiMailLockLine className="text-white text-2xl" />
          </div>
          <h1 className="text-xl font-bold text-white">Reset your password</h1>
          <p className="text-sm text-slate-500 mt-1 text-center">
            We will email you a link to choose a new password.
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          {sent ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                If an account exists for <span className="font-medium text-white">{email}</span>,
                a reset link is on its way. The link expires shortly and can only be used once.
              </p>
              <Link
                to="/login"
                className="block text-center text-sm text-slate-500 hover:text-slate-300"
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

                {error && (
                  <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
                    {error}
                  </p>
                )}

                <Button type="submit" loading={submitting} className="w-full" size="lg">
                  Send reset link
                </Button>
              </form>

              <Link
                to="/login"
                className="block text-center mt-4 text-sm text-slate-500 hover:text-slate-300"
              >
                Back to sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
