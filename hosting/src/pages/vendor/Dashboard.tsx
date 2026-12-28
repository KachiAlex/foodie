import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AppShell, type WorkspaceNavItem } from "@/components/redesign/shells";
import {
  BarChart,
  Btn,
  Empty,
  Field,
  Food,
  Ic,
  Kpi,
  Modal,
  Notice,
  PageHead,
  Panel,
  Pill,
  SearchBox,
  SectionHead,
  SelectField,
  Status,
  TablePanel,
  TextArea,
  TextLink,
  useFmt,
} from "@/components/redesign/ui";
import { RequestCard, imgFor } from "@/components/redesign/cards";
import { BidEditorModal, OrderDetailModal } from "@/components/redesign/modals";
import { requestStateLabel, toRequestLike } from "@/pages/community/BuyerMarket";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  fetchMarketRequests,
  fetchMyBids,
  placeBid,
  updateBid,
  type MarketRequest,
  type MyBid,
} from "@/services/marketApi";
import { getOffers, updateOffer, type VendorMarketOffer } from "@/services/communityApi";
import {
  toggleVendorOnline,
  updateMenuItem,
  uploadVendorDocument,
  getVendorProfile,
  updateVendorProfile,
  getVendorDocuments,
  type VendorProfileView,
  type UploadedDocument,
  type AddMenuItemPayload,
} from "@/services/vendorApi";
import { getWallet, getTransactions, listBanks, withdrawFunds, type EscrowWallet, type EscrowTransaction, type PaystackBank } from "@/services/paymentApi";
import type { MenuItem, VendorOrderStage } from "@/types/domain";

const PIPELINE_STAGES: VendorOrderStage["status"][] = ["New", "Cooking", "Ready", "Delivered"];
const OFFER_STATUSES = ["All", "Pending", "Accepted", "Rejected", "Countered"];

type EditingBid = {
  id?: string;
  bidAmount: number;
  prepTimeMinutes: number;
  estimatedDeliveryTime?: string;
  message?: string | null;
};

