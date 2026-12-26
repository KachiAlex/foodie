import { usePageMeta } from "../../hooks/usePageMeta";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, Field, Notice, TextLink } from "@/components/redesign/ui";
import { resetPassword } from "@/services/authApi";
import { useToast } from "@/context/ToastContext";

export function ResetPasswordPage() {
  usePageMeta("Reset Password");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { showToast } = useToast();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await resetPassword(token, password);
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
            <h1>Choose a new password</h1>
            <p style={{ marginTop: 8 }}>Enter your new password below.</p>
          </div>
          {error ? <Notice amber icon="alert" title="Reset failed" desc={error} /> : null}
          {token ? (
            <form className="stack" onSubmit={submit}>
              <Field label="New password" type="password" placeholder="Minimum 8 characters" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
              <Field label="Confirm password" type="password" placeholder="Repeat password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              <Btn v="primary" full type="submit" disabled={loading}>
                {loading ? "Updating…" : "Reset password"}
              </Btn>
            </form>
          ) : (
            <Notice amber icon="alert" title="Missing reset token" desc="This link is invalid. Request a fresh password reset link." />
          )}
          <p className="tiny" style={{ textAlign: "center" }}>
            <TextLink to="/auth/sign-in">Back to sign in</TextLink>
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
