import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { RiShieldKeyholeLine } from "react-icons/ri";
import { useSession } from "../../stores/session";
import { postLoginPath } from "../../lib/auth";
import Button from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormField";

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
      setError(err.message ?? "MFA verification failed.");
    } finally {
      setSubmitting(false);
    }
  }

  function backToLogin() {
    cancelMfa();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center mb-4">
            <RiShieldKeyholeLine className="text-white text-2xl" />
          </div>
          <h1 className="text-xl font-bold text-white">
            Two-factor authentication
          </h1>
          <p className="text-sm text-slate-500 mt-1 text-center">
            Enter the 6-digit code from your authenticator app.
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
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

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
                {error}
              </p>
            )}

            <Button
              type="submit"
              loading={submitting}
              className="w-full"
              size="lg"
            >
              Verify and continue
            </Button>
          </form>

          <button
            type="button"
            onClick={backToLogin}
            className="w-full mt-4 text-sm text-slate-500 hover:text-slate-300"
          >
            Back to sign in
          </button>
        </div>
      </div>
    </div>
  );
}
