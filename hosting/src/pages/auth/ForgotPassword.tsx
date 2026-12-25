import { usePageMeta } from "../../hooks/usePageMeta";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, Field, Notice, TextLink } from "@/components/redesign/ui";
import { requestPasswordReset, resetPassword } from "@/services/authApi";
import { useToast } from "@/context/ToastContext";

export function ForgotPasswordPage() {
  usePageMeta("Reset Password");
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [step, setStep] = useState<"request" | "reset">("request");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitRequest = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await requestPasswordReset(email.trim());
      showToast("Reset link sent — check your email for the token.");
      setStep("reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request a reset link");
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await resetPassword(token.trim(), password);
      showToast("Password updated — sign in with your new password.");
      navigate("/auth/sign-in");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password");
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
            <h1>Reset password</h1>
            <p style={{ marginTop: 8 }}>
              {step === "request"
                ? "Enter your email to request a reset link."
                : "Enter the token from your email and choose a new password."}
            </p>
          </div>
          {error ? <Notice amber icon="alert" title="Reset failed" desc={error} /> : null}
          {step === "request" ? (
            <form className="stack" onSubmit={submitRequest}>
              <Field label="Email address" type="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
              <Btn v="primary" full type="submit" disabled={loading}>
                {loading ? "Sending…" : "Send reset link"}
              </Btn>
            </form>
          ) : (
            <form className="stack" onSubmit={submitReset}>
              <Field label="Reset token" placeholder="Enter token" required value={token} onChange={(e) => setToken(e.target.value)} />
              <Field label="New password" type="password" placeholder="Minimum 8 characters" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
              <Field label="Confirm password" type="password" placeholder="Repeat password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              <Btn v="primary" full type="submit" disabled={loading}>
                {loading ? "Updating…" : "Reset password"}
              </Btn>
            </form>
          )}
          <p className="tiny" style={{ textAlign: "center" }}>
            <TextLink to="/auth/sign-in">Back to sign in</TextLink>
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
