import { usePageMeta } from "../../hooks/usePageMeta";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, Field, Notice, TextLink } from "@/components/redesign/ui";
import { useAuth } from "@/context/AuthContext";

export function SignInPage() {
  usePageMeta("Sign In");
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const user = await signIn({ email: email.trim(), password });
      navigate(`/dashboard/${user.role}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PublicShell>
      <div className="authwrap">
        <div className="food f4 authphoto">
          <div className="authquote">
            <h2>Good food brings us together.</h2>
            <p>Find a chef, request a meal or grow your home kitchen.</p>
          </div>
        </div>
        <div className="authform">
          <div>
            <h1>Welcome back</h1>
            <p style={{ marginTop: 8 }}>Sign in to access your ChopVela workspace.</p>
          </div>
          {error ? <Notice amber icon="alert" title="Sign in failed" desc={error} /> : null}
          <form className="stack" onSubmit={submit}>
            <Field label="Email address" type="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Field label="Password" type="password" placeholder="At least 8 characters" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            <div style={{ textAlign: "right" }}>
              <TextLink to="/auth/forgot-password">Forgot password?</TextLink>
            </div>
            <Btn v="primary" full type="submit" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </Btn>
          </form>
          <p className="tiny" style={{ textAlign: "center" }}>
            New to ChopVela? <TextLink to="/auth/sign-up">Create an account</TextLink>
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
