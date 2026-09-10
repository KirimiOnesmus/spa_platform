import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { RiShieldKeyholeLine } from "react-icons/ri";
import { useSession } from "../../stores/session";
import { postLoginPath } from "../../lib/auth";
import Button from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormField";
import AuthScreen from "../../components/ui/AuthScreen";
import { FieldError } from "../../components/ui/States";

export default function MfaPage() {
  const { mfaPending, verifyMfa, cancelMfa } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname;
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!mfaPending?.mfaPendingToken) navigate("/login", { replace: true });
  }, [mfaPending, navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const user = await verifyMfa(code);
      navigate(postLoginPath(user, fromPath), { replace: true });
    } catch (err) {
      setError(err.message ?? "That code did not work. Try a new one from your app.");
    } finally {
      setSubmitting(false);
    }
  }

  function backToLogin() {
    cancelMfa();
    navigate("/login", { replace: true });
  }

  return (
    <AuthScreen
      icon={RiShieldKeyholeLine}
      title="Two-factor authentication"
      lede="Enter the 6-digit code from your authenticator app."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField label="Authentication code" required>
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            autoFocus
          />
        </FormField>
        <FieldError message={error} />
        <Button
          type="submit"
          loading={submitting}
          loadingText="Verifying…"
          className="w-full"
          size="lg"
        >
          Verify and continue
        </Button>
      </form>
      <button
        type="button"
        onClick={backToLogin}
        className="mt-2 inline-flex min-h-11 w-full items-center justify-center text-sm text-slate-500 hover:text-slate-300"
      >
        Back to sign in
      </button>
    </AuthScreen>
  );
}
