import { usePageMeta } from "../../hooks/usePageMeta";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, Empty, PageHead, SearchBox } from "@/components/redesign/ui";
import { Categories, RequestCard, type RequestLike } from "@/components/redesign/cards";
import {
  BidEditorModal,
  CompareBidsModal,
  CounterBidModal,
  NewRequestModal,
  RequestDetailsModal,
  type ProposalOption,
} from "@/components/redesign/modals";
import { PaystackCheckout } from "@/components/PaystackCheckout";
import { useAuth } from "@/context/AuthContext";
import { useApp } from "@/context/AppContext";
import { useToast } from "@/context/ToastContext";
import {
  fetchMarketRequests,
  placeBid,
  updateBid,
  counterBid,
  rejectBid,
  type MarketRequest,
  type MarketBid,
} from "@/services/marketApi";

export function requestStateLabel(status: string): string {
  switch (status) {
    case "open":
    case "bidding":
      return "Collecting bids";
    case "bid_selected":
    case "paid":
    case "cooking":
    case "picked_up":
    case "delivered":
      return "In progress";
    case "completed":
    case "cancelled":
      return "Fulfilled";
    default:
      return status;
  }
}

export function toRequestLike(r: MarketRequest): RequestLike {
  return {
    id: r.id,
    name: r.foodName,
    cat: r.category,
    loc: r.deliveryAddress,
    date: new Date(r.deliveryDateTime).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    qty: `${r.quantity} ${r.unit?.toLowerCase() ?? "servings"}`,
    min: r.budgetMin,
    max: r.budgetMax,
    note: r.instructions,
    state: requestStateLabel(r.status),
    owner: r.buyer?.name ?? "Customer",
    bidCount: r.bids?.length ?? 0,
  };
}

export function toProposal(bid: MarketBid): ProposalOption {
  const vp = bid.vendor?.vendorProfile;
  return {
    id: bid.id,
    chefName: vp?.kitchenName || bid.vendor?.name || "Home kitchen",
    verified: vp?.verified,
    rating: vp?.rating || undefined,
    loc: [vp?.city, vp?.state].filter(Boolean).join(", ") || undefined,
    price: bid.bidAmount,
    prep: bid.prepTimeMinutes ? `${bid.prepTimeMinutes} min` : undefined,
    eta: bid.estimatedDeliveryTime,
    note: bid.message,
    status: bid.status,
    delivery: {
      offers: vp?.offersDelivery ?? false,
      fee: vp?.deliveryFeeNaira != null ? Number(vp.deliveryFeeNaira) : null,
      note: vp?.deliveryNote ?? null,
    },
    raw: bid,
  };
}

