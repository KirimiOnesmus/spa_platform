import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { RiLockPasswordLine } from "react-icons/ri";
import { useSession } from "../../stores/session";
import { getHomeForRole } from "../../lib/auth";
import { describePasswordProblem } from "../../lib/passwordPolicy";
import Button from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { PasswordChecklist, PasswordField } from "../../components/ui/PasswordField";
import AuthScreen from "../../components/ui/AuthScreen";
import { FieldError } from "../../components/ui/States";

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
    <AuthScreen
      icon={RiLockPasswordLine}
      title="Change your password"
      lede={
        user?.mustChangePassword
          ? "Your account was created with a temporary password. Set a private password to continue."
          : "Choose a new password to keep your account secure."
      }
    >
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
        <FieldError message={error} />
        <Button type="submit" loading={saving} loadingText="Updating…" className="w-full" size="lg">
          Update password
        </Button>
      </form>
    </AuthScreen>
  );
}
