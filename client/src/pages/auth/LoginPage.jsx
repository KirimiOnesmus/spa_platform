import { useEffect, useState } from "react";
import Skeleton from "../../components/ui/Skeleton";
import { useNavigate } from "react-router-dom";
import {
  RiShieldLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLockLine,
} from "react-icons/ri";
import { useSession } from "../../stores/session";

// Dev-only quick-login helpers — matches the seeded accounts on the server
const DEMO_USERS = [
  {
    id: "u1",
    name: "Jane Kamau",
    email: "jane@royalbeautyhub.com",
    role: "OWNER",
  },
  {
    id: "u2",
    name: "Peter Mwangi",
    email: "peter@royalbeautyhub.com",
    role: "MANAGER",
  },
  {
    id: "u3",
    name: "Admin",
    email:
      import.meta.env.VITE_SEED_ADMIN_EMAIL ?? "admin@spaplatform.internal",
    role: "SYSTEM_ADMIN",
  },
  {
    id: "u4",
    name: "Ann Njeri",
    email: "ann@royalbeautyhub.com",
    role: "STAFF",
  },
  {
    id: "u5",
    name: "James Otieno",
    email: "james@royalbeautyhub.com",
    role: "DISPATCH",
  },
];
import { getHomeForRole, ROLES } from "../../lib/auth";
import Button from "../../components/ui/Button";
import { FormField, Input } from "../../components/ui/FormField";
import ThemeToggle from "../../components/ui/ThemeToggle";

const roleBadge = {
  [ROLES.SYSTEM_ADMIN]: "bg-rose-500/15 text-rose-400",
  [ROLES.OWNER]: "bg-indigo-500/15 text-indigo-400",
  [ROLES.MANAGER]: "bg-violet-500/15 text-violet-400",
  [ROLES.DISPATCH]: "bg-amber-500/15 text-amber-400",
  [ROLES.STAFF]: "bg-emerald-500/15 text-emerald-400",
};

export default function LoginPage() {
  const [loading, setLoading] = useState(true);
    const { login } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 400);
    return () => clearTimeout(t);
  }, []);
  if (loading)
    return (
      <div className="p-6 space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );

  // const [loading, setLoading] = useState(false);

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
    setLoading(true);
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
      setLoading(false);
    }
  }

  function quickLogin(demoUser) {
    setEmail(demoUser.email);
    setPassword("demo");
    setError("");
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
            <FormField
              label="Email"
              required
              error={!password && !email ? "" : undefined}
            >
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
              loading={loading}
              className="w-full"
              size="lg"
            >
              Sign in
            </Button>
          </form>

          <div className="mt-5 pt-5 border-t border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-600 mb-3 flex items-center gap-2">
              <RiLockLine /> Demo accounts (password: demo)
            </p>
            <div className="space-y-1.5">
              {DEMO_USERS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => quickLogin(u)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/50 transition-colors group"
                >
                  <div className="text-left min-w-0">
                    <p className="text-xs font-medium text-slate-300 group-hover:text-white truncate">
                      {u.name}
                    </p>
                    <p className="text-xs text-slate-600 truncate">{u.email}</p>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-md font-medium shrink-0 ml-2 ${roleBadge[u.role]}`}
                  >
                    {u.role.replace("_", " ")}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <p className="text-xs text-center text-slate-700 mt-6">
          This portal is for authorized employees only.
        </p>
      </div>
    </div>
  );
}
