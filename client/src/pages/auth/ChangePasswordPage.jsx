import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { RiLockPasswordLine } from "react-icons/ri";
import { useSession } from "../../stores/session";
import { getHomeForRole } from "../../lib/auth";
import { describePasswordProblem } from "../../lib/passwordPolicy";
import Button from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { PasswordChecklist, PasswordField } from "../../components/ui/PasswordField";

export default function ChangePasswordPage() {
  const { user, changePassword } = useSession();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const problem = describePasswordProblem(newPassword);
    if (problem) return setError(problem);
    if (newPassword !== confirmPassword)
      return setError("New passwords do not match.");
    if (newPassword === currentPassword)
      return setError("Choose a password different from the temporary password.");

    setError("");
    setSaving(true);
    try {
      const nextUser = await changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      navigate(getHomeForRole(nextUser.role), { replace: true });
    } catch (err) {
      setError(err.message ?? "Unable to change password.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center mb-4">
            <RiLockPasswordLine className="text-white text-2xl" />
          </div>
          <h1 className="text-xl font-bold text-white">Change your password</h1>
          <p className="text-sm text-slate-500 mt-1 text-center">
            {user?.mustChangePassword
              ? "Your account was created with a temporary password. Set a private password to continue."
              : "Choose a new password to keep your account secure."}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <form onSubmit={submit} className="space-y-4">
            <FormField label="Temporary password" required>
              <PasswordField
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </FormField>
            <FormField label="New password" required>
              <PasswordField
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
              <PasswordChecklist password={newPassword} />
            </FormField>
            <FormField label="Confirm new password" required>
              <PasswordField
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </FormField>

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
                {error}
              </p>
            )}

            <Button type="submit" loading={saving} className="w-full" size="lg">
              Update password
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
