import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AppShell, type WorkspaceNavItem } from "@/components/redesign/shells";
import {
  BarChart,
  Btn,
  Empty,
  Food,
  Kpi,
  Notice,
  PageHead,
  SearchBox,
  SectionHead,
  Status,
  TablePanel,
  Timeline,
  useFmt,
} from "@/components/redesign/ui";
import { ChefCard, DishCard, imgFor, type ChefLike } from "@/components/redesign/cards";
import {
  CompareBidsModal,
  CounterBidModal,
  NewRequestModal,
  OrderDetailModal,
  type ProposalOption,
} from "@/components/redesign/modals";
import { PaystackCheckout } from "@/components/PaystackCheckout";
import { ReviewModal } from "@/pages/community/ReviewModal";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { counterBid, rejectBid } from "@/services/marketApi";
import { fetchFavorites, type FavoritesData } from "@/services/favoritesApi";
import { reorderOrder, markOrderPickedUp, confirmOrderDelivery } from "@/services/orderApi";
import { listVendors } from "@/services/vendorApi";
import type { FeaturedVendor } from "@/services/vendorApi";
import type { BuyerRequest, VendorBid } from "@/types/domain";

const requestStatusLabel = (s: BuyerRequest["status"]) =>
  ({ draft: "Draft", collecting_bids: "Collecting bids", in_progress: "In progress", fulfilled: "Fulfilled" })[s] ?? s;

