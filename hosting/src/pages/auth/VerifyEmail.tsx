import { usePageMeta } from "../../hooks/usePageMeta";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Empty, TextLink } from "@/components/redesign/ui";
import { verifyEmail } from "@/services/authApi";

export function VerifyEmailPage() {
  usePageMeta("Verify Email");
  const [params] = useSearchParams();
  const [state, setState] = useState<"loading" | "ok" | "fail">("loading");

  useEffect(() => {
    const token = params.get("token");
    if (!token) {
      setState("fail");
      return;
    }
    verifyEmail(token)
      .then(() => setState("ok"))
      .catch(() => setState("fail"));
  }, [params]);

  return (
    <PublicShell>
      <div className="panel" style={{ maxWidth: 480, margin: "40px auto" }}>
        {state === "loading" ? (
          <Empty icon="mail" title="Verifying your email…" />
        ) : state === "ok" ? (
          <Empty
            icon="check"
            title="Email verified"
            desc="Your email address has been confirmed. You can continue using ChopVela."
          />
        ) : (
          <Empty
            icon="alert"
            title="Verification link invalid or expired"
            desc="Request a fresh verification link from your account settings, then try again."
          />
        )}
        <p className="tiny" style={{ textAlign: "center", marginTop: 12 }}>
          <TextLink to="/">Back to home</TextLink>
        </p>
      </div>
    </PublicShell>
  );
}
