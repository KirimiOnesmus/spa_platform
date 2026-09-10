import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { RiLockPasswordLine } from "react-icons/ri";
import { authApi } from "../../lib/api";
import { describePasswordProblem } from "../../lib/passwordPolicy";
import Button from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { PasswordChecklist, PasswordField } from "../../components/ui/PasswordField";
import AuthScreen from "../../components/ui/AuthScreen";
import { FieldError } from "../../components/ui/States";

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
    <AuthScreen icon={RiLockPasswordLine} title="Choose a new password">
      {!token ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-300">
            This reset link is missing its token. Request a new link to continue.
          </p>
          <Link
            to="/forgot-password"
            className="inline-flex min-h-11 w-full items-center justify-center text-sm text-indigo-400 hover:text-indigo-300"
          >
            Request a new reset link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="New password" required>
            <PasswordField
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              autoFocus
            />
            <PasswordChecklist password={newPassword} />
          </FormField>
          <FormField label="Confirm new password" required>
            <PasswordField
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </FormField>
          <FieldError message={error} />
          <Button type="submit" loading={submitting} loadingText="Saving…" className="w-full" size="lg">
            Set new password
          </Button>
        </form>
      )}
    </AuthScreen>
  );
}
