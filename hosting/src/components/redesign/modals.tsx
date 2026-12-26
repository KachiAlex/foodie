import { useEffect, useMemo, useState } from "react";
import {
  Avatar,
  Btn,
  Empty,
  Fee,
  Field,
  Food,
  Ic,
  Modal,
  Notice,
  Panel,
  Pill,
  SelectField,
  Status,
  Stepper,
  TextArea,
  Timeline,
  useFmt,
} from "@/components/redesign/ui";
import { imgFor as cardImgFor } from "@/components/redesign/cards";
import { useApp } from "@/context/AppContext";
import { useToast } from "@/context/ToastContext";
import type { MarketRequest } from "@/services/marketApi";
import { getBidRecommendation, type BidRecommendation } from "@/services/bidPricingApi";
import { createOffer } from "@/services/communityApi";

const CATEGORIES = ["Rice & grains", "Soups & swallows", "Grills", "Snacks & bites", "Other"] as const;
const PORTION_TYPES = ["Tray", "Pot", "Portion"] as const;
const UNITS = ["Servings", "Trays", "Pots", "Bowls", "Packs"] as const;

/* ── New request wizard ────────────────────────────────────────────────── */

interface RequestDraft {
  title: string;
  cat: string;
  loc: string;
  date: string;
  time: string;
  note: string;
  portion: (typeof PORTION_TYPES)[number];
  unit: (typeof UNITS)[number];
  qty: number;
  min: number;
  max: number;
}

