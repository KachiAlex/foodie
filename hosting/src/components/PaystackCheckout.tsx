import { useState, useRef } from "react";
import { Btn, Fee, Modal, Notice, Panel, useFmt } from "@/components/redesign/ui";
import { initiatePayment, verifyPayment } from "@/services/paymentApi";
import { Browser } from "@capacitor/browser";
import { isNative } from "@/lib/capacitor";

interface PaystackCheckoutProps {
  orderId: string;
  orderAmount: number;
  foodName: string;
  chefName?: string;
  foodCost?: number;
  deliveryFee?: number;
  platformFee?: number;
  escrowFee?: number;
  onClose: () => void;
  onSuccess: (reference: string) => void;
}

type Step = "confirm" | "redirecting" | "verifying" | "success" | "error";

export function PaystackCheckout({ orderId, orderAmount, foodName, chefName, foodCost, deliveryFee, platformFee, escrowFee, onClose, onSuccess }: PaystackCheckoutProps) {
  const fmt = useFmt();
  const [step, setStep] = useState<Step>("confirm");
  const [errorMsg, setErrorMsg] = useState("");
  const total = orderAmount;
  const stepRef = useRef<Step>(step);
  stepRef.current = step;

  const handlePay = async () => {
    setStep("redirecting");
    try {
      const { authorization_url, reference } = await initiatePayment(orderId);

      if (isNative()) {
        // Native: open Paystack in a Custom Tab / SFSafariViewController
        setStep("verifying");
        const onDone = async () => {
          try {
            const result = await verifyPayment(reference);
            if (result.status === "success" || result.status === "already_processed") {
              setStep("success");
              onSuccess(reference);
            } else {
              setErrorMsg("Payment was not completed. Please try again.");
              setStep("error");
            }
          } catch {
            setErrorMsg("Could not verify payment. Please contact support.");
            setStep("error");
          }
        };
        const listener = await Browser.addListener("browserFinished", async () => {
          await listener.remove();
          await onDone();
        });
        await Browser.open({ url: authorization_url });
        return;
      }

      // Open Paystack in a new tab
      const popup = window.open(authorization_url, "_blank", "width=600,height=700");

      // Poll for window close to trigger verification
      setStep("verifying");
      const pollInterval = setInterval(async () => {
        if (popup?.closed) {
          clearInterval(pollInterval);
          try {
            const result = await verifyPayment(reference);
            if (result.status === "success" || result.status === "already_processed") {
              setStep("success");
              onSuccess(reference);
            } else {
              setErrorMsg("Payment was not completed. Please try again.");
              setStep("error");
            }
          } catch {
            setErrorMsg("Could not verify payment. Please contact support.");
            setStep("error");
          }
        }
      }, 1500);

      // Timeout after 10 minutes
      setTimeout(() => {
        clearInterval(pollInterval);
        if (stepRef.current === "verifying") {
          setErrorMsg("Payment window timed out. If you paid, please contact support.");
          setStep("error");
        }
      }, 600_000);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to initiate payment.");
      setStep("error");
    }
  };

  return (
    <Modal
      open
      onClose={step === "redirecting" || step === "verifying" ? () => {} : onClose}
      title="Secure checkout"
      footer={
        step === "confirm" ? (
          <>
            <Btn v="outline" onClick={onClose}>
              Back
            </Btn>
            <Btn v="primary" icon="lock" onClick={handlePay}>
              Pay {fmt(total)}
            </Btn>
          </>
        ) : step === "success" ? (
          <Btn v="primary" onClick={onClose}>
            View order
          </Btn>
        ) : step === "error" ? (
          <>
            <Btn v="outline" onClick={onClose}>
              Close
            </Btn>
            <Btn v="primary" onClick={() => setStep("confirm")}>
              Try again
            </Btn>
          </>
        ) : undefined
      }
    >
      {step === "confirm" && (
        <>
          <Panel className="stack">
            <div>
              <strong>{foodName}</strong>
              {chefName ? <p>{chefName}</p> : null}
            </div>
            <div className="sep" />
            <div>
              {foodCost != null ? <Fee label="Food cost" value={fmt(foodCost)} /> : null}
              {deliveryFee != null && deliveryFee > 0 ? <Fee label="Delivery fee" value={fmt(deliveryFee)} /> : null}
              {platformFee != null && platformFee > 0 ? <Fee label="Platform fee (5% of food cost)" value={fmt(platformFee)} /> : null}
              {escrowFee != null && escrowFee > 0 ? <Fee label="Escrow fee (2% of food cost)" value={fmt(escrowFee)} /> : null}
              <Fee label="Total payable" value={fmt(total)} total />
            </div>
          </Panel>
          <Notice
            icon="lock"
            title="Protected payment"
            desc="Payment is held in escrow according to the marketplace's fulfilment and release policy."
          />
        </>
      )}
      {(step === "redirecting" || step === "verifying") && (
        <div className="empty">
          <div className="iconbox">
            <span className="icon" style={{ animation: "foodieBar 1s infinite alternate" }} />
          </div>
          <h3>{step === "redirecting" ? "Opening Paystack…" : "Verifying payment…"}</h3>
          <p>
            {step === "redirecting"
              ? "Complete your payment in the new window."
              : "We're confirming your transaction. If you've completed payment, close the Paystack tab and we'll verify automatically."}
          </p>
        </div>
      )}
      {step === "success" && (
        <div className="empty">
          <div className="iconbox" style={{ color: "var(--green)" }}>
            <svg viewBox="0 0 24 24" className="icon l"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <h3>Payment confirmed!</h3>
          <p>Your order is now active. The vendor will start cooking shortly.</p>
        </div>
      )}
      {step === "error" && <Notice amber icon="alert" title="Payment issue" desc={errorMsg} />}
    </Modal>
  );
}