export function BuyerDashboard() {
  const { requests, orders, bids, acceptBid, refresh } = useApp();
  const { user } = useAuth();
  const { showToast } = useToast();
  const fmt = useFmt();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "overview";

  const [showNewRequest, setShowNewRequest] = useState(false);
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [orderDetail, setOrderDetail] = useState<string | null>(null);
  const [compareRequest, setCompareRequest] = useState<BuyerRequest | null>(null);
  const [counterTarget, setCounterTarget] = useState<ProposalOption | null>(null);
  const [checkoutOrder, setCheckoutOrder] = useState<{ orderId: string; amount: number; foodName: string; foodCost?: number; deliveryFee?: number; platformFee?: number; escrowFee?: number } | null>(null);
  const [vendors, setVendors] = useState<FeaturedVendor[]>([]);
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [statusFilter, setStatusFilter] = useState("All");
  const [chartMode, setChartMode] = useState("7 days");
  const [busy, setBusy] = useState(false);
  const [favs, setFavs] = useState<FavoritesData | null>(null);
  const [reordering, setReordering] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    fetchFavorites().then(setFavs).catch(() => {});
  }, []);

  const handleReorder = async (orderId: string) => {
    setReordering(orderId);
    try {
      await reorderOrder(orderId);
      showToast("Request reposted — your chef was notified");
      refresh();
      navigate("/dashboard/buyer?tab=requests");
    } catch {
      showToast("Could not reorder this meal");
    } finally {
      setReordering(null);
    }
  };

  const handleConfirm = async (orderId: string, action: "pickup" | "received") => {
    setConfirming(orderId);
    try {
      if (action === "pickup") {
        await markOrderPickedUp(orderId);
        showToast("Marked as picked up — enjoy your meal!");
      } else {
        await confirmOrderDelivery(orderId);
        showToast("Order confirmed — thanks!");
      }
      refresh();
    } catch {
      showToast("Could not update this order");
    } finally {
      setConfirming(null);
    }
  };

  useEffect(() => {
    listVendors().then(setVendors).catch(() => {});
  }, []);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null) setQuery(q);
  }, [searchParams]);

  /* ── Derived data ── */
  const bidsByRequest = useMemo(
    () =>
      bids.reduce<Record<string, VendorBid[]>>((acc, bid) => {
        (acc[bid.requestId] = acc[bid.requestId] ?? []).push(bid);
        return acc;
      }, {}),
    [bids]
  );

  const actionable = requests.filter((r) => r.status === "collecting_bids" && (bidsByRequest[r.id]?.length ?? 0) > 0);
  const pending = orders.find((o) => o.status === "Cooking" || o.status === "New");
  const match = (...s: (string | undefined | null)[]) => s.filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase());
  const filteredRequests = requests.filter(
    (r) => match(r.title, r.deliveryWindow, r.cuisine, r.id) && (statusFilter === "All" || requestStatusLabel(r.status) === statusFilter)
  );
  const filteredOrders = orders.filter(
    (o) => match(o.dishes, o.chef, o.id) && (statusFilter === "All" || o.status === statusFilter)
  );

  /* ── Real spend chart ── */
  const spendTrend = useMemo(() => {
    const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const now = new Date();
    if (chartMode === "7 days") {
      const buckets = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now);
        d.setDate(now.getDate() - (6 - i));
        return { label: DAY[d.getDay()], key: d.toDateString(), value: 0 };
      });
      orders.forEach((o) => {
        if (!o.createdAt) return;
        const k = new Date(o.createdAt).toDateString();
        const b = buckets.find((x) => x.key === k);
        if (b) b.value += o.amount;
      });
      return buckets;
    }
    const weeks = ["W1", "W2", "W3", "W4"];
    const totals = [0, 0, 0, 0];
    const cutoff = new Date(now);
    cutoff.setDate(now.getDate() - 28);
    orders.forEach((o) => {
      if (!o.createdAt) return;
      const d = new Date(o.createdAt);
      if (d < cutoff) return;
      const idx = Math.min(3, Math.floor((now.getTime() - d.getTime()) / 604800000));
      totals[3 - idx] += o.amount;
    });
    return weeks.map((label, i) => ({ label, value: totals[i] }));
  }, [orders, chartMode]);

  const periodTotal = spendTrend.reduce((s, d) => s + d.value, 0);

  const chefs: ChefLike[] = vendors.slice(0, 3).map((v) => ({
    id: v.id,
    name: v.kitchenName || v.name,
    loc: [v.city, v.state].filter(Boolean).join(", ") || "Lagos",
    img: imgFor(v.id),
    special: v.specialties.join(" · ") || "Home kitchen",
    items: v.menuItems.slice(0, 3).map((m) => ({ id: m.id, name: m.name, price: m.price, imageUrl: m.imageUrl })),
  }));

  const handleAccept = async (bid: ProposalOption, deliveryMethod: "pickup" | "vendor_delivery") => {
    if (!compareRequest || busy) return;
    setBusy(true);
    try {
      const { order } = await acceptBid(bid.id, compareRequest.id, deliveryMethod);
      setCheckoutOrder({
        orderId: order.id,
        amount: order.amount,
        foodName: compareRequest.title,
        foodCost: order.foodCost,
        deliveryFee: order.deliveryFee,
        platformFee: order.platformFee,
        escrowFee: order.escrowFee,
      });
      setCompareRequest(null);
    } catch {
      showToast("Could not accept this proposal. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const nav: WorkspaceNavItem[] = [
    { label: "Overview", to: "/dashboard/buyer", icon: "home" },
    { label: "My requests", to: "/dashboard/buyer?tab=requests", icon: "requests", badge: actionable.length || undefined },
    { label: "My orders", to: "/dashboard/buyer?tab=orders", icon: "orders" },
  ];

  const firstName = (user?.name ?? "there").split(" ")[0];
  const orderForDetail = orders.find((o) => o.id === orderDetail) ?? null;

  return (
    <AppShell role="buyer" nav={nav} activeLabel={nav.find((n) => n.to === `/dashboard/buyer${activeTab === "overview" ? "" : `?tab=${activeTab}`}`)?.label ?? "Overview"}>
      {activeTab === "overview" && (
        <>
          <PageHead
            title={`Good afternoon, ${firstName}`}
            desc="Keep track of your meals, review chef proposals and plan what's next."
            actions={
              <>
                <Btn v="outline" icon="search" onClick={() => navigate("/community/vendor-market")}>
                  Find kitchens
                </Btn>
                <Btn v="primary" icon="plus" onClick={() => setShowNewRequest(true)}>
                  New request
                </Btn>
              </>
            }
          />
          {actionable.length > 0 ? (
            <Notice
              amber
              icon="bell"
              title="Your meal requests have new proposals"
              desc="Compare the available prices, kitchens and delivery arrangements."
              action={
                <Btn v="primary" sm icon="arrow" onClick={() => setCompareRequest(actionable[0])}>
                  Review proposals
                </Btn>
              }
            />
          ) : null}
          <div className="grid g4 sectiongap">
            <Kpi label="Open requests" value={requests.filter((r) => r.status !== "fulfilled").length} sub="Awaiting chef proposals" icon="requests" />
            <Kpi label="Active orders" value={orders.filter((o) => !["Delivered", "Cancelled"].includes(o.status)).length} sub="In preparation or scheduled" icon="orders" />
            <Kpi label="Total spent" value={fmt(orders.reduce((s, o) => s + o.amount, 0))} sub="Across all orders" icon="wallet" />
            <Kpi label="Delivered" value={orders.filter((o) => o.status === "Delivered").length} sub="Completed orders" icon="truck" />
          </div>
          <div className="split sectiongap">
            <BarChart
              title="Meal spending"
              amount={fmt(periodTotal)}
              values={spendTrend.map((d) => d.value)}
              labels={spendTrend.map((d) => d.label)}
              period={chartMode}
              onPeriod={setChartMode}
              note="Your order totals for the selected period"
            />
            {pending ? (
              <div className="panel stack">
                <div className="row between">
                  <h3>Next delivery</h3>
                  <Status s={pending.status} />
                </div>
                <div className="row">
                  <Food img={imgFor(pending.id)} className="thumb" />
                  <div className="grow">
                    <strong>{pending.dishes}</strong>
                    <p className="tiny">{pending.chef}</p>
                  </div>
                </div>
                <div className="row between">
                  <span className="tiny row gap8">
                    {/* clock icon */}ETA {pending.eta}
                  </span>
                  <strong>{fmt(pending.amount)}</strong>
                </div>
                <Timeline
                  events={["Order accepted", "Cooking", "Out for delivery", "Delivered"].map((t, i) => {
                    const stageIdx = pending.status === "Delivered" ? 3 : pending.status === "Out for delivery" ? 2 : pending.status === "Cooking" ? 1 : 0;
                    return { label: t, detail: i === stageIdx ? "In progress" : i < stageIdx ? "Completed" : "Awaiting update", done: i <= stageIdx };
                  })}
                />
                <Btn v="outline" full icon="arrow" onClick={() => setOrderDetail(pending.id)}>
                  Track order
                </Btn>
              </div>
            ) : (
              <div className="panel">
                <Empty
                  icon="orders"
                  title="No active orders"
                  desc="Browse meals to start an order."
                  action={
                    <Btn v="primary" onClick={() => navigate("/community/vendor-market")}>
                      Explore food
                    </Btn>
                  }
                />
              </div>
            )}
          </div>
          <div className="sectiongap">
            <RequestsTable
              requests={requests}
              bidsByRequest={bidsByRequest}
              onNew={() => setShowNewRequest(true)}
              onReview={(r) => setCompareRequest(r)}
            />
          </div>
          {favs && (favs.vendors.length > 0 || favs.dishes.length > 0) ? (
            <div className="sectiongap-lg">
              <SectionHead title="Saved" desc="Your favourite kitchens and dishes" />
              {favs.vendors.length ? (
                <div className="grid g3 m-one">
                  {favs.vendors.map((v) => (
                    <ChefCard
                      key={v.id}
                      saved
                      chef={{
                        id: v.userId,
                        profileId: v.id,
                        name: v.kitchenName,
                        loc: v.city || "Lagos",
                        special: v.specialties.join(" · ") || "Home kitchen",
                        verified: true,
                        items: v.menuItems,
                      }}
                      onSavedChange={(_, s) => !s && setFavs({ ...favs, vendors: favs.vendors.filter((x) => x.id !== v.id) })}
                    />
                  ))}
                </div>
              ) : null}
              {favs.dishes.length ? (
                <div className="grid g3 m-one" style={{ marginTop: 14 }}>
                  {favs.dishes.map((d) => (
                    <DishCard
                      key={d.id}
                      saved
                      dish={{
                        id: d.id,
                        name: d.name,
                        chef: d.vendor.kitchenName,
                        vendorId: d.vendor.userId,
                        price: d.price,
                        cat: d.category || "Other",
                        imageUrl: d.imageUrl,
                        desc: d.description ?? "",
                        loc: "",
                        available: d.isAvailable,
                      }}
                      onSavedChange={(_, s) => !s && setFavs({ ...favs, dishes: favs.dishes.filter((x) => x.id !== d.id) })}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="sectiongap-lg">
            <SectionHead title="Discover kitchens" desc="Find your next favourite home chef" action={<Btn v="ghost" onClick={() => navigate("/community/vendor-market")}>Explore all →</Btn>} />
            <div className="grid g3 m-one">
              {chefs.map((c) => (
                <ChefCard key={c.id} chef={c} />
              ))}
            </div>
          </div>
        </>
      )}

      {activeTab === "requests" && (
        <>
          <PageHead
            title="My requests"
            desc="Manage your meal requests, compare bids and select a chef."
            actions={
              <Btn v="primary" icon="plus" onClick={() => setShowNewRequest(true)}>
                New request
              </Btn>
            }
          />
          <div className="filters">
            <SearchBox value={query} onChange={setQuery} placeholder="Search requests" />
            <select className="select" aria-label="Request status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {["All", "Collecting bids", "In progress", "Fulfilled", "Draft"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <RequestsTable
            requests={filteredRequests}
            bidsByRequest={bidsByRequest}
            onNew={() => setShowNewRequest(true)}
            onReview={(r) => setCompareRequest(r)}
          />
        </>
      )}

      {activeTab === "orders" && (
        <>
          <PageHead
            title="My orders"
            desc="Track current orders and review completed meals."
            actions={
              <Btn v="primary" icon="arrow" onClick={() => navigate("/community/vendor-market")}>
                Explore food
              </Btn>
            }
          />
          <div className="filters">
            <SearchBox value={query} onChange={setQuery} placeholder="Search orders" />
            <select className="select" aria-label="Order status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {["All", "New", "Cooking", "Ready", "Out for delivery", "Delivered", "Disputed", "Cancelled"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <TablePanel
            title="Order history"
            sub={`${filteredOrders.length} orders`}
            columns={["Order", "Kitchen", "Date", "Amount", "Status", "Action"]}
            empty={filteredOrders.length ? undefined : "No matching orders."}
          >
            {filteredOrders.map((o) => (
              <tr key={o.id}>
                <td data-label="Order">
                  <div className="row">
                    <Food img={imgFor(o.id)} className="thumb" />
                    <div>
                      <strong className="truncate">{o.dishes}</strong>
                      <small>{o.id.slice(0, 8)}</small>
                    </div>
                  </div>
                </td>
                <td data-label="Kitchen">{o.chef}</td>
                <td data-label="Date">{o.createdAt ? new Date(o.createdAt).toLocaleDateString() : o.eta}</td>
                <td data-label="Amount" className="price">{fmt(o.amount)}</td>
                <td data-label="Status">
                  <Status s={o.status} />
                  <p className="tiny">{o.deliveryMethod === "vendor_delivery" ? "Vendor delivery" : "Pickup"}</p>
                </td>
                <td data-label="Action">
                  <span className="row gap8">
                    {o.status === "Delivered" ? (
                      <>
                        <Btn v="outline" sm onClick={() => setReviewOrderId(o.id)}>Rate meal</Btn>
                        <Btn v="primary" sm disabled={reordering === o.id} onClick={() => handleReorder(o.id)}>
                          {reordering === o.id ? "Reposting…" : "Order again"}
                        </Btn>
                      </>
                    ) : (
                      <>
                        {o.rawStatus === "ready_for_pickup" && o.deliveryMethod !== "vendor_delivery" ? (
                          <Btn v="primary" sm disabled={confirming === o.id} onClick={() => handleConfirm(o.id, "pickup")}>
                            {confirming === o.id ? "…" : "Confirm pickup"}
                          </Btn>
                        ) : null}
                        {o.rawStatus === "delivered" ? (
                          <Btn v="primary" sm disabled={confirming === o.id} onClick={() => handleConfirm(o.id, "received")}>
                            {confirming === o.id ? "…" : "Confirm received"}
                          </Btn>
                        ) : null}
                        {o.rawStatus === "picked_up" ? (
                          <Btn v="primary" sm disabled={confirming === o.id} onClick={() => handleConfirm(o.id, "received")}>
                            {confirming === o.id ? "…" : "Complete order"}
                          </Btn>
                        ) : null}
                        <Btn v="outline" sm onClick={() => setOrderDetail(o.id)}>View</Btn>
                      </>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </TablePanel>
        </>
      )}

      {/* ── Modals ── */}
      {showNewRequest ? <NewRequestModal onClose={() => setShowNewRequest(false)} onCreated={refresh} /> : null}

      {compareRequest ? (
        <CompareBidsModal
          requestName={compareRequest.title}
          requestMeta={`${compareRequest.servings} ${compareRequest.portionType.toLowerCase()} · ${compareRequest.deliveryWindow}`}
          requestState={requestStatusLabel(compareRequest.status)}
          bids={(bidsByRequest[compareRequest.id] ?? []).map((b) => ({
            id: b.id,
            chefName: b.chef,
            price: b.price,
            eta: b.eta,
            delivery: b.delivery,
            raw: b,
          }))}
          onClose={() => setCompareRequest(null)}
          onAccept={handleAccept}
          onCounter={(bid) => setCounterTarget(bid)}
          onDecline={async (bid) => {
            try {
              await rejectBid(bid.id);
              showToast("Proposal declined");
              refresh();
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
            refresh();
          }}
        />
      ) : null}

      {checkoutOrder ? (
        <PaystackCheckout
          orderId={checkoutOrder.orderId}
          orderAmount={checkoutOrder.amount}
          foodName={checkoutOrder.foodName}
          foodCost={checkoutOrder.foodCost}
          deliveryFee={checkoutOrder.deliveryFee}
          platformFee={checkoutOrder.platformFee}
          escrowFee={checkoutOrder.escrowFee}
          onClose={() => setCheckoutOrder(null)}
          onSuccess={() => {
            setCheckoutOrder(null);
            refresh();
          }}
        />
      ) : null}

      {orderForDetail ? (
        <OrderDetailModal
          order={orderForDetail}
          isBuyer
          onClose={() => setOrderDetail(null)}
          onRate={(id) => {
            setOrderDetail(null);
            setReviewOrderId(id);
          }}
        />
      ) : null}

      {reviewOrderId ? (
        <ReviewModal orderId={reviewOrderId} onClose={() => setReviewOrderId(null)} onSuccess={refresh} />
      ) : null}
    </AppShell>
  );
}

/* ── Requests table (shared between overview + requests tab) ───────────── */

function RequestsTable({
  requests,
  bidsByRequest,
  onNew,
  onReview,
}: {
  requests: BuyerRequest[];
  bidsByRequest: Record<string, VendorBid[]>;
  onNew: () => void;
  onReview: (r: BuyerRequest) => void;
}) {
  const fmt = useFmt();
  return (
    <TablePanel
      title="Meal requests"
      sub="Manage requests and chef proposals"
      action={
        <Btn v="primary" sm icon="plus" onClick={onNew}>
          New request
        </Btn>
      }
      columns={["Request", "Delivery", "Budget", "Proposals", "Status", ""]}
      empty={requests.length ? undefined : "No matching meal requests."}
    >
      {requests.map((r) => (
        <tr key={r.id}>
          <td data-label="Request">
            <strong className="truncate">{r.title}</strong>
            <small>#{r.id.slice(0, 8)}</small>
          </td>
          <td data-label="Delivery">{r.deliveryWindow}</td>
          <td data-label="Budget">{fmt(r.budget)}</td>
          <td data-label="Proposals">{r.bids}</td>
          <td data-label="Status"><Status s={requestStatusLabel(r.status)} /></td>
          <td>
            {r.status === "collecting_bids" && (bidsByRequest[r.id]?.length ?? 0) > 0 ? (
              <Btn v="outline" sm onClick={() => onReview(r)}>Review bids</Btn>
            ) : (
              <Btn v="outline" sm onClick={() => onReview(r)}>Details</Btn>
            )}
          </td>
        </tr>
      ))}
    </TablePanel>
  );
}