export function NewRequestModal({ onClose, onCreated }: { onClose: () => void; onCreated?: () => void }) {
  const { addRequest } = useApp();
  const { showToast } = useToast();
  const fmt = useFmt();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const now = new Date();
  const [form, setForm] = useState<RequestDraft>({
    title: "",
    cat: "Rice & grains",
    loc: "",
    date: now.toISOString().split("T")[0],
    time: `${String(now.getHours() + 2).padStart(2, "0")}:00`,
    note: "",
    portion: "Tray",
    unit: "Servings",
    qty: 4,
    min: 20000,
    max: 30000,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const up = (patch: Partial<RequestDraft>) => setForm((f) => ({ ...f, ...patch }));

  const next = async () => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (!form.title.trim()) e.title = "Enter what you'd like to eat";
      if (!form.loc.trim()) e.loc = "Enter a delivery address";
      if (!form.date) e.date = "Choose a delivery date";
      if (!form.time) e.time = "Choose a delivery time";
    }
    if (step === 1) {
      if (form.qty <= 0) e.qty = "Enter a valid quantity";
      if (form.min <= 0) e.min = "Enter a minimum budget";
      if (form.max < form.min) e.max = "Maximum must be at least the minimum";
    }
    setErrors(e);
    if (Object.keys(e).length) return;
    if (step < 2) return setStep(step + 1);
    setSubmitting(true);
    try {
      await addRequest({
        title: form.title.trim(),
        cuisine: form.cat,
        portionType: form.portion,
        uom: form.unit,
        servings: form.qty,
        budget: form.max,
        budgetMin: form.min,
        deliveryDate: form.date,
        deliveryTime: form.time,
        deliveryAddress: form.loc.trim(),
        instructions: form.note.trim(),
      });
      onCreated?.();
      onClose();
    } catch {
      showToast("Could not publish your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="New meal request"
      footer={
        <>
          {step > 0 ? (
            <Btn v="outline" onClick={() => setStep(step - 1)} disabled={submitting}>
              Back
            </Btn>
          ) : null}
          <Btn v="primary" onClick={next} disabled={submitting} icon={step === 2 ? "check" : "arrow"}>
            {step === 2 ? (submitting ? "Publishing…" : "Publish request") : "Continue"}
          </Btn>
        </>
      }
    >
      <Stepper labels={["Meal details", "Portion & budget", "Review"]} step={step} />
      {step === 0 && (
        <>
          <Field
            label="What would you like to eat?"
            placeholder="e.g. Jollof rice for a family dinner"
            value={form.title}
            onChange={(e) => up({ title: e.target.value })}
          />
          {errors.title ? <p className="tiny" style={{ color: "var(--red)" }}>{errors.title}</p> : null}
          <SelectField label="Cuisine / category" options={CATEGORIES} value={form.cat} onChange={(e) => up({ cat: e.target.value })} />
          <Field
            label="Delivery address"
            placeholder="Street, neighbourhood, city"
            value={form.loc}
            onChange={(e) => up({ loc: e.target.value })}
          />
          {errors.loc ? <p className="tiny" style={{ color: "var(--red)" }}>{errors.loc}</p> : null}
          <div className="grid g2">
            <Field label="Delivery date" type="date" value={form.date} onChange={(e) => up({ date: e.target.value })} />
            <Field label="Delivery time" type="time" value={form.time} onChange={(e) => up({ time: e.target.value })} />
          </div>
          <TextArea
            label="Special instructions"
            placeholder="Allergies, spice level, packaging..."
            value={form.note}
            onChange={(e) => up({ note: e.target.value })}
          />
        </>
      )}
      {step === 1 && (
        <>
          <SelectField label="Portion type" options={PORTION_TYPES} value={form.portion} onChange={(e) => up({ portion: e.target.value as RequestDraft["portion"] })} />
          <SelectField label="Unit of measure" options={UNITS} value={form.unit} onChange={(e) => up({ unit: e.target.value as RequestDraft["unit"] })} />
          <Field label="Quantity / servings" type="number" min={1} value={form.qty} onChange={(e) => up({ qty: Number(e.target.value) })} />
          {errors.qty ? <p className="tiny" style={{ color: "var(--red)" }}>{errors.qty}</p> : null}
          <div className="grid g2">
            <Field label={`Minimum budget`} type="number" min={1} value={form.min} onChange={(e) => up({ min: Number(e.target.value) })} />
            <Field label="Maximum budget" type="number" min={1} value={form.max} onChange={(e) => up({ max: Number(e.target.value) })} />
          </div>
          {errors.min || errors.max ? <p className="tiny" style={{ color: "var(--red)" }}>{errors.min || errors.max}</p> : null}
          <Notice icon="requests" title="This is a proposed budget" desc="Chefs can send their own price and delivery arrangements." />
        </>
      )}
      {step === 2 && (
        <>
          <Panel className="stack">
            <h3>{form.title}</h3>
            <p>
              {form.cat} · {form.qty} {form.unit.toLowerCase()}
            </p>
            <p>
              {form.loc} · {form.date} {form.time}
            </p>
            <strong className="price" style={{ fontSize: 24 }}>
              {fmt(form.min)} – {fmt(form.max)}
            </strong>
            <p>{form.note || "No additional instructions"}</p>
          </Panel>
          <Notice
            icon="shield"
            title="What happens next?"
            desc="Chefs can review your request and submit proposals. You select a proposal before payment."
          />
        </>
      )}
    </Modal>
  );
}

/* ── Request details ───────────────────────────────────────────────────── */

export interface RequestView {
  id: string;
  name: string;
  loc: string;
  date: string;
  qty: string;
  min: number;
  max: number;
  note?: string | null;
  state: string;
  bidCount: number;
}

export function RequestDetailsModal({
  r,
  onClose,
  primaryLabel,
  onPrimary,
}: {
  r: RequestView;
  onClose: () => void;
  primaryLabel?: string;
  onPrimary?: () => void;
}) {
  const fmt = useFmt();
  return (
    <Modal
      open
      onClose={onClose}
      title={r.name}
      footer={
        <>
          <Btn v="outline" onClick={onClose}>
            Close
          </Btn>
          {onPrimary ? (
            <Btn v="primary" onClick={onPrimary}>
              {primaryLabel}
            </Btn>
          ) : null}
        </>
      }
    >
      <div className="row between">
        <Status s={r.state} />
        <span className="tiny">#{r.id.slice(0, 8)}</span>
      </div>
      <div className="stack">
        <div className="row">
          <Ic n="pin" />
          {r.loc}
        </div>
        <div className="row">
          <Ic n="clock" />
          {r.date}
        </div>
        <div className="row">
          <Ic n="people" />
          {r.qty}
        </div>
        <div className="price" style={{ fontSize: 24 }}>
          {fmt(r.min)} – {fmt(r.max)}
        </div>
        {r.note ? <p>{r.note}</p> : null}
      </div>
      <Notice icon="requests" title="Proposal activity" desc={`${r.bidCount} chef proposal${r.bidCount === 1 ? "" : "s"} received.`} />
    </Modal>
  );
}

/* ── Shared proposal (bid) editor ──────────────────────────────────────── */

export function BidEditorModal({
  request,
  existing,
  onClose,
  onSave,
}: {
  request: MarketRequest;
  existing?: {
    bidAmount: number;
    prepTimeMinutes: number;
    estimatedDeliveryTime?: string;
    message?: string | null;
  } | null;
  onClose: () => void;
  onSave: (values: { bidAmount: number; prepTimeMinutes: number; estimatedDeliveryTime: string; message: string }) => Promise<void>;
}) {
  const fmt = useFmt();
  const { showToast } = useToast();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [amount, setAmount] = useState(existing ? Number(existing.bidAmount) : Math.round((request.budgetMin + request.budgetMax) / 2));
  const [prep, setPrep] = useState(existing ? `${existing.prepTimeMinutes} min` : "90 min");
  const [eta, setEta] = useState(existing?.estimatedDeliveryTime ?? "Before requested delivery time");
  const [note, setNote] = useState(existing?.message ?? "");
  const [rec, setRec] = useState<BidRecommendation | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    getBidRecommendation(request.id)
      .then(setRec)
      .catch(() => setRec(null));
  }, [request.id]);

  const next = async () => {
    const e: Record<string, string> = {};
    const prepMinutes = Number(String(prep).replace(/[^0-9]/g, ""));
    if (amount <= 0) e.amount = "Enter a valid price";
    if (!prep.trim() || prepMinutes <= 0) e.prep = "Enter a preparation time";
    if (!eta.trim()) e.eta = "Enter a delivery estimate";
    setErrors(e);
    if (Object.keys(e).length) return;
    if (step === 0) return setStep(1);
    setSubmitting(true);
    try {
      await onSave({ bidAmount: amount, prepTimeMinutes: prepMinutes, estimatedDeliveryTime: eta, message: note });
      onClose();
    } catch {
      showToast("Could not save your proposal. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={existing ? "Edit proposal" : "Submit proposal"}
      footer={
        <>
          {step > 0 ? (
            <Btn v="outline" onClick={() => setStep(0)} disabled={submitting}>
              Back
            </Btn>
          ) : null}
          <Btn v="primary" onClick={next} disabled={submitting} icon={step === 1 ? "check" : "arrow"}>
            {step === 1 ? (submitting ? "Submitting…" : "Submit proposal") : "Review proposal"}
          </Btn>
        </>
      }
    >
      <Stepper labels={["Proposal", "Review"]} step={step} />
      {step === 0 && (
        <>
          <Panel>
            <h3>{request.foodName}</h3>
            <p>
              {request.quantity} {request.unit} · {request.deliveryAddress}
            </p>
            <strong>
              {fmt(request.budgetMin)} – {fmt(request.budgetMax)}
            </strong>
          </Panel>
          <Field label="Proposal amount" type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
          {errors.amount ? <p className="tiny" style={{ color: "var(--red)" }}>{errors.amount}</p> : null}
          {rec ? (
            <div className="notice">
              <Ic n="spark" />
              <div className="grow">
                <strong>Pricing suggestion — {rec.confidence} confidence</strong>
                <p>
                  Suggested {fmt(rec.suggestedBid)} · minimum profitable {fmt(rec.minProfitableBid)}
                  {rec.bidCount > 0 ? ` · average winning ${fmt(rec.averageWinningBid)} across ${rec.bidCount} bids` : ""}.
                  Review your ingredient, labour and delivery costs.
                </p>
              </div>
              <Btn v="outline" sm onClick={() => setAmount(rec.suggestedBid)}>
                Use price
              </Btn>
            </div>
          ) : null}
          <div className="grid g2">
            <Field label="Preparation time" placeholder="e.g. 90 min" value={prep} onChange={(e) => setPrep(e.target.value)} />
            <Field label="Delivery estimate" placeholder="e.g. 1:45 PM" value={eta} onChange={(e) => setEta(e.target.value)} />
          </div>
          {errors.prep || errors.eta ? <p className="tiny" style={{ color: "var(--red)" }}>{errors.prep || errors.eta}</p> : null}
          <TextArea label="Kitchen notes" placeholder="What is included?" value={note} onChange={(e) => setNote(e.target.value)} />
        </>
      )}
      {step === 1 && (
        <>
          <Panel className="stack">
            <h3>{request.foodName}</h3>
            <div className="price" style={{ fontSize: 27 }}>
              {fmt(amount)}
            </div>
            <p>
              Preparation: {prep} · Delivery: {eta}
            </p>
            {note ? <p>{note}</p> : null}
          </Panel>
          <Notice
            icon="shield"
            title="Proposal submission"
            desc="Payment and order creation happen only if the buyer accepts your proposal."
          />
        </>
      )}
    </Modal>
  );
}

/* ── Compare proposals ─────────────────────────────────────────────────── */

export interface ProposalOption {
  id: string;
  chefName: string;
  verified?: boolean;
  rating?: number;
  loc?: string;
  price: number;
  prep?: string;
  eta?: string;
  note?: string | null;
  status?: string;
  delivery?: { offers: boolean; fee: number | null; note: string | null };
  raw?: unknown;
}

export function CompareBidsModal({
  requestName,
  requestMeta,
  requestState,
  bids,
  onAccept,
  onCounter,
  onDecline,
  onClose,
}: {
  requestName: string;
  requestMeta: string;
  requestState: string;
  bids: ProposalOption[];
  onAccept: (bid: ProposalOption, deliveryMethod: "pickup" | "vendor_delivery") => void;
  onCounter: (bid: ProposalOption) => void;
  onDecline: (bid: ProposalOption) => void;
  onClose: () => void;
}) {
  const fmt = useFmt();
  const sorted = useMemo(() => [...bids].sort((a, b) => a.price - b.price), [bids]);
  const collecting = /collecting|open|bidding/i.test(requestState);
  const [choosing, setChoosing] = useState<ProposalOption | null>(null);
  const [method, setMethod] = useState<"pickup" | "vendor_delivery">("pickup");
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title="Compare chef proposals"
      footer={
        <Btn v="outline" onClick={onClose}>
          Close
        </Btn>
      }
    >
      <div className="row between">
        <div>
          <h3>{requestName}</h3>
          <p>{requestMeta}</p>
        </div>
        <Status s={requestState} />
      </div>
      <Notice
        icon="shield"
        title="Choose based on the full proposal"
        desc="Compare price, preparation time, notes and kitchen details. Lowest price is not a guarantee of quality."
      />
      {sorted.length === 0 ? (
        <Empty icon="requests" title="No proposals yet" desc="Your request is collecting proposals." />
      ) : (
        <div className="bidcompare">
          {sorted.map((bid, n) => (
            <article key={bid.id} className={`bidoption ${n === 0 ? "recommended" : ""}`}>
              <div className="row between">
                <Pill label={bid.status ?? (n === 0 ? "Lowest price" : "Proposal")} color={n === 0 ? "green" : ""} />
              </div>
              <div className="row">
                <Avatar name={bid.chefName} sm />
                <strong>{bid.chefName}</strong>
              </div>
              {bid.verified ? <Pill label="Verified kitchen" color="green" /> : null}
              {bid.rating || bid.loc ? (
                <p>
                  {bid.rating ? `★ ${bid.rating}` : ""}
                  {bid.rating && bid.loc ? " · " : ""}
                  {bid.loc ?? ""}
                </p>
              ) : null}
              <div className="price">{fmt(bid.price)}</div>
              <div className="tiny">
                <Ic n="clock" c="s" /> Prep: {bid.prep ?? "—"}
                <br />
                Delivery: {bid.eta ?? "—"}
              </div>
              {bid.note ? <p>{bid.note}</p> : null}
              {bid.delivery ? (
                <p className="tiny">
                  <Ic n="check" c="s" />{" "}
                  {bid.delivery.offers
                    ? `Vendor delivers${bid.delivery.fee != null ? ` — ${fmt(bid.delivery.fee)}` : ""}${bid.delivery.note ? ` (${bid.delivery.note})` : ""}`
                    : "Pickup from kitchen"}
                </p>
              ) : null}
              {collecting && bid.status !== "Rejected" && bid.status !== "rejected" ? (
                <>
                  <Btn
                    v="primary"
                    sm
                    full
                    onClick={() => {
                      if (bid.delivery?.offers) {
                        setChoosing(bid);
                        setMethod("pickup");
                      } else {
                        onAccept(bid, "pickup");
                      }
                    }}
                  >
                    Accept & checkout
                  </Btn>
                  <div className="row gap8">
                    <Btn v="outline" sm onClick={() => onCounter(bid)}>
                      Counter
                    </Btn>
                    <Btn v="ghost" sm onClick={() => onDecline(bid)}>
                      Decline
                    </Btn>
                  </div>
                </>
              ) : null}
            </article>
          ))}
        </div>
      )}
      {choosing ? (
        <Modal
          open
          onClose={() => setChoosing(null)}
          title="Delivery or pickup?"
          footer={
            <>
              <Btn v="outline" onClick={() => setChoosing(null)}>
                Back
              </Btn>
              <Btn
                v="primary"
                onClick={() => {
                  onAccept(choosing, method);
                  setChoosing(null);
                }}
              >
                Continue to checkout
              </Btn>
            </>
          }
        >
          <div className="stack">
            <p>
              <strong>{choosing.chefName}</strong> lets you choose how your order gets to you.
            </p>
            <label className="row" style={{ gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
              <input type="radio" name="deliveryMethod" checked={method === "pickup"} onChange={() => setMethod("pickup")} />
              <span>
                <strong>Pickup — free</strong>
                <br />
                <span className="tiny">Collect the order from the kitchen address.</span>
              </span>
            </label>
            <label className="row" style={{ gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
              <input type="radio" name="deliveryMethod" checked={method === "vendor_delivery"} onChange={() => setMethod("vendor_delivery")} />
              <span>
                <strong>Vendor delivery{choosing.delivery?.fee != null ? ` — ${fmt(choosing.delivery.fee)}` : ""}</strong>
                <br />
                <span className="tiny">
                  {choosing.chefName} delivers with their own logistics.{choosing.delivery?.note ? ` ${choosing.delivery.note}.` : ""}
                </span>
              </span>
            </label>
          </div>
        </Modal>
      ) : null}
    </Modal>
  );
}

/* ── Counter a proposal ────────────────────────────────────────────────── */

export function CounterBidModal({
  bid,
  onClose,
  onSave,
}: {
  bid: ProposalOption;
  onClose: () => void;
  onSave: (amount: number, message: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState(bid.price);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();
  return (
    <Modal
      open
      onClose={onClose}
      title="Counter proposal"
      footer={
        <>
          <Btn v="outline" onClick={onClose}>
            Back
          </Btn>
          <Btn
            v="primary"
            disabled={submitting}
            onClick={async () => {
              if (amount <= 0) return showToast("Enter a valid amount");
              setSubmitting(true);
              try {
                await onSave(amount, message);
                onClose();
              } catch {
                showToast("Could not send counter offer");
              } finally {
                setSubmitting(false);
              }
            }}
          >
            Send counter
          </Btn>
        </>
      }
    >
      <Field label="Your proposed price" type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
      <TextArea label="Message" placeholder="Explain your counter offer" value={message} onChange={(e) => setMessage(e.target.value)} />
    </Modal>
  );
}

/* ── Request a dish (custom offer) ─────────────────────────────────────── */

export function RequestDishModal({
  itemId,
  vendorId,
  dishName,
  chefName,
  price,
  imageUrl,
  img,
  onClose,
  onSent,
}: {
  itemId: string;
  vendorId: string;
  dishName: string;
  chefName: string;
  price: number;
  imageUrl?: string | null;
  img?: number;
  onClose: () => void;
  onSent?: () => void;
}) {
  const fmt = useFmt();
  const { showToast } = useToast();
  const [qty, setQty] = useState(1);
  const [servings, setServings] = useState(1);
  const [date, setDate] = useState("");
  const [offerPrice, setOfferPrice] = useState(price);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async () => {
    const e: Record<string, string> = {};
    if (qty < 1) e.qty = "Enter a quantity";
    if (servings < 1) e.servings = "Enter servings";
    if (offerPrice <= 0) e.price = "Enter a proposed price";
    if (!date) e.date = "Choose a delivery time";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSubmitting(true);
    try {
      await createOffer({
        menuItemId: itemId,
        vendorId,
        quantity: qty,
        servings,
        deliveryDate: new Date(date).toISOString(),
        note: note.trim(),
        proposedPrice: offerPrice,
      });
      showToast("Offer sent — the chef will respond shortly.");
      onSent?.();
      onClose();
    } catch {
      showToast("Could not send your offer. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Request ${dishName}`}
      footer={
        <Btn v="primary" icon="arrow" disabled={submitting} onClick={submit}>
          {submitting ? "Sending…" : "Send offer"}
        </Btn>
      }
    >
      <div className="row">
        <Food img={img ?? cardImgFor(itemId)} url={imageUrl} className="thumb" />
        <div>
          <strong>{chefName}</strong>
          <p>Starting at {fmt(price)}</p>
        </div>
      </div>
      <div className="grid g2">
        <Field label="Quantity" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
        <Field label="Servings" type="number" min={1} value={servings} onChange={(e) => setServings(Number(e.target.value))} />
      </div>
      <Field label="Delivery date and time" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
      <Field label="Proposed total price" type="number" min={1} value={offerPrice} onChange={(e) => setOfferPrice(Number(e.target.value))} />
      {Object.values(errors)[0] ? <p className="tiny" style={{ color: "var(--red)" }}>{Object.values(errors)[0]}</p> : null}
      <TextArea label="Note to chef" placeholder="Tell the chef what you need" value={note} onChange={(e) => setNote(e.target.value)} />
    </Modal>
  );
}

/* ── Order detail ──────────────────────────────────────────────────────── */

const ORDER_STAGES = ["New", "Cooking", "Ready", "Out for delivery", "Delivered"];

export interface OrderView {
  id: string;
  chef: string;
  dishes: string;
  amount: number;
  eta: string;
  status: string;
  buyer?: string;
  deliveryMethod?: string;
  deliveryAddress?: string;
}

export function OrderDetailModal({
  order,
  isBuyer,
  onClose,
  onRate,
}: {
  order: OrderView;
  isBuyer: boolean;
  onClose: () => void;
  onRate?: (orderId: string) => void;
}) {
  const fmt = useFmt();
  const idx = ORDER_STAGES.findIndex((s) => s.toLowerCase() === order.status.toLowerCase());
  const active = idx >= 0 ? idx : order.status === "Out for delivery" ? 3 : 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Order ${order.id.slice(0, 8)}`}
      footer={
        <>
          <Btn v="outline" onClick={onClose}>
            Close
          </Btn>
          {isBuyer && order.status === "Delivered" && onRate ? (
            <Btn v="primary" onClick={() => onRate(order.id)}>
              Rate meal
            </Btn>
          ) : null}
        </>
      }
    >
      <div className="row">
        <Food img={cardImgFor(order.id)} className="thumb" />
        <div className="grow">
          <h3>{order.dishes}</h3>
          <p>{order.chef}</p>
        </div>
        <Status s={order.status} />
      </div>
      <Panel className="stack">
        {order.buyer ? <Fee label="Customer" value={order.buyer} /> : null}
        <Fee
          label="Fulfilment"
          value={order.deliveryMethod === "vendor_delivery" ? "Vendor delivery — chef brings it" : "Pickup — buyer collects"}
        />
        {order.deliveryMethod === "vendor_delivery" && order.deliveryAddress ? (
          <Fee label="Deliver to" value={order.deliveryAddress} />
        ) : null}
        <Fee label="Scheduled delivery" value={order.eta} />
        <Fee label="Order amount" value={fmt(order.amount)} total />
      </Panel>
      <h3>Order progress</h3>
      <Timeline
        events={ORDER_STAGES.map((s, i) => ({
          label: s,
          detail: i === active ? "Current stage" : i < active ? "Completed" : "Awaiting update",
          done: i <= active,
        }))}
      />
    </Modal>
  );
}
