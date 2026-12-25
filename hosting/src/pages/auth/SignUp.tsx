import { usePageMeta } from "../../hooks/usePageMeta";
import type { ChangeEvent, FormEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, Field, Notice, TextLink } from "@/components/redesign/ui";
import { useAuth } from "@/context/AuthContext";
import { type Role } from "@/context/RoleContext";
import { useToast } from "@/context/ToastContext";
import { uploadVendorDocument } from "@/services/vendorApi";

type VendorRequirementFields = {
  kitchenName: string;
  streetAddress: string;
  city: string;
  state: string;
  landmark: string;
  kitchenMedia: File[];
  idCardCapture: File | null;
  utilityBill: File | null;
};

const initialVendorState: VendorRequirementFields = {
  kitchenName: "",
  streetAddress: "",
  city: "Lagos",
  state: "Lagos",
  landmark: "",
  kitchenMedia: [],
  idCardCapture: null,
  utilityBill: null,
};

const MAX_FILE_MB = 7;

function validateVendorRequirements(details: VendorRequirementFields) {
  if (!details.kitchenName.trim()) return "Enter your kitchen or business name.";
  if (!details.streetAddress.trim()) return "Vendors must provide a house number and street.";
  if (!details.city.trim()) return "Vendors must provide a city.";
  if (!details.state.trim()) return "Vendors must provide a state.";
  if (!details.landmark.trim()) return "Add a landmark so riders can find your kitchen.";
  if (details.kitchenMedia.length === 0) return "Upload at least one kitchen image or video.";
  if (details.kitchenMedia.length > 6) return "Choose no more than six kitchen media files.";
  if (!details.idCardCapture) return "Attach your government-issued ID to continue.";
  if (!details.utilityBill) return "Attach a recent utility bill for address verification.";
  const oversized = [...details.kitchenMedia, details.idCardCapture, details.utilityBill].find(
    (f) => f && f.size > MAX_FILE_MB * 1024 * 1024
  );
  if (oversized) return `"${oversized!.name}" is larger than ${MAX_FILE_MB}MB. Compress or choose a smaller file.`;
  return null;
}

