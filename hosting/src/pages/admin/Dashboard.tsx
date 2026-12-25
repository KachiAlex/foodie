import { useMemo, useState, useEffect, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { AppShell, type WorkspaceNavItem } from "@/components/redesign/shells";
import { OrderDetailModal } from "@/components/redesign/modals";
import {
  Avatar,
  BarChart,
  Btn,
  Empty,
  Food,
  IconBox,
  Kpi,
  Modal,
  Notice,
  PageHead,
  Panel,
  SearchBox,
  Status,
  TablePanel,
  Td,
  TextArea,
  useFmt,
} from "@/components/redesign/ui";
import { imgFor } from "@/components/redesign/cards";
import { useToast } from "@/context/ToastContext";
import {
  approvePayoutRequest,
  triggerVendorAudit,
  getAllVendors,
  verifyVendor,
  getDashboardMetrics,
  getAdminOrders,
  getEscrowTransactions,
  getAdminDisputes,
  resolveDispute,
  flagVendor,
  approveDocument,
  rejectDocument,
  getAdminUsers,
  suspendUser,
  deleteUser,
} from "@/services/adminApi";
import type {
  DashboardMetrics,
  AdminOrder,
  EscrowTransaction,
  AdminDispute,
  AdminVendor,
  AdminUser,
  VendorDocument,
} from "@/services/adminApi";

const ORDER_STATUSES = ["All", "New", "Cooking", "Ready", "Out for delivery", "Delivered", "Disputed", "Cancelled"];
const KYC_STATUSES = ["All", "Pending KYC", "Approved"];
const USER_FILTERS = ["All", "Buyer", "Vendor", "Suspended"];

const vendorState = (v: AdminVendor) => (v.noProfile ? "No profile" : v.verified ? "Approved" : "Pending KYC");
const userState = (u: AdminUser) => (u.verificationStatus === "rejected" ? "Suspended" : "Active");

export function AdminDashboard() {
  const fmt = useFmt();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") ?? "overview";

  /* ── Data ── */
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [adminOrders, setAdminOrders] = useState<AdminOrder[]>([]);
  const [escrowTxns, setEscrowTxns] = useState<EscrowTransaction[]>([]);
  const [adminDisputes, setAdminDisputes] = useState<AdminDispute[]>([]);
  const [adminVendors, setAdminVendors] = useState<AdminVendor[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);

  /* ── Filters ── */
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState("All");
  const [vendorSearch, setVendorSearch] = useState("");
  const [vendorStatus, setVendorStatus] = useState("All");
  const [userSearch, setUserSearch] = useState(searchParams.get("q") ?? "");
  const [userRoleFilter, setUserRoleFilter] = useState("All");
  const [chartMode, setChartMode] = useState("7 days");

  /* ── Busy / modal state ── */
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [activeVendorId, setActiveVendorId] = useState<string | null>(null);
  const [payoutReview, setPayoutReview] = useState<EscrowTransaction | null>(null);
  const [payoutChecked, setPayoutChecked] = useState(false);
  const [disputeReview, setDisputeReview] = useState<AdminDispute | null>(null);
  const [disputeNote, setDisputeNote] = useState("");
  const [confirmUser, setConfirmUser] = useState<AdminUser | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminUser | null>(null);
  const [approvingPayoutId, setApprovingPayoutId] = useState<string | null>(null);
  const [isSchedulingAudit, setIsSchedulingAudit] = useState<string | null>(null);
  const [resolvingDisputeId, setResolvingDisputeId] = useState<string | null>(null);
  const [suspendingUserId, setSuspendingUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [recentAudits, setRecentAudits] = useState<Record<string, string>>({});

  /* ── Per-tab loading ── */
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [loadingVendors, setLoadingVendors] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadingCompliance, setLoadingCompliance] = useState(false);
  const fetchedTabs = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (activeTab !== "overview" || fetchedTabs.current.has("overview")) return;
    fetchedTabs.current.add("overview");
    setLoadingOverview(true);
    getDashboardMetrics()
      .then(setMetrics)
      .catch(() => showToast("Failed to load metrics"))
      .finally(() => setLoadingOverview(false));
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "orders" || fetchedTabs.current.has("orders")) return;
    fetchedTabs.current.add("orders");
    setLoadingOrders(true);
    Promise.allSettled([getAdminOrders().then(setAdminOrders), getEscrowTransactions().then(setEscrowTxns)]).finally(
      () => setLoadingOrders(false)
    );
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "vendors" || fetchedTabs.current.has("vendors")) return;
    fetchedTabs.current.add("vendors");
    setLoadingVendors(true);
    getAllVendors()
      .then(setAdminVendors)
      .catch(() => showToast("Failed to load vendors"))
      .finally(() => setLoadingVendors(false));
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "users" || fetchedTabs.current.has("users")) return;
    fetchedTabs.current.add("users");
    setLoadingUsers(true);
    getAdminUsers()
      .then(setAdminUsers)
      .catch(() => showToast("Failed to load users"))
      .finally(() => setLoadingUsers(false));
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "compliance" || fetchedTabs.current.has("compliance")) return;
    fetchedTabs.current.add("compliance");
    setLoadingCompliance(true);
    Promise.allSettled([
      getAdminDisputes().then(setAdminDisputes),
      escrowTxns.length === 0 ? getEscrowTransactions().then(setEscrowTxns) : Promise.resolve(),
    ]).finally(() => setLoadingCompliance(false));
  }, [activeTab]);

  // Overview snapshot
  useEffect(() => {
    if (activeTab !== "overview") return;
    if (adminOrders.length === 0) getAdminOrders().then(setAdminOrders).catch(() => {});
    if (adminVendors.length === 0) getAllVendors().then(setAdminVendors).catch(() => {});
    if (adminDisputes.length === 0) getAdminDisputes().then(setAdminDisputes).catch(() => {});
    if (escrowTxns.length === 0) getEscrowTransactions().then(setEscrowTxns).catch(() => {});
  }, [activeTab]);

  /* ── Derived ── */
  const payoutQueue = useMemo(() => escrowTxns.filter((t) => t.status !== "completed"), [escrowTxns]);
  const payoutTotal = useMemo(() => payoutQueue.reduce((s, p) => s + Number(p.amount), 0), [payoutQueue]);
  const openDisputes = useMemo(() => adminDisputes.filter((d) => d.status === "open"), [adminDisputes]);
  const pendingVendors = useMemo(() => adminVendors.filter((v) => !v.verified && !v.noProfile), [adminVendors]);
  const suspendedUsers = useMemo(() => adminUsers.filter((u) => u.verificationStatus === "rejected"), [adminUsers]);

  const filteredOrders = useMemo(
    () =>
      adminOrders.filter(
        (o) =>
          [o.id, o.buyer?.name ?? "", o.request?.foodName ?? "", o.status].some((v) =>
            v.toLowerCase().includes(orderSearch.toLowerCase())
          ) && (orderStatus === "All" || o.status.toLowerCase() === orderStatus.toLowerCase())
      ),
    [adminOrders, orderSearch, orderStatus]
  );

  const filteredVendors = useMemo(
    () =>
      adminVendors.filter(
        (v) =>
          [v.user.name, v.user.email, v.kitchenName, v.userId].some((x) =>
            (x ?? "").toLowerCase().includes(vendorSearch.toLowerCase())
          ) && (vendorStatus === "All" || vendorState(v) === vendorStatus)
      ),
    [adminVendors, vendorSearch, vendorStatus]
  );

  const filteredUsers = useMemo(
    () =>
      adminUsers.filter((u) => {
        const matchesRole =
          userRoleFilter === "All" ||
          (userRoleFilter === "Suspended" ? u.verificationStatus === "rejected" : u.role === userRoleFilter.toLowerCase());
        const matchesSearch = [u.name, u.email, u.id].some((v) => v.toLowerCase().includes(userSearch.toLowerCase()));
        return matchesRole && matchesSearch;
      }),
    [adminUsers, userSearch, userRoleFilter]
  );

  /* Real order-activity chart (counts per period) */
  const orderTrend = useMemo(() => {
    const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const now = new Date();
    if (chartMode === "7 days") {
      const buckets = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now);
        d.setDate(now.getDate() - (6 - i));
        return { label: DAY[d.getDay()], key: d.toDateString(), value: 0 };
      });
      adminOrders.forEach((o) => {
        const b = buckets.find((x) => x.key === new Date(o.createdAt).toDateString());
        if (b) b.value += 1;
      });
      return buckets;
    }
    const weeks = ["W1", "W2", "W3", "W4"];
    const totals = [0, 0, 0, 0];
    const cutoff = new Date(now);
    cutoff.setDate(now.getDate() - 28);
    adminOrders.forEach((o) => {
      const d = new Date(o.createdAt);
      if (d < cutoff) return;
      const idx = Math.min(3, Math.floor((now.getTime() - d.getTime()) / 604800000));
      totals[3 - idx] += 1;
    });
    return weeks.map((label, i) => ({ label, value: totals[i] }));
  }, [adminOrders, chartMode]);

  /* ── Handlers (unchanged real logic) ── */
  const handleApprovePayout = async (payoutId: string) => {
    if (approvingPayoutId) return;
    setApprovingPayoutId(payoutId);
    try {
      const response = await approvePayoutRequest(payoutId);
      setEscrowTxns((prev) => prev.map((t) => (t.id === payoutId ? { ...t, status: "completed" } : t)));
      showToast(response.message);
      setPayoutReview(null);
    } catch {
      showToast("Error approving payout");
    } finally {
      setApprovingPayoutId(null);
      setPayoutChecked(false);
    }
  };

  const handleResolveDispute = async (disputeId: string) => {
    if (resolvingDisputeId) return;
    setResolvingDisputeId(disputeId);
    try {
      await resolveDispute(disputeId, disputeNote || "Resolved by admin via dashboard");
      setAdminDisputes((prev) => prev.map((d) => (d.id === disputeId ? { ...d, status: "resolved" } : d)));
      showToast("Dispute resolved");
      setDisputeReview(null);
    } catch {
      showToast("Error resolving dispute");
    } finally {
      setResolvingDisputeId(null);
      setDisputeNote("");
    }
  };

  const handleTriggerAudit = async (vendorId: string) => {
    if (isSchedulingAudit === vendorId) return;
    setIsSchedulingAudit(vendorId);
    try {
      const response = await triggerVendorAudit(vendorId);
      showToast(response.message);
      setRecentAudits((prev) => ({
        ...prev,
        [vendorId]: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      }));
    } catch {
      showToast("Error scheduling audit");
    } finally {
      setIsSchedulingAudit(null);
    }
  };

  const handleVerifyVendor = async (vendorUserId: string) => {
    try {
      await verifyVendor(vendorUserId);
      showToast("Vendor approved successfully");
      setAdminVendors((prev) => prev.map((v) => (v.userId === vendorUserId ? { ...v, verified: true } : v)));
      setActiveVendorId(null);
    } catch {
      showToast("Error verifying vendor");
    }
  };

  const handleSuspendUser = async (userId: string) => {
    if (suspendingUserId) return;
    setSuspendingUserId(userId);
    try {
      await suspendUser(userId, "Suspended by admin");
      setAdminUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, verificationStatus: "rejected" } : u)));
      showToast("User suspended");
      setConfirmUser(null);
    } catch {
      showToast("Failed to suspend user");
    } finally {
      setSuspendingUserId(null);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (deletingUserId) return;
    setDeletingUserId(userId);
    try {
      await deleteUser(userId);
      setAdminUsers((prev) => prev.filter((u) => u.id !== userId));
      showToast("User deleted");
      setConfirmDelete(null);
    } catch {
      showToast("Failed to delete user");
    } finally {
      setDeletingUserId(null);
    }
  };

  /* ── Shared order table ── */
  const ordersTable = (orders: AdminOrder[]) => (
    <TablePanel
      title="All orders"
      sub={`${orders.length} orders`}
      columns={["Order", "Customer", "Date", "Amount", "Status", "Action"]}
      empty={orders.length ? undefined : "No matching orders."}
    >
      {orders.map((o) => (
        <tr key={o.id}>
          <Td label="Order">
            <div className="row">
              <Food img={imgFor(o.id)} className="thumb" />
              <div>
                <strong className="truncate">{o.request?.foodName ?? "Order"}</strong>
                <small>{o.id.slice(-8).toUpperCase()}</small>
              </div>
            </div>
          </Td>
          <Td label="Customer">{o.buyer?.name ?? "—"}</Td>
          <Td label="Date">{new Date(o.createdAt).toLocaleDateString()}</Td>
          <Td label="Amount">
            <span className="price">{fmt(o.totalAmount)}</span>
          </Td>
          <Td label="Status">
            <Status s={o.status} />
          </Td>
          <Td label="Action">
            <Btn v="outline" sm onClick={() => setActiveOrderId(o.id)}>
              View
            </Btn>
          </Td>
        </tr>
      ))}
    </TablePanel>
  );

  const nav: WorkspaceNavItem[] = [
    { label: "Overview", to: "/dashboard/admin", icon: "home" },
    { label: "Orders & payouts", to: "/dashboard/admin?tab=orders", icon: "wallet", badge: payoutQueue.length || undefined },
    { label: "Vendors & KYC", to: "/dashboard/admin?tab=vendors", icon: "shield", badge: pendingVendors.length || undefined },
    { label: "Users", to: "/dashboard/admin?tab=users", icon: "people" },
    { label: "Compliance", to: "/dashboard/admin?tab=compliance", icon: "alert", badge: openDisputes.length || undefined },
  ];
  const activeLabel =
    nav.find((n) => n.to === `/dashboard/admin${activeTab === "overview" ? "" : `?tab=${activeTab}`}`)?.label ?? "Overview";

  const activeVendor = activeVendorId ? adminVendors.find((v) => v.userId === activeVendorId) ?? null : null;
  const activeOrder = activeOrderId ? adminOrders.find((o) => o.id === activeOrderId) ?? null : null;

  return (
    <AppShell role="admin" nav={nav} activeLabel={activeLabel}>
      {/* ═══ OVERVIEW ═══ */}
      {activeTab === "overview" && (
        <>
          <PageHead
            title="Marketplace overview"
            desc="Monitor activity, verify kitchens and manage payout and compliance priorities."
            actions={
              <Btn v="outline" icon="arrow" onClick={() => navigate("/dashboard/admin?tab=orders")}>
                Review operations
              </Btn>
            }
          />
          {loadingOverview ? (
            <Empty icon="chart" title="Loading metrics" desc="Fetching marketplace activity…" />
          ) : (
            <>
              <div className="grid g5">
                <Kpi label="Total requests" value={metrics?.totalRequests ?? "—"} sub="Marketplace activity" icon="requests" />
                <Kpi label="Active proposals" value={metrics?.activeBids ?? "—"} sub="Current proposal records" icon="file" />
                <Kpi label="Escrow held" value={fmt(payoutTotal || metrics?.escrowHeld || 0)} sub="Pending payout records" icon="wallet" />
                <Kpi label="Open disputes" value={metrics?.pendingDisputes ?? openDisputes.length} sub="Needs review" icon="alert" tone="alert" />
                <Kpi label="Pending KYC" value={metrics?.newVendors ?? pendingVendors.length} sub="Kitchens awaiting review" icon="shield" tone="warn" />
              </div>
              <div className="sectiongap">
                <Notice
                  amber
                  icon="alert"
                  title="Priority queue"
                  desc="Review pending verification dossiers and eligible payouts before releasing funds."
                  action={
                    <Btn v="outline" sm icon="arrow" onClick={() => navigate("/dashboard/admin?tab=vendors")}>
                      Open KYC queue
                    </Btn>
                  }
                />
              </div>
              <div className="split sectiongap">
                <BarChart
                  title="Order activity"
                  amount={`${orderTrend.reduce((s, d) => s + d.value, 0)} orders`}
                  values={orderTrend.map((d) => d.value)}
                  labels={orderTrend.map((d) => d.label)}
                  period={chartMode}
                  onPeriod={setChartMode}
                />
                <Panel className="stack">
                  <div className="row between">
                    <h3>Operational queues</h3>
                    <Status s="Review required" />
                  </div>
                  {(
                    [
                      ["shield", "Pending KYC", pendingVendors.length, "/dashboard/admin?tab=vendors"],
                      ["wallet", "Pending payouts", payoutQueue.length, "/dashboard/admin?tab=orders"],
                      ["alert", "Open disputes", openDisputes.length, "/dashboard/admin?tab=compliance"],
                    ] as const
                  ).map(([icn, t, n, r]) => (
                    <div className="listrow" key={t}>
                      <IconBox icon={icn} />
                      <div className="grow">
                        <strong>{t}</strong>
                        <p className="tiny">{n} items</p>
                      </div>
                      <Btn v="outline" sm onClick={() => navigate(r)}>
                        Review
                      </Btn>
                    </div>
                  ))}
                </Panel>
              </div>
              <div className="sectiongap">{ordersTable(adminOrders.slice(0, 10))}</div>
            </>
          )}
        </>
      )}

      {/* ═══ ORDERS & PAYOUTS ═══ */}
      {activeTab === "orders" && (
        <>
          <PageHead title="Orders & payouts" desc="Review marketplace transactions and approve eligible escrow payouts." />
          {loadingOrders ? (
            <Empty icon="orders" title="Loading orders" desc="Fetching transactions…" />
          ) : (
            <>
              <div className="grid g3">
                <Kpi label="Orders" value={adminOrders.length} sub="All records" icon="orders" />
                <Kpi label="Pending payouts" value={payoutQueue.length} sub="Awaiting administrator review" icon="wallet" />
                <Kpi label="Escrow held" value={fmt(payoutTotal)} sub="Awaiting release" icon="lock" />
              </div>
              <div className="sectiongap">
                <div className="filters">
                  <SearchBox value={orderSearch} onChange={setOrderSearch} placeholder="Search orders" />
                  <select className="select" aria-label="Order status" value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}>
                    {ORDER_STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                {ordersTable(filteredOrders)}
              </div>
              <div className="sectiongap">
                <TablePanel
                  title="Payout queue"
                  sub="Only release funds after eligibility checks and dispute review."
                  columns={["Vendor", "Order", "Age", "Amount", "Status", "Action"]}
                  empty={payoutQueue.length ? undefined : "No pending payouts."}
                >
                  {payoutQueue.map((t) => (
                    <tr key={t.id}>
                      <Td label="Vendor">{t.vendor?.name ?? "Unknown"}</Td>
                      <Td label="Order">{t.id.slice(-8).toUpperCase()}</Td>
                      <Td label="Age">{new Date(t.createdAt).toLocaleDateString()}</Td>
                      <Td label="Amount">
                        <span className="price">{fmt(t.amount)}</span>
                      </Td>
                      <Td label="Status">
                        <Status s={t.status === "pending" ? "Ready" : t.status} />
                      </Td>
                      <Td label="Action">
                        {t.status !== "completed" ? (
                          <Btn
                            v="outline"
                            sm
                            onClick={() => {
                              setPayoutChecked(false);
                              setPayoutReview(t);
                            }}
                          >
                            Review payout
                          </Btn>
                        ) : (
                          "—"
                        )}
                      </Td>
                    </tr>
                  ))}
                </TablePanel>
              </div>
            </>
          )}
        </>
      )}

      {/* ═══ VENDORS & KYC ═══ */}
      {activeTab === "vendors" && (
        <>
          <PageHead title="Vendors & verification" desc="Maintain marketplace trust by reviewing kitchens and identity records." />
          {loadingVendors ? (
            <Empty icon="shield" title="Loading vendors" desc="Fetching vendor records…" />
          ) : (
            <>
              <div className="grid g3">
                <Kpi label="Registered vendors" value={adminVendors.length} sub="Vendor records" icon="people" />
                <Kpi label="Pending KYC" value={pendingVendors.length} sub="Review documents" icon="shield" tone="warn" />
                <Kpi label="Approved" value={adminVendors.filter((v) => v.verified).length} sub="Verified kitchens" icon="check" />
              </div>
              <div className="filters sectiongap">
                <SearchBox value={vendorSearch} onChange={setVendorSearch} placeholder="Search vendor or kitchen" />
                <select className="select" aria-label="KYC status" value={vendorStatus} onChange={(e) => setVendorStatus(e.target.value)}>
                  {KYC_STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <TablePanel title="Vendor registry" columns={["Vendor", "Kitchen", "Location", "Verification", "Action"]}>
                {filteredVendors.map((v) => (
                  <tr key={v.userId}>
                    <Td label="Vendor">
                      <div className="row">
                        <Avatar name={v.user.name} />
                        <div>
                          <strong>{v.user.name}</strong>
                          <small>{v.user.email}</small>
                        </div>
                      </div>
                    </Td>
                    <Td label="Kitchen">{v.kitchenName || "—"}</Td>
                    <Td label="Location">{[v.city, v.state].filter(Boolean).join(", ") || "—"}</Td>
                    <Td label="Verification">
                      <Status s={vendorState(v)} />
                    </Td>
                    <Td label="Action">
                      <div className="row gap8 wrap">
                        {!v.noProfile ? (
                          <Btn v="outline" sm onClick={() => setActiveVendorId(v.userId)}>
                            Review dossier
                          </Btn>
                        ) : (
                          <span className="tiny">Setup incomplete</span>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </TablePanel>
              {filteredVendors.length === 0 ? (
                <div className="sectiongap">
                  <Empty icon="people" title="No vendors found" desc={vendorSearch ? `No vendors match "${vendorSearch}"` : "No vendors registered yet."} />
                </div>
              ) : null}
            </>
          )}
        </>
      )}

      {/* ═══ USERS ═══ */}
      {activeTab === "users" && (
        <>
          <PageHead title="User management" desc="Review buyer and vendor accounts, and manage account access." />
          {loadingUsers ? (
            <Empty icon="people" title="Loading users" desc="Fetching accounts…" />
          ) : (
            <>
              <div className="grid g4">
                <Kpi label="All users" value={adminUsers.length} sub="Platform records" icon="people" />
                <Kpi label="Buyers" value={adminUsers.filter((u) => u.role === "buyer").length} sub="Consumer accounts" icon="user" />
                <Kpi label="Vendors" value={adminUsers.filter((u) => u.role === "vendor").length} sub="Chef accounts" icon="fork" />
                <Kpi label="Suspended" value={suspendedUsers.length} sub="Access restricted" icon="shield" />
              </div>
              <div className="filters sectiongap">
                <SearchBox value={userSearch} onChange={setUserSearch} placeholder="Search names or emails" />
                <select className="select" aria-label="User role" value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)}>
                  {USER_FILTERS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <TablePanel
                title="Account directory"
                columns={["User", "Role", "Status", "Orders", "Joined", "Action"]}
                empty={filteredUsers.length ? undefined : "No users match current filters."}
              >
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <Td label="User">
                      <div className="row">
                        <Avatar name={u.name} />
                        <div>
                          <strong>{u.name}</strong>
                          <small>{u.email}</small>
                          {u.vendorProfile ? <small>{u.vendorProfile.kitchenName}</small> : null}
                        </div>
                      </div>
                    </Td>
                    <Td label="Role">
                      <Status s={u.role} />
                    </Td>
                    <Td label="Status">
                      <Status s={userState(u)} />
                    </Td>
                    <Td label="Orders">
                      {u.role === "vendor" && u.vendorProfile ? u.vendorProfile.totalOrders : u._count.ordersAsBuyer}
                    </Td>
                    <Td label="Joined">{new Date(u.createdAt).toLocaleDateString()}</Td>
                    <Td label="Action">
                      <div className="row gap8">
                        {u.role !== "admin" && u.verificationStatus !== "rejected" ? (
                          <Btn v="outline" sm onClick={() => setConfirmUser(u)}>
                            Suspend
                          </Btn>
                        ) : null}
                        {u.role !== "admin" ? (
                          <Btn v="danger" sm onClick={() => setConfirmDelete(u)}>
                            Delete
                          </Btn>
                        ) : null}
                      </div>
                    </Td>
                  </tr>
                ))}
              </TablePanel>
            </>
          )}
        </>
      )}

      {/* ═══ COMPLIANCE ═══ */}
      {activeTab === "compliance" && (
        <>
          <PageHead title="Compliance & disputes" desc="Investigate reported order issues and maintain marketplace standards." />
          {loadingCompliance ? (
            <Empty icon="shield" title="Loading disputes" desc="Fetching compliance data…" />
          ) : (
            <>
              <div className="grid g3">
                <Kpi label="Open disputes" value={openDisputes.length} sub="Awaiting investigation" icon="alert" tone="alert" />
                <Kpi label="Resolved" value={adminDisputes.filter((d) => d.status !== "open").length} sub="Closed cases" icon="check" />
                <Kpi label="Payout backlog" value={payoutQueue.length} sub="Eligible payouts require review" icon="wallet" />
              </div>
              <div className="sectiongap">
                <Notice
                  amber
                  icon="shield"
                  title="Review evidence before resolution"
                  desc="Record the reason for every resolution and verify the order and associated payment."
                />
              </div>
              <div className="sectiongap">
                <TablePanel
                  title="Dispute queue"
                  sub={`${adminDisputes.length} total · ${openDisputes.length} open`}
                  columns={["Case", "Issue", "Reported by", "Reported date", "Status", "Action"]}
                  empty={adminDisputes.length ? undefined : "No disputes found."}
                >
                  {adminDisputes.map((d) => (
                    <tr key={d.id}>
                      <Td label="Case">
                        <strong>{d.id.slice(-8).toUpperCase()}</strong>
                        <small>Order {d.order?.id?.slice(-8).toUpperCase() ?? "—"}</small>
                      </Td>
                      <Td label="Issue">{d.reason}</Td>
                      <Td label="Reported by">{d.openedBy?.name ?? "Unknown"}</Td>
                      <Td label="Reported date">{new Date(d.openedAt).toLocaleDateString()}</Td>
                      <Td label="Status">
                        <Status s={d.status} />
                      </Td>
                      <Td label="Action">
                        <Btn
                          v="outline"
                          sm
                          onClick={() => {
                            setDisputeNote("");
                            setDisputeReview(d);
                          }}
                        >
                          Review case
                        </Btn>
                      </Td>
                    </tr>
                  ))}
                </TablePanel>
              </div>
            </>
          )}
        </>
      )}

      {/* ── Order detail ── */}
      {activeOrder ? (
        <OrderDetailModal
          order={{
            id: activeOrder.id,
            chef: activeOrder.request?.foodName ?? "—",
            dishes: activeOrder.request?.foodName ?? "—",
            amount: activeOrder.totalAmount,
            eta: new Date(activeOrder.createdAt).toLocaleString(),
            status: activeOrder.status,
            buyer: activeOrder.buyer?.name,
          }}
          isBuyer={false}
          onClose={() => setActiveOrderId(null)}
        />
      ) : null}

      {/* ── Payout review ── */}
      {payoutReview ? (
        <Modal
          open
          onClose={() => setPayoutReview(null)}
          title="Review escrow payout"
          footer={
            <>
              <Btn v="outline" onClick={() => setPayoutReview(null)}>
                Cancel
              </Btn>
              <Btn
                v="primary"
                disabled={!payoutChecked || approvingPayoutId === payoutReview.id}
                onClick={() => handleApprovePayout(payoutReview.id)}
              >
                {approvingPayoutId === payoutReview.id ? "Releasing…" : "Approve payout"}
              </Btn>
            </>
          }
        >
          <Panel>
            <h3>{payoutReview.vendor?.name ?? "Unknown vendor"}</h3>
            <p>
              {payoutReview.id.slice(-8).toUpperCase()} · {new Date(payoutReview.createdAt).toLocaleDateString()} pending
            </p>
            <div className="price" style={{ fontSize: 30, marginTop: 12 }}>
              {fmt(payoutReview.amount)}
            </div>
          </Panel>
          <Notice
            amber
            icon="shield"
            title="Release requires verification"
            desc="Confirm delivery and that no unresolved dispute exists for this order."
          />
          <label className="check">
            <input type="checkbox" checked={payoutChecked} onChange={(e) => setPayoutChecked(e.target.checked)} /> I have reviewed the order
            and payout eligibility.
          </label>
        </Modal>
      ) : null}

      {/* ── Dispute review ── */}
      {disputeReview ? (
        <Modal
          open
          onClose={() => setDisputeReview(null)}
          title={`Dispute ${disputeReview.id.slice(-8).toUpperCase()}`}
          footer={
            <>
              <Btn v="outline" onClick={() => setDisputeReview(null)}>
                Close
              </Btn>
              {disputeReview.status === "open" ? (
                <Btn
                  v="primary"
                  disabled={resolvingDisputeId === disputeReview.id}
                  onClick={() => handleResolveDispute(disputeReview.id)}
                >
                  {resolvingDisputeId === disputeReview.id ? "Resolving…" : "Resolve case"}
                </Btn>
              ) : null}
            </>
          }
        >
          <div className="row between">
            <h3>{disputeReview.reason}</h3>
            <Status s={disputeReview.status} />
          </div>
          <p>
            Reported by {disputeReview.openedBy?.name ?? "Unknown"} · {new Date(disputeReview.openedAt).toLocaleDateString()} · Order{" "}
            {disputeReview.order?.id?.slice(-8).toUpperCase() ?? "—"}
          </p>
          <TextArea
            label="Resolution notes"
            placeholder="Record the investigation and decision"
            value={disputeNote}
            onChange={(e) => setDisputeNote(e.target.value)}
          />
        </Modal>
      ) : null}

      {/* ── Vendor dossier ── */}
      {activeVendor ? (
        <VendorDossierModal
          vendor={activeVendor}
          onClose={() => setActiveVendorId(null)}
          onVerify={handleVerifyVendor}
          onAudit={handleTriggerAudit}
          auditing={isSchedulingAudit === activeVendor.userId}
          audited={Boolean(recentAudits[activeVendor.userId])}
        />
      ) : null}

      {/* ── Suspend confirm ── */}
      {confirmUser ? (
        <Modal
          open
          onClose={() => setConfirmUser(null)}
          title="Suspend account"
          footer={
            <>
              <Btn v="outline" onClick={() => setConfirmUser(null)}>
                Cancel
              </Btn>
              <Btn v="primary" disabled={suspendingUserId === confirmUser.id} onClick={() => handleSuspendUser(confirmUser.id)}>
                {suspendingUserId === confirmUser.id ? "Suspending…" : "Suspend user"}
              </Btn>
            </>
          }
        >
          <p>
            Suspend <strong>{confirmUser.name}</strong> ({confirmUser.email})? They will lose access to the marketplace until reinstated.
          </p>
        </Modal>
      ) : null}

      {/* ── Delete confirm ── */}
      {confirmDelete ? (
        <Modal
          open
          onClose={() => setConfirmDelete(null)}
          title="Delete account"
          footer={
            <>
              <Btn v="outline" onClick={() => setConfirmDelete(null)}>
                Cancel
              </Btn>
              <Btn v="danger" disabled={deletingUserId === confirmDelete.id} onClick={() => handleDeleteUser(confirmDelete.id)}>
                {deletingUserId === confirmDelete.id ? "Deleting…" : "Delete permanently"}
              </Btn>
            </>
          }
        >
          <Notice
            amber
            icon="alert"
            title="This action cannot be undone"
            desc={`Permanently delete ${confirmDelete.name} (${confirmDelete.email}) and remove their access?`}
          />
        </Modal>
      ) : null}
    </AppShell>
  );
}

/* ── Verification dossier modal ────────────────────────────────────────── */

function VendorDossierModal({
  vendor,
  onClose,
  onVerify,
  onAudit,
  auditing,
  audited,
}: {
  vendor: AdminVendor;
  onClose: () => void;
  onVerify: (userId: string) => void;
  onAudit: (userId: string) => void;
  auditing: boolean;
  audited: boolean;
}) {
  const { showToast } = useToast();
  const [flagging, setFlagging] = useState(false);
  const [documents, setDocuments] = useState<VendorDocument[]>(vendor.documents ?? []);
  const [reviewingDocId, setReviewingDocId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const handleFlag = async () => {
    if (flagging) return;
    setFlagging(true);
    try {
      await flagVendor(vendor.userId, "Flagged from dossier review");
      showToast("Vendor flagged successfully.");
    } catch {
      showToast("Failed to flag vendor.");
    } finally {
      setFlagging(false);
    }
  };

  const handleApproveDoc = async (docId: string) => {
    if (reviewingDocId) return;
    setReviewingDocId(docId);
    try {
      await approveDocument(docId);
      setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, status: "approved" } : d)));
      showToast("Document approved.");
    } catch {
      showToast("Failed to approve document.");
    } finally {
      setReviewingDocId(null);
    }
  };

  const handleRejectDoc = async (docId: string, reason?: string) => {
    if (reviewingDocId) return;
    setReviewingDocId(docId);
    try {
      await rejectDocument(docId, reason || undefined);
      setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, status: "rejected" } : d)));
      setRejectingId(null);
      setRejectReason("");
      showToast("Document rejected.");
    } catch {
      showToast("Failed to reject document.");
    } finally {
      setReviewingDocId(null);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Verification dossier"
      footer={
        <>
          <Btn v="danger" disabled={flagging} onClick={handleFlag}>
            {flagging ? "Flagging…" : "Flag vendor"}
          </Btn>
          {!vendor.verified ? (
            <Btn v="primary" onClick={() => onVerify(vendor.userId)}>
              Approve vendor
            </Btn>
          ) : null}
        </>
      }
    >
      <div className="row">
        <Avatar name={vendor.user.name} />
        <div className="grow">
          <h3>{vendor.user.name}</h3>
          <p>
            {vendor.kitchenName || "Kitchen not set"} · {[vendor.city, vendor.state].filter(Boolean).join(", ") || "—"}
          </p>
        </div>
        <Status s={vendorState(vendor)} />
      </div>
      <p>{vendor.user.email}</p>
      <p className="tiny">
        {vendor.streetAddress}
        {vendor.landmark ? ` · ${vendor.landmark}` : ""} · {vendor.totalOrders} orders
      </p>
      <h3>Documents for review</h3>
      {documents.length === 0 ? (
        <p className="tiny">No documents submitted.</p>
      ) : (
        documents.map((doc) => (
          <div className="docrow" key={doc.id}>
            <IconBox icon="file" />
            <div className="grow">
              <a href={doc.url} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>
                <strong style={{ textTransform: "capitalize" }}>{doc.type.replace(/_/g, " ")}</strong>
              </a>
              <p className="tiny">Uploaded {new Date(doc.uploadedAt).toLocaleDateString()}</p>
            </div>
            <Status s={doc.status} />
            {doc.status === "pending" ? (
              rejectingId === doc.id ? (
                <div className="stack" style={{ flexBasis: "100%", gap: 6 }}>
                  <textarea
                    className="input"
                    placeholder="Reason for rejection (visible to the vendor)"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    rows={2}
                  />
                  <div className="row">
                    <Btn v="danger" sm disabled={reviewingDocId === doc.id} onClick={() => handleRejectDoc(doc.id, rejectReason)}>
                      Confirm reject
                    </Btn>
                    <Btn v="ghost" sm onClick={() => { setRejectingId(null); setRejectReason(""); }}>
                      Cancel
                    </Btn>
                  </div>
                </div>
              ) : (
                <>
                  <Btn v="outline" sm disabled={reviewingDocId === doc.id} onClick={() => handleApproveDoc(doc.id)}>
                    Approve
                  </Btn>
                  <Btn v="outline" sm disabled={reviewingDocId === doc.id} onClick={() => setRejectingId(doc.id)}>
                    Reject
                  </Btn>
                </>
              )
            ) : null}
          </div>
        ))
      )}
      <Notice
        amber
        icon="shield"
        title="Verification decision"
        desc="Confirm the documents match the kitchen address before approving this vendor."
      />
      <Btn v="outline" icon="shield" disabled={auditing || audited} onClick={() => onAudit(vendor.userId)}>
        {auditing ? "Scheduling…" : audited ? "Audit scheduled" : "Trigger kitchen audit"}
      </Btn>
    </Modal>
  );
}
