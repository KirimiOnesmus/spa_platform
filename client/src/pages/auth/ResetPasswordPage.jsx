import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { RiLockPasswordLine } from "react-icons/ri";
import { authApi } from "../../lib/api";
import Button from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormField";

const MIN_LENGTH = 12;

function describePasswordProblem(password) {
  if (password.length < MIN_LENGTH) return `Use at least ${MIN_LENGTH} characters.`;
  if (!/[a-z]/.test(password)) return "Include a lowercase letter.";
  if (!/[A-Z]/.test(password)) return "Include an uppercase letter.";
  if (!/\d/.test(password)) return "Include a number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "Include a special character.";
  return null;
}

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();

    const problem = describePasswordProblem(newPassword);
    if (problem) {
      setError(problem);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      await authApi.resetPassword({ token, newPassword, confirmPassword });
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.message ?? "Could not reset your password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center mb-4">
            <RiLockPasswordLine className="text-white text-2xl" />
          </div>
          <h1 className="text-xl font-bold text-white">Choose a new password</h1>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          {!token ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                This reset link is missing its token. Request a new link to continue.
              </p>
              <Link
                to="/forgot-password"
                className="block text-center text-sm text-indigo-400 hover:text-indigo-300"
              >
                Request a new reset link
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <FormField label="New password" required>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  autoFocus
                />
              </FormField>

              <FormField label="Confirm new password" required>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </FormField>

              <p className="text-xs text-slate-600">
                At least {MIN_LENGTH} characters with upper and lower case, a number and a
                special character.
              </p>

              {error && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
                  {error}
                </p>
              )}

              <Button type="submit" loading={submitting} className="w-full" size="lg">
                Set new password
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