export function SignUpPage() {
  usePageMeta("Create an Account", "Join ChopVela - order authentic home-cooked meals or sell your dishes as a verified home chef.");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRole = (params.get("role") as Role | null) ?? "buyer";
  const { signUp, user } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: initialRole });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vendorDetails, setVendorDetails] = useState<VendorRequirementFields>(initialVendorState);
  const skipAutoRedirect = useRef(false);

  useEffect(() => {
    if (user && !skipAutoRedirect.current) {
      navigate(`/dashboard/${user.role}`, { replace: true });
    }
  }, [navigate, user]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      let vendorVerification;
      if (form.role === "vendor") {
        const vendorError = validateVendorRequirements(vendorDetails);
        if (vendorError) throw new Error(vendorError);
        vendorVerification = {
          streetAddress: vendorDetails.streetAddress.trim(),
          city: vendorDetails.city.trim(),
          state: vendorDetails.state.trim(),
          landmark: vendorDetails.landmark.trim(),
          kitchenName: vendorDetails.kitchenName.trim(),
          kitchenMediaCount: vendorDetails.kitchenMedia.length,
          idCardProvided: Boolean(vendorDetails.idCardCapture),
          utilityBillProvided: Boolean(vendorDetails.utilityBill),
        } as const;
      }

      skipAutoRedirect.current = true;
      const registered = await signUp({ ...form, vendorVerification });

      if (registered.role === "vendor") {
        const uploads: Promise<unknown>[] = [];
        vendorDetails.kitchenMedia.forEach((file, index) => {
          uploads.push(uploadVendorDocument(`kitchen_media_${index + 1}`, file));
        });
        if (vendorDetails.idCardCapture) {
          uploads.push(uploadVendorDocument("id_card", vendorDetails.idCardCapture));
        }
        if (vendorDetails.utilityBill) {
          uploads.push(uploadVendorDocument("utility_bill", vendorDetails.utilityBill));
        }
        try {
          await Promise.all(uploads);
          showToast("Verification documents uploaded successfully.");
        } catch (uploadErr) {
          showToast(
            uploadErr instanceof Error
              ? uploadErr.message
              : "Some verification documents could not be uploaded. You can retry from your vendor dashboard."
          );
        }
      }

      showToast(
        registered.emailVerified === false
          ? "Welcome aboard! Check your inbox to verify your email address."
          : `Welcome aboard! Redirecting to your ${registered.role} hub.`
      );
      navigate(`/dashboard/${registered.role}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign up");
    } finally {
      setLoading(false);
    }
  }

  const handleVendorTextChange = (field: keyof VendorRequirementFields) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      setVendorDetails((prev) => ({ ...prev, [field]: event.target.value }));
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
            <h1>Create your account</h1>
            <p style={{ marginTop: 8 }}>Join ChopVela as a buyer or home chef.</p>
          </div>
          {error ? <Notice amber icon="alert" title="Couldn't create account" desc={error} /> : null}
          <form className="stack" onSubmit={handleSubmit}>
            <div className="field">
              <label>Account type</label>
              <div className="rolecards">
                {(
                  [
                    { value: "buyer", title: "Find & order food", sub: "buyer" },
                    { value: "vendor", title: "Run my kitchen", sub: "vendor" },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    className={`rolecard ${form.role === r.value ? "active" : ""}`}
                    onClick={() => setForm((f) => ({ ...f, role: r.value }))}
                  >
                    <strong>{r.title}</strong>
                    <span>{r.sub}</span>
                  </button>
                ))}
              </div>
            </div>
            <Field label="Full name" placeholder="Your name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Field label="Email address" type="email" placeholder="you@example.com" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Field label="Password" type="password" placeholder="At least 8 characters" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />

            {form.role === "vendor" ? (
              <>
                <Notice amber icon="shield" title="Kitchen verification required" desc="Complete your kitchen and identity information below." />
                <Field label="Kitchen name" placeholder="Your business name" value={vendorDetails.kitchenName} onChange={handleVendorTextChange("kitchenName")} />
                <Field label="Street address" placeholder="Kitchen address" value={vendorDetails.streetAddress} onChange={handleVendorTextChange("streetAddress")} />
                <div className="grid g2">
                  <Field label="City" placeholder="Lagos" value={vendorDetails.city} onChange={handleVendorTextChange("city")} />
                  <Field label="State" placeholder="Lagos" value={vendorDetails.state} onChange={handleVendorTextChange("state")} />
                </div>
                <Field label="Landmark" placeholder="Nearby landmark" value={vendorDetails.landmark} onChange={handleVendorTextChange("landmark")} />
                <div className="field">
                  <label htmlFor="kycphotos">Kitchen photographs (up to 6 files)</label>
                  <input
                    id="kycphotos"
                    className="input"
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    onChange={(e) => setVendorDetails((prev) => ({ ...prev, kitchenMedia: Array.from(e.target.files ?? []) }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="kycid">Identity document</label>
                  <input
                    id="kycid"
                    className="input"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setVendorDetails((prev) => ({ ...prev, idCardCapture: e.target.files?.[0] ?? null }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="kycbill">Utility bill / proof of address</label>
                  <input
                    id="kycbill"
                    className="input"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => setVendorDetails((prev) => ({ ...prev, utilityBill: e.target.files?.[0] ?? null }))}
                  />
                </div>
                <Notice icon="lock" title="Private verification" desc="Documents are uploaded securely for review only." />
              </>
            ) : null}

            <Btn v="primary" full type="submit" disabled={loading}>
              {loading ? "Creating account…" : "Continue"}
            </Btn>
          </form>
          <p className="tiny" style={{ textAlign: "center" }}>
            Already have an account? <TextLink to="/auth/sign-in">Sign in</TextLink>
          </p>
        </div>
      </div>
    </PublicShell>
  );
}
