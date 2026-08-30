import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { RiShieldLine, RiEyeLine, RiEyeOffLine } from "react-icons/ri";
import { useSession } from "../../stores/session";
import { getHomeForRole } from "../../lib/auth";
import Button from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormField";
import ThemeToggle from "../../components/ui/ThemeToggle";

export default function LoginPage() {
  const { login } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim()) {
      setError("Email is required.");
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (result?.mfaRequired) {
        navigate("/mfa", { replace: true });
        return;
      }
      navigate(
        result.mustChangePassword
          ? "/change-password"
          : getHomeForRole(result.role),
        { replace: true },
      );
    } catch (err) {
      setError(err.message ?? "Login failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4 relative">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-lg">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-indigo-500/20">
            <RiShieldLine className="text-[#fff] text-2xl" />
          </div>
          <h1 className="text-xl font-bold text-white">Management Portal</h1>
          <p className="text-sm text-slate-500 mt-1">Authorized staff only</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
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
              <div className="relative">
                <Input
                  type={showPw ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  aria-label={showPw ? "Hide password" : "Show password"}
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPw ? <RiEyeOffLine /> : <RiEyeLine />}
                </button>
              </div>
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
              Sign in
            </Button>
          </form>

          <div className="mt-5 pt-5 border-t border-slate-800 text-center">
            <Link
              to="/forgot-password"
              className="text-sm text-slate-500 hover:text-slate-300"
            >
              Forgot your password?
            </Link>
          </div>
        </div>

        <p className="text-xs text-center text-slate-700 mt-6">
          This portal is for authorized employees only.
        </p>
      </div>
    </div>
  );
}