export function VendorDashboard() {
  const { vendorOrders, menuItems, vendorMetrics, changeVendorOrderStatus, addMenuItem, refresh } = useApp();
  const { user } = useAuth();
  const { showToast } = useToast();
  const fmt = useFmt();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "overview";

  const [requests, setRequests] = useState<MarketRequest[]>([]);
  const [myBids, setMyBids] = useState<MyBid[]>([]);
  const [offers, setOffers] = useState<VendorMarketOffer[]>([]);
  const [isOnline, setIsOnline] = useState<boolean | null>(null);
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [statusFilter, setStatusFilter] = useState("All");
  const [category, setCategory] = useState("All");
  const [bidTarget, setBidTarget] = useState<MarketRequest | null>(null);
  const [editBid, setEditBid] = useState<EditingBid | null>(null);


  const [counterOffer, setCounterOffer] = useState<VendorMarketOffer | null>(null);
  const [menuModal, setMenuModal] = useState<MenuItem | "new" | null>(null);
  const [orderDetail, setOrderDetail] = useState<string | null>(null);
  const [kycOpen, setKycOpen] = useState(false);
  const [profile, setProfile] = useState<VendorProfileView | null>(null);
  const [docs, setDocs] = useState<UploadedDocument[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ kitchenName: "", streetAddress: "", city: "", state: "", landmark: "", specialties: "", offersDelivery: false, deliveryFeeNaira: "", deliveryNote: "" });
  const [wallet, setWallet] = useState<EscrowWallet | null>(null);
  const [walletTx, setWalletTx] = useState<EscrowTransaction[]>([]);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [banks, setBanks] = useState<PaystackBank[]>([]);
  const [withdrawForm, setWithdrawForm] = useState({ amount: "", account: "", bankName: "" });
  const [withdrawing, setWithdrawing] = useState(false);
  const [chartMode, setChartMode] = useState("7 days");
  const [busyId, setBusyId] = useState<string | null>(null);

  const verified = profile?.verified ?? user?.verificationStatus === "verified";
  const paused = isOnline === false;

  const loadSideData = useCallback(async () => {
    try {
      const [r, b, o] = await Promise.all([
        fetchMarketRequests(),
        fetchMyBids("", "", 1, 50).catch(() => ({ data: [] as MyBid[], pagination: { page: 1, limit: 50, total: 0, totalPages: 0 } })),
        getOffers().catch(() => [] as VendorMarketOffer[]),
      ]);
      setRequests(r);
      setMyBids(b.data);
      setOffers(o);
    } catch {
      /* partial data is fine */
    }
  }, []);

  useEffect(() => {
    loadSideData();
  }, [loadSideData]);

  useEffect(() => {
    getVendorProfile()
      .then((p) => {
        setProfile(p);
        setIsOnline(p.isOnline);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null) setQuery(q);
  }, [searchParams]);

  useEffect(() => {
    if (activeTab !== "settings") return;
    getVendorProfile()
      .then((p) => {
        setProfile(p);
        setProfileForm({
          kitchenName: p.kitchenName ?? "",
          streetAddress: p.streetAddress ?? "",
          city: p.city ?? "",
          state: p.state ?? "",
          landmark: p.landmark ?? "",
          specialties: (p.specialties ?? []).join(", "),
          offersDelivery: p.offersDelivery ?? false,
          deliveryFeeNaira: p.deliveryFeeNaira != null ? String(p.deliveryFeeNaira) : "",
          deliveryNote: p.deliveryNote ?? "",
        });
      })
      .catch(() => {});
    getVendorDocuments()
      .then(setDocs)
      .catch(() => {});
    getWallet().then(setWallet).catch(() => {});
    getTransactions().then(setWalletTx).catch(() => {});
  }, [activeTab]);

  const saveProfile = async () => {
    setSavingProfile(true);
    try {
      const updated = await updateVendorProfile({
        kitchenName: profileForm.kitchenName.trim(),
        streetAddress: profileForm.streetAddress.trim(),
        city: profileForm.city.trim(),
        state: profileForm.state.trim(),
        landmark: profileForm.landmark.trim(),
        specialties: profileForm.specialties.split(",").map((s) => s.trim()).filter(Boolean),
        offersDelivery: profileForm.offersDelivery,
        deliveryFeeNaira: profileForm.offersDelivery && profileForm.deliveryFeeNaira.trim() ? Number(profileForm.deliveryFeeNaira) : null,
        deliveryNote: profileForm.offersDelivery ? profileForm.deliveryNote.trim() || null : null,
      });
      setProfile(updated);
      showToast("Kitchen profile saved.");
    } catch {
      showToast("Could not save profile. Try again.");
    } finally {
      setSavingProfile(false);
    }
  };

  const match = (...s: (string | null | undefined)[]) =>
    s.filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase());

  const openRequests = useMemo(
    () =>
      requests.filter(
        (r) =>
          match(r.foodName, r.deliveryAddress, r.category, r.instructions) &&
          (category === "All" || r.category === category) &&
          (statusFilter === "All" || requestStateLabel(r.status) === statusFilter)
      ),
    [requests, query, category, statusFilter]
  );

  const pendingOffers = offers.filter((o) => o.status === "pending");
  const myBidForRequest = (r: MarketRequest) => r.bids?.find((b) => b.vendor?.id === user?.id || b.vendorId === user?.id) ?? null;

  /* Revenue chart: real delivered orders per day */
  const chartData = useMemo(() => {
    const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const now = new Date();
    if (chartMode === "7 days") {
      const buckets = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now);
        d.setDate(now.getDate() - (6 - i));
        return { label: DAY[d.getDay()], key: d.toDateString(), value: 0 };
      });
      vendorOrders.forEach((o) => {
        const k = new Date(o.createdAt).toDateString();
        const b = buckets.find((x) => x.key === k);
        if (b) b.value += 1;
      });
      return buckets;
    }
    const weeks = ["W1", "W2", "W3", "W4"];
    const totals = [0, 0, 0, 0];
    const cutoff = new Date(now);
    cutoff.setDate(now.getDate() - 28);
    vendorOrders.forEach((o) => {
      const d = new Date(o.createdAt);
      if (d < cutoff) return;
      totals[3 - Math.min(3, Math.floor((now.getTime() - d.getTime()) / 604800000))] += 1;
    });
    return weeks.map((label, i) => ({ label, value: totals[i] }));
  }, [vendorOrders, chartMode]);

  const readiness = [
    { label: "Identity and kitchen verified", done: verified },
    { label: "At least one menu item available", done: menuItems.length > 0 },
    { label: "First order fulfilled", done: vendorOrders.some((o) => o.status === "Delivered") },
  ];
  const readyCount = readiness.filter((r) => r.done).length;

  const guardAction = () => {
    if (!verified) {
      showToast("Kitchen verification is pending — you can act once your documents are approved.");
      return false;
    }
    if (paused) {
      showToast("Resume kitchen orders before taking this action.");
      return false;
    }
    return true;
  };

  const handleTogglePause = async () => {
    if (!verified) {
      showToast("Kitchen verification is pending");
      return;
    }
    try {
      const next = await toggleVendorOnline();
      setIsOnline(next);
      showToast(next ? "Kitchen accepting orders" : "Kitchen paused");
    } catch {
      showToast("Could not update kitchen availability");
    }
  };

  const nav: WorkspaceNavItem[] = [
    { label: "Overview", to: "/dashboard/vendor", icon: "home" },
    { label: "Food requests", to: "/dashboard/vendor?tab=requests", icon: "requests" },
    { label: "My bids", to: "/dashboard/vendor?tab=bids", icon: "file" },
    { label: "Dish offers", to: "/dashboard/vendor?tab=offers", icon: "mail", badge: pendingOffers.length || undefined },
    { label: "Kitchen orders", to: "/dashboard/vendor?tab=orders", icon: "orders" },
    { label: "Menu", to: "/dashboard/vendor?tab=menu", icon: "fork" },
    { label: "Settings", to: "/dashboard/vendor?tab=settings", icon: "settings" },
  ];

  const activeLabel = nav.find((n) => n.to === `/dashboard/vendor${activeTab === "overview" ? "" : `?tab=${activeTab}`}`)?.label ?? "Overview";

  /* ── Order pipeline (kanban) ── */
  const pipeline = (
    <div className="kanban">
      {PIPELINE_STAGES.map((stage, i) => {
        const lane = vendorOrders.filter((o) => o.status === stage);
        return (
          <section className="lane" key={stage}>
            <div className="lanehead">
              <span>{stage}</span>
              <Pill label={lane.length} />
            </div>
            {lane.length === 0 ? (
              <p className="tiny" style={{ textAlign: "center", marginTop: 16 }}>No orders</p>
            ) : (
              lane.map((o) => (
                <div className="ticket" key={o.id}>
                  <small>{o.id.slice(0, 8)}</small>
                  <strong>{o.items}</strong>
                  <p className="tiny">
                    {o.customer} · {new Date(o.createdAt).toLocaleDateString()}
                  </p>
                  {i < PIPELINE_STAGES.length - 1 ? (
                    <Btn
                      v="outline"
                      full
                      sm
                      icon="arrow"
                      disabled={busyId === o.id}
                      onClick={async () => {
                        setBusyId(o.id);
                        try {
                          await changeVendorOrderStatus(o.id, PIPELINE_STAGES[i + 1]);
                        } catch {
                          showToast("Could not update this order");
                        } finally {
                          setBusyId(null);
                        }
                      }}
                    >
                      Move to {PIPELINE_STAGES[i + 1]}
                    </Btn>
                  ) : null}
                </div>
              ))
            )}
          </section>
        );
      })}
    </div>
  );

  return (
    <AppShell role="vendor" nav={nav} activeLabel={activeLabel}>
      {activeTab === "overview" && (
        <>
          <PageHead
            title="Kitchen overview"
            desc="Manage your orders, respond to customer requests and track your earnings."
            actions={
              <>
                <Btn v="outline" icon={paused ? "check" : "clock"} onClick={handleTogglePause}>
                  {paused ? "Resume orders" : "Pause orders"}
                </Btn>
                <Btn v="primary" icon="plus" onClick={() => (verified ? setMenuModal("new") : showToast("Kitchen verification is pending"))}>
                  Add menu item
                </Btn>
              </>
            }
          />
          <Notice
            amber={!verified || paused}
            icon={paused ? "clock" : "shield"}
            title={!verified ? "Kitchen verification pending" : paused ? "Your kitchen is paused" : "Your kitchen is verified and accepting orders"}
            desc={
              !verified
                ? "You cannot add menu items or submit bids until your documents are approved."
                : paused
                  ? "Resume orders when your kitchen is ready."
                  : "Your profile is ready to receive requests and meal offers."
            }
          />
          <div className="grid g4 sectiongap">
            {vendorMetrics.slice(0, 2).map((m) => (
              <Kpi key={m.label} label={m.label} value={m.value} sub={m.change !== "0%" ? m.change : "Wallet"} icon="wallet" />
            ))}
            <Kpi label="Active orders" value={vendorOrders.filter((o) => o.status !== "Delivered").length} sub="Needs fulfilment" icon="orders" />
            <Kpi label="Pending offers" value={pendingOffers.length} sub="Awaiting your response" icon="mail" />
          </div>
          <div className="split sectiongap">
            <BarChart
              title="Kitchen activity"
              amount={`${chartData.reduce((s, d) => s + d.value, 0)} orders`}
              values={chartData.map((d) => d.value)}
              labels={chartData.map((d) => d.label)}
              period={chartMode}
              onPeriod={setChartMode}
              note="Orders received in the selected period"
            />
            <div className="panel stack">
              <div className="row between">
                <h3>Kitchen readiness</h3>
                {verified ? <Pill label="Verified" color="green" /> : <Pill label="Pending" color="amber" />}
              </div>
              <div className="price" style={{ fontSize: 31 }}>
                {readyCount}/3
              </div>
              <div className="track">
                <span style={{ width: `${(readyCount / 3) * 100}%` }} />
              </div>
              {readiness.map((r) => (
                <div className="row" key={r.label}>
                  <span style={{ color: r.done ? "var(--green)" : "var(--muted)" }}>
                    <Ic n="check" />
                  </span>
                  {r.label}
                </div>
              ))}
              <Btn v="outline" full onClick={() => navigate("/dashboard/vendor?tab=settings")}>
                Manage kitchen settings
              </Btn>
            </div>
          </div>
          <div className="sectiongap-lg">
            <SectionHead title="Kitchen order pipeline" desc="Update each order as your kitchen progresses." action={<TextLink onClick={() => navigate("/dashboard/vendor?tab=orders")}>All orders →</TextLink>} />
            {pipeline}
          </div>
          <div className="sectiongap-lg">
            <SectionHead title="New food requests" desc="Opportunities that fit your kitchen." action={<TextLink onClick={() => navigate("/dashboard/vendor?tab=requests")}>View all requests →</TextLink>} />
            <div className="grid g2 m-one">
              {requests
                .filter((r) => ["open", "bidding"].includes(r.status))
                .slice(0, 2)
                .map((r) => (
                  <RequestCard key={r.id} r={toRequestLike(r)} cta="vendor" onCta={() => guardAction() && (setEditBid(myBidForRequest(r)), setBidTarget(r))} />
                ))}
            </div>
          </div>
        </>
      )}

      {activeTab === "requests" && (
        <>
          <PageHead title="Find meal requests" desc="Find opportunities that fit your kitchen and submit a competitive proposal." />
          <div className="filters">
            <SearchBox value={query} onChange={setQuery} placeholder="Search meal requests" />
            <select className="select" aria-label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {["All", "Collecting bids", "In progress", "Fulfilled"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="market-cats">
            {["All", ...Array.from(new Set(requests.map((r) => r.category)))].map((c) => (
              <button key={c} type="button" className={`cat ${category === c ? "active" : ""}`} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
          <div className="grid g2 m-one">
            {openRequests.length ? (
              openRequests.map((r) => (
                <RequestCard key={r.id} r={toRequestLike(r)} cta="vendor" onCta={() => guardAction() && (setEditBid(myBidForRequest(r)), setBidTarget(r))} />
              ))
            ) : (
              <Empty icon="search" title="No requests found" desc="Try a different filter." />
            )}
          </div>
        </>
      )}

      {activeTab === "bids" && (
        <>
          <PageHead
            title="My proposals"
            desc="Review your submitted bids and follow their progress."
            actions={
              <Btn v="primary" icon="search" onClick={() => navigate("/dashboard/vendor?tab=requests")}>
                Find requests
              </Btn>
            }
          />
          <div className="filters">
            <SearchBox value={query} onChange={setQuery} placeholder="Search proposals" />
          </div>
          <div className="grid g2 m-one">
            {myBids.filter((b) => match(b.request?.foodName, b.request?.id)).length === 0 ? (
              <Empty icon="requests" title="No proposals yet" desc="Submit a proposal on a customer request." />
            ) : (
              myBids
                .filter((b) => match(b.request?.foodName, b.request?.id))
                .map((bid) => {
                  const request = requests.find((r) => r.id === bid.requestId);
                  return (
                    <div className="panel stack" key={bid.id}>
                      <div className="row between">
                        <h3>{bid.request?.foodName ?? "Meal request"}</h3>
                        <Status s={bid.status} />
                      </div>
                      <div className="price" style={{ fontSize: 26 }}>{fmt(bid.bidAmount)}</div>
                      <div className="row between tiny">
                        <span>Prep: {bid.prepTimeMinutes} min</span>
                        <span>Delivery: {bid.estimatedDeliveryTime || "—"}</span>
                      </div>
                      {bid.message ? <p>{bid.message}</p> : null}
                      {request ? (
                        <div>
                          <Btn v="outline" icon="edit" onClick={() => guardAction() && (setEditBid(bid), setBidTarget(request))}>
                            Edit proposal
                          </Btn>
                        </div>
                      ) : null}
                    </div>
                  );
                })
            )}
          </div>
        </>
      )}

      {activeTab === "offers" && (
        <>
          <PageHead title="Dish offers" desc="Respond to custom dish requests from customers." />
          <div className="filters">
            <SearchBox value={query} onChange={setQuery} placeholder="Search offers" />
            <select className="select" aria-label="Offer status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {OFFER_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="grid g2 m-one">
            {offers.filter((o) => match(o.menuItem?.name, o.buyer?.name) && (statusFilter === "All" || o.status === statusFilter.toLowerCase())).length === 0 ? (
              <Empty icon="mail" title="No offers yet" desc="Custom dish offers from customers will appear here." />
            ) : (
              offers
                .filter((o) => match(o.menuItem?.name, o.buyer?.name) && (statusFilter === "All" || o.status === statusFilter.toLowerCase()))
                .map((o) => (
                  <div className="panel stack" key={o.id}>
                    <div className="row between">
                      <h3>{o.menuItem?.name ?? "Custom dish"}</h3>
                      <Status s={o.status} />
                    </div>
                    <p>
                      {o.buyer?.name ?? "Customer"} · {o.quantity} × {o.servings ?? 1} servings
                    </p>
                    <div className="price" style={{ fontSize: 26 }}>{fmt(o.proposedPrice)}</div>
                    {o.deliveryDate ? (
                      <div className="row tiny">
                        <Ic n="clock" c="s" />
                        {new Date(o.deliveryDate).toLocaleString()}
                      </div>
                    ) : null}
                    {o.note ? <p>{o.note}</p> : null}
                    {o.status === "pending" ? (
                      <div className="row wrap">
                        <Btn v="primary" sm disabled={!guardAction() || busyId === o.id} onClick={() => void handleOffer(o.id, "accepted")}>Accept</Btn>
                        <Btn v="outline" sm onClick={() => setCounterOffer(o)}>Counter</Btn>
                        <Btn v="danger" sm disabled={busyId === o.id} onClick={() => void handleOffer(o.id, "rejected")}>Decline</Btn>
                      </div>
                    ) : null}
                  </div>
                ))
            )}
          </div>
        </>
      )}

      {activeTab === "orders" && (
        <>
          <PageHead title="Kitchen orders" desc="Manage meal preparation, dispatch and delivery." />
          {pipeline}
          <div className="sectiongap-lg">
            <div className="filters">
              <SearchBox value={query} onChange={setQuery} placeholder="Search orders" />
              <select className="select" aria-label="Order status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                {["All", ...PIPELINE_STAGES].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <TablePanel
              title="Order history"
              sub={`${vendorOrders.filter((o) => match(o.items, o.customer, o.id) && (statusFilter === "All" || o.status === statusFilter)).length} orders`}
              columns={["Order", "Customer", "Date", "Status", "Action"]}
              empty={vendorOrders.filter((o) => match(o.items, o.customer, o.id) && (statusFilter === "All" || o.status === statusFilter)).length ? undefined : "No matching orders."}
            >
              {vendorOrders
                .filter((o) => match(o.items, o.customer, o.id) && (statusFilter === "All" || o.status === statusFilter))
                .map((o) => (
                  <tr key={o.id}>
                    <td data-label="Order">
                      <div className="row">
                        <Food img={imgFor(o.id)} className="thumb" />
                        <div>
                          <strong className="truncate">{o.items}</strong>
                          <small>{o.id.slice(0, 8)}</small>
                        </div>
                      </div>
                    </td>
                    <td data-label="Customer">{o.customer}</td>
                    <td data-label="Date">{new Date(o.createdAt).toLocaleDateString()}</td>
                    <td data-label="Status">
                      <Status s={o.status} />
                      <p className="tiny">{o.deliveryMethod === "vendor_delivery" ? "You deliver" : "Buyer pickup"}</p>
                    </td>
                    <td data-label="Action">
                      <Btn v="outline" sm onClick={() => setOrderDetail(o.id)}>View</Btn>
                    </td>
                  </tr>
                ))}
            </TablePanel>
          </div>
        </>
      )}

      {activeTab === "menu" && (
        <>
          <PageHead
            title="Kitchen menu"
            desc="Manage what customers can request from your kitchen."
            actions={
              <Btn v="primary" icon="plus" onClick={() => (verified ? setMenuModal("new") : showToast("Kitchen verification is pending"))}>
                Add menu item
              </Btn>
            }
          />
          <div className="filters">
            <SearchBox value={query} onChange={setQuery} placeholder="Search menu items" />
          </div>
          <div className="grid g3 m-one">
            {menuItems.filter((m) => match(m.name, m.tags.join(" "))).length === 0 ? (
              <Empty icon="fork" title="No menu items" desc="Add your first dish so customers can request it." />
            ) : (
              menuItems
                .filter((m) => match(m.name, m.tags.join(" ")))
                .map((m) => (
                  <div className="foodcard" key={m.id}>
                    <Food img={imgFor(m.id)} url={m.imageUrl} label={m.name} />
                    <div className="info">
                      <div className="row between">
                        <h3>{m.name}</h3>
                        <Status s={m.availability} />
                      </div>
                      {m.isFeatured ? <Pill label="Signature dish" color="green" /> : null}
                      <p>{m.tags.join(" · ")}</p>
                      <div className="row between cardfoot">
                        <strong className="price">{m.price}</strong>
                        <span className="row gap8">
                          <Btn
                            v="outline"
                            sm
                            icon="star"
                            title={m.isFeatured ? "Remove from signature dishes" : "Set as signature dish"}
                            onClick={async () => {
                              try {
                                await updateMenuItem(m.id, { isFeatured: !m.isFeatured });
                                showToast(m.isFeatured ? "Removed from signature dishes" : "Marked as a signature dish — it will show up first on the home page");
                                refresh();
                              } catch {
                                showToast("Could not update menu item");
                              }
                            }}
                          >
                            {m.isFeatured ? "Featured" : "Feature"}
                          </Btn>
                          <Btn v="outline" sm icon="edit" onClick={() => setMenuModal(m)}>Edit</Btn>
                        </span>
                      </div>
                    </div>
                  </div>
                ))
            )}
          </div>
        </>
      )}

      {activeTab === "settings" && (
        <>
          <PageHead title="Kitchen settings" desc="Manage your profile, verification and availability." />
          <div className="split">
            <Panel className="stack">
              <h2>Kitchen profile</h2>
              <Field
                label="Kitchen name"
                value={profileForm.kitchenName}
                onChange={(e) => setProfileForm((f) => ({ ...f, kitchenName: e.target.value }))}
              />
              <Field
                label="Street address"
                value={profileForm.streetAddress}
                onChange={(e) => setProfileForm((f) => ({ ...f, streetAddress: e.target.value }))}
              />
              <div className="grid g2">
                <Field
                  label="City"
                  value={profileForm.city}
                  onChange={(e) => setProfileForm((f) => ({ ...f, city: e.target.value }))}
                />
                <Field
                  label="State"
                  value={profileForm.state}
                  onChange={(e) => setProfileForm((f) => ({ ...f, state: e.target.value }))}
                />
              </div>
              <Field
                label="Landmark"
                value={profileForm.landmark}
                onChange={(e) => setProfileForm((f) => ({ ...f, landmark: e.target.value }))}
              />
              <Field
                label="Specialties (comma separated)"
                placeholder="Jollof, soups, grills"
                value={profileForm.specialties}
                onChange={(e) => setProfileForm((f) => ({ ...f, specialties: e.target.value }))}
              />
              <div style={{ borderTop: "1px solid var(--line, #eee)", paddingTop: 12 }}>
                <label className="row" style={{ gap: 8, alignItems: "center", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={profileForm.offersDelivery}
                    onChange={(e) => setProfileForm((f) => ({ ...f, offersDelivery: e.target.checked }))}
                  />
                  <span><strong>I deliver orders myself</strong> — buyers can choose your delivery at checkout</span>
                </label>
                {profileForm.offersDelivery ? (
                  <div className="stack" style={{ marginTop: 10 }}>
                    <Field
                      label="Delivery fee (₦)"
                      type="number"
                      min={0}
                      placeholder="e.g. 800"
                      value={profileForm.deliveryFeeNaira}
                      onChange={(e) => setProfileForm((f) => ({ ...f, deliveryFeeNaira: e.target.value }))}
                    />
                    <Field
                      label="Delivery coverage"
                      placeholder="e.g. Yaba and surrounding areas only"
                      value={profileForm.deliveryNote}
                      onChange={(e) => setProfileForm((f) => ({ ...f, deliveryNote: e.target.value }))}
                    />
                  </div>
                ) : (
                  <p className="tiny" style={{ marginTop: 6 }}>Buyers will pick up orders from your kitchen address.</p>
                )}
              </div>
              <p className="tiny">
                Account: {user?.name} — {user?.email}
              </p>
              <Btn v="primary" onClick={saveProfile} disabled={savingProfile || !profile}>
                {savingProfile ? "Saving…" : "Save changes"}
              </Btn>
            </Panel>
            <Panel className="stack">
              <h2>Verification</h2>
              <Notice
                amber={!verified}
                icon="shield"
                title={verified ? "Verified kitchen" : "Verification pending"}
                desc={verified ? "Your submitted verification dossier has been approved." : "Your dossier is awaiting review."}
              />
              {docs.length ? (
                <div className="stack" style={{ gap: 6 }}>
                  {docs.map((d) => (
                    <div key={d.id}>
                      <div className="row between">
                        <span className="tiny">{d.type.replace(/_/g, " ")}</span>
                        <Pill
                          label={d.status}
                          color={d.status === "approved" ? "green" : d.status === "rejected" ? "red" : "amber"}
                        />
                      </div>
                      {d.status === "rejected" && d.rejectionReason ? (
                        <p className="tiny" style={{ color: "var(--red)", marginTop: 2 }}>{d.rejectionReason}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="tiny">No documents submitted yet.</p>
              )}
              <div className="sep" />
              <h3>Order availability</h3>
              <p>{paused ? "Your kitchen is paused." : "Your kitchen is accepting new orders."}</p>
              <Btn v="outline" onClick={handleTogglePause} disabled={!verified}>
                {paused ? "Resume orders" : "Pause orders"}
              </Btn>
              <Btn v="outline" icon="shield" onClick={() => setKycOpen(true)}>
                Submit verification documents
              </Btn>
            </Panel>
          </div>
          <Panel className="stack" style={{ marginTop: 16 }}>
            <div className="row between">
              <h2>Wallet</h2>
              <Btn
                v="primary"
                sm
                disabled={!wallet || Number(wallet.available) <= 0}
                onClick={() => {
                  setWithdrawOpen(true);
                  if (banks.length === 0) listBanks().then(setBanks).catch(() => {});
                }}
              >
                Withdraw funds
              </Btn>
            </div>
            <div className="grid g3 m-one">
              <Kpi label="Available" value={fmt(Number(wallet?.available ?? 0))} sub="Ready to withdraw" icon="wallet" />
              <Kpi label="In escrow" value={fmt(Number(wallet?.pending ?? 0))} sub="Held until orders complete" icon="lock" />
              <Kpi label="Total earned" value={fmt(Number(wallet?.totalEarned ?? 0))} sub="Lifetime payouts" icon="wallet" />
            </div>
            {walletTx.length ? (
              <div className="stack" style={{ gap: 6 }}>
                {walletTx.slice(0, 8).map((t) => (
                  <div key={t.id} className="row between">
                    <span className="tiny">{t.type} · {new Date(t.createdAt).toLocaleDateString()}</span>
                    <span className="tiny">
                      ₦{Number(t.amount).toLocaleString()} <Pill label={t.status} color={t.status === "completed" ? "green" : t.status === "failed" ? "red" : "amber"} />
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="tiny">No transactions yet — payments appear here once buyers pay into escrow.</p>
            )}
          </Panel>
        </>
      )}

      {/* ── Modals ── */}
      {bidTarget ? (
        <BidEditorModal
          request={bidTarget}
          existing={editBid}
          onClose={() => {
            setBidTarget(null);
            setEditBid(null);
          }}
          onSave={async (values) => {
            if (editBid?.id) {
              await updateBid(editBid.id, values);
              showToast("Proposal updated");
            } else {
              await placeBid({ requestId: bidTarget.id, ...values });
              showToast("Proposal submitted");
            }
            loadSideData();
            refresh();
          }}
        />
      ) : null}

      {counterOffer ? (
        <Modal
          open
          onClose={() => setCounterOffer(null)}
          title="Counter dish offer"
          footer={
            <Btn
              v="primary"
              onClick={async () => {
                const priceEl = document.getElementById("counterPrice") as HTMLInputElement | null;
                const msgEl = document.getElementById("counterMsg") as HTMLTextAreaElement | null;
                const price = Number(priceEl?.value);
                if (!price || price <= 0) return showToast("Enter a positive amount");
                try {
                  await updateOffer(counterOffer.id, { status: "countered", proposedPrice: price, note: msgEl?.value ?? "" });
                  showToast("Counter offer sent");
                  setCounterOffer(null);
                  loadSideData();
                } catch {
                  showToast("Could not send counter offer");
                }
              }}
            >
              Send counter
            </Btn>
          }
        >
          <Field id="counterPrice" label="Counter amount" type="number" min={1} defaultValue={counterOffer.proposedPrice} />
          <TextArea id="counterMsg" label="Message" placeholder="Explain the adjustment" />
        </Modal>
      ) : null}

      {menuModal ? (
        <MenuItemModal
          item={menuModal === "new" ? null : menuModal}
          onClose={() => setMenuModal(null)}
          onSave={async (payload) => {
            if (menuModal !== "new") {
              await updateMenuItem(menuModal.id, {
                name: payload.name,
                description: payload.description,
                price: Number(payload.price.replace(/[^0-9.]/g, "")) || 0,
                category: payload.category,
                imageUrl: payload.imageUrl,
                isAvailable: payload.isAvailable,
                isFeatured: payload.isFeatured,
              });
              refresh();
            } else {
              await addMenuItem(payload);
            }
            setMenuModal(null);
          }}
        />
      ) : null}

      {orderDetail ? (
        (() => {
          const o = vendorOrders.find((x) => x.id === orderDetail);
          return o ? (
            <OrderDetailModal
              order={{ id: o.id, chef: user?.name ?? "Your kitchen", dishes: o.items, amount: 0, eta: new Date(o.createdAt).toLocaleString(), status: o.status, buyer: o.customer, deliveryMethod: o.deliveryMethod, deliveryAddress: o.deliveryAddress }}
              isBuyer={false}
              onClose={() => setOrderDetail(null)}
            />
          ) : null;
        })()
      ) : null}

      {kycOpen ? <KycModal profile={profile} onClose={() => setKycOpen(false)} /> : null}

      {withdrawOpen ? (
        <Modal
          open
          onClose={() => setWithdrawOpen(false)}
          title="Withdraw funds"
          footer={
            <>
              <Btn v="outline" onClick={() => setWithdrawOpen(false)}>Cancel</Btn>
              <Btn
                v="primary"
                disabled={withdrawing}
                onClick={async () => {
                  const amount = Number(withdrawForm.amount);
                  const bank = banks.find((b) => b.name === withdrawForm.bankName);
                  if (!amount || amount <= 0) return showToast("Enter a valid amount");
                  if (wallet && amount > Number(wallet.available)) return showToast("Amount exceeds available balance");
                  if (!bank) return showToast("Select your bank");
                  if (withdrawForm.account.trim().length < 10) return showToast("Enter a valid account number");
                  setWithdrawing(true);
                  try {
                    await withdrawFunds({ amount, account_number: withdrawForm.account.trim(), bank_code: bank.code });
                    showToast("Withdrawal initiated — funds are on the way.");
                    setWithdrawOpen(false);
                    setWithdrawForm({ amount: "", account: "", bankName: "" });
                    getWallet().then(setWallet).catch(() => {});
                    getTransactions().then(setWalletTx).catch(() => {});
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : "Withdrawal failed");
                  } finally {
                    setWithdrawing(false);
                  }
                }}
              >
                {withdrawing ? "Processing…" : "Withdraw"}
              </Btn>
            </>
          }
        >
          <div className="stack">
            <Notice icon="wallet" title="Payouts go to your bank account" desc="Transfers are processed by Paystack and usually arrive within minutes." />
            <Field label="Amount (₦)" type="number" min={1} placeholder={`Available: ₦${Number(wallet?.available ?? 0).toLocaleString()}`} value={withdrawForm.amount} onChange={(e) => setWithdrawForm((f) => ({ ...f, amount: e.target.value }))} />
            <SelectField
              label="Bank"
              options={banks.map((b) => b.name)}
              value={withdrawForm.bankName}
              onChange={(e) => setWithdrawForm((f) => ({ ...f, bankName: e.target.value }))}
            />
            <Field label="Account number" inputMode="numeric" maxLength={10} placeholder="10-digit NUBAN" value={withdrawForm.account} onChange={(e) => setWithdrawForm((f) => ({ ...f, account: e.target.value.replace(/\D/g, "") }))} />
          </div>
        </Modal>
      ) : null}
    </AppShell>
  );

  async function handleOffer(offerId: string, status: "accepted" | "rejected") {
    setBusyId(offerId);
    try {
      await updateOffer(offerId, { status });
      showToast(`Offer ${status}`);
      loadSideData();
    } catch {
      showToast("Could not update this offer");
    } finally {
      setBusyId(null);
    }
  }
}

/* ── Menu item editor ──────────────────────────────────────────────────── */

function MenuItemModal({
  item,
  onClose,
  onSave,
}: {
  item: MenuItem | null;
  onClose: () => void;
  onSave: (payload: AddMenuItemPayload) => Promise<void>;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState(item?.name ?? "");
  const [desc, setDesc] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item?.price.replace(/[^0-9.]/g, "") ?? "");
  const [category, setCategory] = useState(item?.tags[0] ?? "Rice");
  const [availability, setAvailability] = useState(item?.availability ?? "Available");
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? "");
  const [featured, setFeatured] = useState(item?.isFeatured ?? false);
  const [submitting, setSubmitting] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title={item ? "Edit menu item" : "Add menu item"}
      footer={
        <Btn
          v="primary"
          disabled={submitting}
          onClick={async () => {
            if (!name.trim() || Number(price) <= 0) return showToast("Provide a dish name and valid price");
            setSubmitting(true);
            try {
              await onSave({
                name: name.trim(),
                price,
                description: desc.trim(),
                category,
                imageUrl: imageUrl.trim(),
                isAvailable: availability === "Available",
                isFeatured: featured,
              });
              onClose();
            } catch {
              showToast("Could not save menu item");
            } finally {
              setSubmitting(false);
            }
          }}
        >
          Save menu item
        </Btn>
      }
    >
      <Field label="Dish name" placeholder="e.g. Nigerian party jollof" value={name} onChange={(e) => setName(e.target.value)} />
      <TextArea label="Description" placeholder="What makes this dish special" value={desc} onChange={(e) => setDesc(e.target.value)} />
      <Field label="Price (₦)" type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} />
      <SelectField label="Category" options={["Rice", "Soups", "Swallows", "Grills", "Protein", "Snacks", "Drinks", "Other"]} value={category} onChange={(e) => setCategory(e.target.value)} />
      <Field label="Photo URL" placeholder="https://…" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
      <SelectField label="Availability" options={["Available", "Unavailable"]} value={availability} onChange={(e) => setAvailability(e.target.value)} />
      <label className="row gap8" style={{ alignItems: "center" }}>
        <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
        Signature dish — shown first on the home page
      </label>
    </Modal>
  );
}

/* ── Kitchen verification (KYC) ────────────────────────────────────────── */

function KycModal({ profile, onClose }: { profile: VendorProfileView | null; onClose: () => void }) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    kitchen: profile?.kitchenName ?? "",
    addr: profile?.streetAddress ?? "",
    city: profile?.city ?? "Lagos",
    state: profile?.state ?? "Lagos",
    landmark: profile?.landmark ?? "",
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [idDoc, setIdDoc] = useState<File | null>(null);
  const [bill, setBill] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!form.kitchen.trim() || !form.addr.trim() || !form.city.trim() || !form.state.trim()) {
      return showToast("Complete kitchen and address details");
    }
    if (!photos.length || !idDoc || !bill) return showToast("Select all required verification documents");
    if (photos.length > 6) return showToast("Choose no more than six kitchen media files");
    setSubmitting(true);
    try {
      await updateVendorProfile({
        kitchenName: form.kitchen.trim(),
        streetAddress: form.addr.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        landmark: form.landmark.trim(),
      });
      const uploads: Promise<unknown>[] = photos.map((f, i) => uploadVendorDocument(`kitchen_media_${i + 1}`, f));
      uploads.push(uploadVendorDocument("id_card", idDoc), uploadVendorDocument("utility_bill", bill));
      await Promise.all(uploads);
      showToast("Verification submitted for review.");
      onClose();
    } catch {
      showToast("Could not upload documents. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Verify your kitchen"
      footer={
        <Btn v="primary" disabled={submitting} onClick={submit}>
          {submitting ? "Uploading…" : "Submit for review"}
        </Btn>
      }
    >
      <Field label="Kitchen name" placeholder="Your business name" value={form.kitchen} onChange={(e) => setForm({ ...form, kitchen: e.target.value })} />
      <Field label="Street address" placeholder="Kitchen address" value={form.addr} onChange={(e) => setForm({ ...form, addr: e.target.value })} />
      <div className="grid g2">
        <Field label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        <Field label="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
      </div>
      <Field label="Landmark" placeholder="Nearby landmark" value={form.landmark} onChange={(e) => setForm({ ...form, landmark: e.target.value })} />
      <div className="field">
        <label htmlFor="kyc-photos">Kitchen photographs (up to 6 files)</label>
        <input id="kyc-photos" className="input" type="file" accept="image/*,video/*" multiple onChange={(e) => setPhotos(Array.from(e.target.files ?? []))} />
      </div>
      <div className="field">
        <label htmlFor="kyc-id">Identity document</label>
        <input id="kyc-id" className="input" type="file" accept="image/*,.pdf" onChange={(e) => setIdDoc(e.target.files?.[0] ?? null)} />
      </div>
      <div className="field">
        <label htmlFor="kyc-bill">Utility bill / proof of address</label>
        <input id="kyc-bill" className="input" type="file" accept="image/*,.pdf" onChange={(e) => setBill(e.target.files?.[0] ?? null)} />
      </div>
      <Notice icon="lock" title="Private verification" desc="Files are uploaded securely and reviewed by the operations team." />
    </Modal>
  );
}