export function BuyerMarket() {
  usePageMeta("Food Requests & Proposals", "Post a food request and receive proposals from verified home chefs on ChopVela.");
  const { user } = useAuth();
  const { acceptBid, refresh } = useApp();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [requests, setRequests] = useState<MarketRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState(searchParams.get("search") ?? "");
  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("All");
  const [detail, setDetail] = useState<MarketRequest | null>(null);
  const [bidTarget, setBidTarget] = useState<MarketRequest | null>(null);
  const [editBid, setEditBid] = useState<MarketBid | null>(null);
  const [compare, setCompare] = useState<MarketRequest | null>(null);
  const [counterTarget, setCounterTarget] = useState<ProposalOption | null>(null);
  const [checkout, setCheckout] = useState<{ orderId: string; amount: number; foodName: string; foodCost?: number; deliveryFee?: number; platformFee?: number; escrowFee?: number } | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      setRequests(await fetchMarketRequests());
    } catch {
      setError("Could not load food requests. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(requests.map((r) => r.category)))],
    [requests]
  );

  const match = (...s: (string | null | undefined)[]) =>
    s.filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase());

  const list = requests.filter(
    (r) =>
      match(r.foodName, r.deliveryAddress, r.category, r.instructions) &&
      (category === "All" || r.category === category) &&
      (status === "All" || requestStateLabel(r.status) === status)
  );

  const isVendor = user?.role === "vendor";
  const myBidFor = (r: MarketRequest) =>
    user ? r.bids?.find((b) => b.vendor?.id === user.id || b.vendorId === user.id) ?? null : null;

  const handleCta = (r: MarketRequest) => {
    const owner = user && r.buyer?.id === user.id;
    if (isVendor) {
      const mine = myBidFor(r);
      setEditBid(mine);
      setBidTarget(r);
    } else if (owner && (r.bids?.length ?? 0) > 0) {
      setCompare(r);
    } else {
      setDetail(r);
    }
  };

  const ctaFor = (r: MarketRequest): "vendor" | "owner" | "view" => {
    if (isVendor) return "vendor";
    if (user && r.buyer?.id === user.id && (r.bids?.length ?? 0) > 0) return "owner";
    return "view";
  };

  const handleAccept = async (bid: ProposalOption, deliveryMethod: "pickup" | "vendor_delivery") => {
    if (!compare || busy) return;
    setBusy(true);
    try {
      const { order } = await acceptBid(bid.id, compare.id, deliveryMethod);
      setCheckout({
        orderId: order.id,
        amount: order.amount,
        foodName: compare.foodName,
        foodCost: order.foodCost,
        deliveryFee: order.deliveryFee,
        platformFee: order.platformFee,
        escrowFee: order.escrowFee,
      });
      setCompare(null);
      load();
    } catch {
      showToast("Could not accept this proposal. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicShell>
      <PageHead
        title={isVendor ? "Find meal requests" : "Food requests"}
        desc={
          isVendor
            ? "Find opportunities that fit your kitchen and submit a competitive proposal."
            : "See what local customers want to eat, or post a request of your own."
        }
        actions={
          isVendor ? undefined : (
            <Btn v="primary" icon="plus" onClick={() => setShowNew(true)}>
              Post a request
            </Btn>
          )
        }
      />
      <div className="filters">
        <SearchBox value={query} onChange={setQuery} placeholder="Search meal requests" />
        <select className="select" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          {["All", "Collecting bids", "In progress", "Fulfilled"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <Categories options={categories} active={category} onChange={setCategory} />
      {error ? (
        <Empty
          icon="alert"
          title="Couldn't load requests"
          desc={error}
          action={
            <Btn v="primary" onClick={load}>
              Retry
            </Btn>
          }
        />
      ) : (
        <div className={`grid ${isVendor ? "g2" : "g3"} m-one`}>
          {loading ? (
            <Empty icon="requests" title="Loading requests…" />
          ) : list.length ? (
            list.map((r) => <RequestCard key={r.id} r={toRequestLike(r)} cta={ctaFor(r)} onCta={() => handleCta(r)} />)
          ) : (
            <Empty icon="search" title="No requests found" desc="Try a different filter." />
          )}
        </div>
      )}

      {detail ? (
        <RequestDetailsModal
          r={toRequestLike(detail)}
          onClose={() => setDetail(null)}
          primaryLabel={isVendor ? "Submit proposal" : detail.bids?.length ? "Compare proposals" : undefined}
          onPrimary={() => {
            if (isVendor) {
              setBidTarget(detail);
            } else if (detail.bids?.length) {
              setCompare(detail);
            }
            setDetail(null);
          }}
        />
      ) : null}

      {bidTarget ? (
        <BidEditorModal
          request={bidTarget}
          existing={editBid}
          onClose={() => {
            setBidTarget(null);
            setEditBid(null);
          }}
          onSave={async (values) => {
            if (editBid) {
              await updateBid(editBid.id, values);
              showToast("Proposal updated");
            } else {
              await placeBid({ requestId: bidTarget.id, ...values });
              showToast("Proposal submitted");
            }
            load();
          }}
        />
      ) : null}

      {compare ? (
        <CompareBidsModal
          requestName={compare.foodName}
          requestMeta={`${compare.quantity} ${compare.unit?.toLowerCase() ?? ""} · ${new Date(compare.deliveryDateTime).toLocaleString()}`}
          requestState={requestStateLabel(compare.status)}
          bids={(compare.bids ?? []).map(toProposal)}
          onClose={() => setCompare(null)}
          onAccept={handleAccept}
          onCounter={(bid) => setCounterTarget(bid)}
          onDecline={async (bid) => {
            try {
              await rejectBid(bid.id);
              showToast("Proposal declined");
              const refreshed = await fetchMarketRequests();
              setRequests(refreshed);
              const updated = refreshed.find((r) => r.id === compare.id);
              setCompare(updated ?? null);
            } catch {
              showToast("Could not decline this proposal");
            }
          }}
        />
      ) : null}

      {counterTarget ? (
        <CounterBidModal
          bid={counterTarget}
          onClose={() => setCounterTarget(null)}
          onSave={async (amount, message) => {
            await counterBid(counterTarget.id, amount, message);
            showToast("Counter offer sent");
            const refreshed = await fetchMarketRequests();
            setRequests(refreshed);
            if (compare) setCompare(refreshed.find((r) => r.id === compare.id) ?? null);
          }}
        />
      ) : null}

      {checkout ? (
        <PaystackCheckout
          orderId={checkout.orderId}
          orderAmount={checkout.amount}
          foodName={checkout.foodName}
          foodCost={checkout.foodCost}
          deliveryFee={checkout.deliveryFee}
          platformFee={checkout.platformFee}
          escrowFee={checkout.escrowFee}
          onClose={() => setCheckout(null)}
          onSuccess={() => {
            setCheckout(null);
            refresh();
            load();
          }}
        />
      ) : null}

      {showNew ? (
        <NewRequestModal
          onClose={() => setShowNew(false)}
          onCreated={() => {
            refresh();
            load();
          }}
        />
      ) : null}
    </PublicShell>
  );
}
