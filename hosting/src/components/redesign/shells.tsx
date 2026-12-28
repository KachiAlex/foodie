import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Avatar,
  Btn,
  Empty,
  Ic,
  Modal,
  Notice,
  SearchBox,
  type IconName,
} from "@/components/redesign/ui";
import { Brand } from "@/components/redesign/ui";
import { useAuth } from "@/context/AuthContext";
import { resendVerification } from "@/services/authApi";
import { useApp } from "@/context/AppContext";
import type { Role } from "@/context/RoleContext";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type Notification,
} from "@/services/notificationApi";
import { useToast } from "@/context/ToastContext";

/* ── Public footer ─────────────────────────────────────────────────────── */

export function SiteFooter({ withBottom }: { withBottom?: boolean }) {
  return (
    <footer className={`footer ${withBottom ? "with-bottom" : ""}`}>
      <div className="footer-inner">
        <div>
          <Brand />
          <p style={{ marginTop: 15 }}>Good food, made by people in your community.</p>
        </div>
        <div>
          <h3>Discover</h3>
          <Link to="/community/vendor-market"><button type="button">Explore kitchens</button></Link>
          <Link to="/community/buyer-market"><button type="button">Food requests</button></Link>
          <Link to="/community"><button type="button">Community</button></Link>
        </div>
        <div>
          <h3>For chefs</h3>
          <Link to="/auth/sign-up?role=vendor"><button type="button">Become a chef</button></Link>
          <Link to="/dashboard/vendor"><button type="button">Vendor workspace</button></Link>
        </div>
        <div>
          <h3>Your account</h3>
          <Link to="/auth/sign-in"><button type="button">Sign in</button></Link>
          <Link to="/dashboard/buyer?tab=orders"><button type="button">My orders</button></Link>
          <Link to="/dashboard/buyer"><button type="button">Buyer workspace</button></Link>
        </div>
      </div>
    </footer>
  );
}

/* ── Mobile bottom navigation ──────────────────────────────────────────── */

const publicTabs: [string, string, IconName][] = [
  ["Home", "/", "home"],
  ["Explore", "/community/vendor-market", "market"],
  ["Requests", "/community/buyer-market", "requests"],
  ["Community", "/community", "people"],
];

const roleTabs: Record<Role, [string, string, IconName][]> = {
  buyer: [
    ["Overview", "/dashboard/buyer", "home"],
    ["Requests", "/dashboard/buyer?tab=requests", "requests"],
    ["Orders", "/dashboard/buyer?tab=orders", "orders"],
    ["Explore", "/community/vendor-market", "market"],
  ],
  vendor: [
    ["Overview", "/dashboard/vendor", "home"],
    ["Requests", "/dashboard/vendor?tab=requests", "requests"],
    ["Orders", "/dashboard/vendor?tab=orders", "orders"],
    ["Menu", "/dashboard/vendor?tab=menu", "fork"],
    ["More", "__more", "menu"],
  ],
  admin: [
    ["Overview", "/dashboard/admin", "home"],
    ["Orders", "/dashboard/admin?tab=orders", "wallet"],
    ["Vendors", "/dashboard/admin?tab=vendors", "shield"],
    ["More", "__more", "menu"],
  ],
};

export function MobileBottomNav({ mode, onMore }: { mode: "public" | Role; onMore?: () => void }) {
  const location = useLocation();
  const { requests } = useApp();
  const items = mode === "public" ? publicTabs : roleTabs[mode];
  const collecting = requests.filter((r) => r.status === "collecting_bids").length;

  const isActive = (to: string) => {
    const [path, query] = to.split("?");
    const tab = new URLSearchParams(query ?? "").get("tab");
    if (path !== location.pathname) return false;
    if (tab !== null) return (new URLSearchParams(location.search).get("tab") ?? "overview") === tab;
    return !new URLSearchParams(location.search).get("tab");
  };

  return (
    <nav aria-label="Mobile navigation" className={`mobile-bottom ${mode === "public" ? "public-bottom" : ""}`}>
      {items.map(([label, to, icon]) => {
        const active = isActive(to);
        const inner = (
          <>
            <Ic n={icon} />
            {to.includes("tab=requests") && mode === "buyer" && collecting > 0 ? <span className="mobile-dot" /> : null}
            <span>{label}</span>
          </>
        );
        if (to === "__more") {
          return (
            <button key={label} type="button" className={`mobile-tab ${active ? "active" : ""}`} onClick={onMore}>
              {inner}
            </button>
          );
        }
        return (
          <Link key={label} to={to} className={`mobile-tab ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
            {inner}
          </Link>
        );
      })}
    </nav>
  );
}

/* ── Public shell ──────────────────────────────────────────────────────── */

const publicLinks: [string, string][] = [
  ["/community/vendor-market", "Explore food"],
  ["/community/buyer-market", "Food requests"],
  ["/community", "Community"],
];

const authRoutes = ["/auth/sign-in", "/auth/sign-up", "/auth/forgot-password"];

export function PublicShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAuthPage = authRoutes.includes(location.pathname);

  return (
    <>
      <header className="publicnav">
        <div className="wrapnav">
          <Brand />
          <nav className="navlinks">
            {publicLinks.map(([to, label]) => (
              <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "active" : "")}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="navloc row gap8">
            <Ic n="pin" c="s" /> Delivering in Lagos
          </div>
          <button aria-label="Open mobile menu" className="headericon pubmobile" onClick={() => setMobileMenuOpen(true)}>
            <Ic n="menu" />
          </button>
          <div className="nav-auth row gap8">
            {user ? (
              <>
                <Btn v="outline" sm onClick={() => navigate(`/dashboard/${user.role}`)}>
                  Dashboard
                </Btn>
                <Avatar name={user.name} onClick={() => navigate(`/dashboard/${user.role}`)} label="Your workspace" />
              </>
            ) : (
              <>
                <Btn v="outline" sm onClick={() => navigate("/auth/sign-in")}>
                  Sign in
                </Btn>
                <Btn v="primary" sm onClick={() => navigate("/auth/sign-up")}>
                  Join ChopVela
                </Btn>
              </>
            )}
          </div>
        </div>
      </header>
      <main className={`public-content ${isAuthPage ? "" : "with-bottom"}`}>{children}</main>
      <SiteFooter withBottom={!isAuthPage} />
      {!isAuthPage && <MobileBottomNav mode="public" />}
      <Modal open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} title="Explore ChopVela">
        <div className="stack">
          {[["/community/vendor-market", "Explore food"], ["/community/buyer-market", "Food requests"], ["/community", "Community"], ["/auth/sign-in", "Sign in"], ["/auth/sign-up", "Join ChopVela"]].map(
            ([to, label]) => (
              <Btn key={to} v="outline" full onClick={() => { setMobileMenuOpen(false); navigate(to); }}>
                {label}
              </Btn>
            )
          )}
        </div>
      </Modal>
    </>
  );
}

/* ── Workspace shell ───────────────────────────────────────────────────── */

export interface WorkspaceNavItem {
  label: string;
  to: string;
  icon: IconName;
  badge?: number;
}

const workspaceMeta: Record<Role, { name: string; workspace: string }> = {
  buyer: { name: "Buyer", workspace: "Personal account" },
  vendor: { name: "Vendor", workspace: "Kitchen" },
  admin: { name: "Admin", workspace: "Marketplace operations" },
};

export function AppShell({
  role,
  nav,
  activeLabel,
  children,
}: {
  role: Role;
  nav: WorkspaceNavItem[];
  activeLabel: string;
  children: ReactNode;
}) {
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sideOpen, setSideOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [headSearch, setHeadSearch] = useState("");

  const meta = workspaceMeta[role];
  const unread = notifications.filter((n) => !n.read).length;

  const loadNotifications = useCallback(async () => {
    try {
      setNotifications(await fetchNotifications());
    } catch {
      /* silent */
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, [loadNotifications]);

  useEffect(() => {
    setSideOpen(false);
  }, [location.pathname, location.search]);

  const handleLogout = () => {
    signOut();
    navigate("/auth/sign-in", { replace: true });
  };

  const workspaceSearch = (q: string) => {
    const term = q.trim();
    if (role === "admin") navigate(`/dashboard/admin?tab=users${term ? `&q=${encodeURIComponent(term)}` : ""}`);
    else if (role === "vendor") navigate(`/dashboard/vendor?tab=requests${term ? `&q=${encodeURIComponent(term)}` : ""}`);
    else navigate(`/community/vendor-market${term ? `?search=${encodeURIComponent(term)}` : ""}`);
  };

  const isActive = (to: string) => {
    const [path, query] = to.split("?");
    if (path !== location.pathname) return false;
    const tab = new URLSearchParams(query ?? "").get("tab") ?? "overview";
    return (new URLSearchParams(location.search).get("tab") ?? "overview") === tab;
  };

  useEffect(() => {
    if (!sideOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [sideOpen]);

  const sidebarBody = (
    <>
      <div className="sidebar-top row between">
        <Brand />
        <button className="sidebar-close" aria-label="Close menu" onClick={() => setSideOpen(false)}>
          <Ic n="close" />
        </button>
      </div>
      <div className="workspace row">
        <Avatar name={user?.name ?? meta.name} sm />
        <div className="grow">
          <strong style={{ fontSize: 12 }}>{meta.workspace}</strong>
          <p className="tiny">{meta.name} workspace</p>
        </div>
      </div>
      <div className="navgroup">Workspace</div>
      <nav className="sidenav">
        {nav.map((item) => (
          <button key={item.to} className={isActive(item.to) ? "active" : ""} onClick={() => navigate(item.to)}>
            <Ic n={item.icon} />
            {item.label}
            {item.badge ? <span className="navcount">{item.badge}</span> : null}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="navgroup">Marketplace</div>
        <nav className="sidenav">
          <button onClick={() => navigate("/community/vendor-market")}>
            <Ic n="market" /> Explore food
          </button>
          <button onClick={() => navigate("/community")}>
            <Ic n="people" /> Community
          </button>
          <button onClick={handleLogout}>
            <Ic n="logout" /> Sign out
          </button>
        </nav>
      </div>
    </>
  );

  return (
    <div className="app-shell has-mobile-nav">
      <div className={`mobile-nav-shade ${sideOpen ? "show" : ""}`} onClick={() => setSideOpen(false)} />
      <aside className={`sidebar ${sideOpen ? "open" : ""}`} id="sidebar">
        {sidebarBody}
      </aside>
      <main className="workspace-main">
        <header className="app-header">
          <button aria-label="Open menu" className="headericon mobilemenu" onClick={() => setSideOpen(true)}>
            <Ic n="menu" />
          </button>
          <span className="headercontext">
            Workspace <span style={{ margin: "0 6px" }}>/</span> <strong style={{ color: "var(--ink)" }}>{activeLabel}</strong>
          </span>
          <span className="appflag">{meta.name} workspace</span>
          <SearchBox
            id="headsearch"
            value={headSearch}
            onChange={setHeadSearch}
            onEnter={workspaceSearch}
            placeholder={role === "admin" ? "Search records" : "Search marketplace"}
          />
          <button className="headericon" aria-label="Notifications" onClick={() => setNotifOpen(true)}>
            <Ic n="bell" />
            {unread > 0 ? <span className="red-dot" /> : null}
          </button>
          <Avatar name={user?.name ?? meta.name} onClick={() => setAccountOpen(true)} label="Account menu" />
        </header>
        <div className="app-content">
          {user && user.emailVerified === false ? <EmailVerifyBanner email={user.email} /> : null}
          {children}
        </div>
      </main>
      <MobileBottomNav mode={role} onMore={() => setSideOpen(true)} />

      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Notifications"
        footer={
          <Btn
            v="outline"
            onClick={async () => {
              try {
                await markAllNotificationsRead();
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                setNotifOpen(false);
                showToast("Notifications marked read");
              } catch {
                showToast("Could not update notifications");
              }
            }}
          >
            Mark all as read
          </Btn>
        }
      >
        <div className="stack">
          {notifications.length === 0 ? (
            <Empty icon="bell" title="You're up to date" desc="No unread notifications." />
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                className="listrow"
                style={{ width: "100%", textAlign: "left", background: "none", border: 0, borderBottom: "1px solid var(--line)", cursor: "pointer" }}
                onClick={async () => {
                  try {
                    await markNotificationRead(n.id);
                    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
                  } catch {
                    /* silent */
                  }
                }}
              >
                <span className="iconbox">
                  <Ic n={n.read ? "check" : "bell"} />
                </span>
                <div className="grow">
                  <strong>{n.title}</strong>
                  <p className="tiny">{n.body}</p>
                  <small>{new Date(n.createdAt).toLocaleString()}</small>
                </div>
                {!n.read ? <span className="pill orange">New</span> : null}
              </button>
            ))
          )}
        </div>
      </Modal>

      <Modal open={accountOpen} onClose={() => setAccountOpen(false)} title="Your account"
        footer={<Btn v="outline" onClick={handleLogout}>Sign out</Btn>}>
        <div className="row">
          <Avatar name={user?.name ?? meta.name} />
          <div>
            <strong>{user?.name ?? "Account"}</strong>
            <p>
              {meta.name} workspace · {user?.email ?? ""}
            </p>
            {user?.emailVerified ? (
              <p className="tiny" style={{ color: "var(--green, #16a34a)", display: "flex", alignItems: "center", gap: 4 }}>
                <Ic n="check" /> Email verified
              </p>
            ) : null}
          </div>
        </div>
        {user?.role === "vendor" && user.verificationStatus !== "verified" ? (
          <Notice amber icon="shield" title="Verification pending" desc="Complete kitchen verification to unlock bidding and menu management." />
        ) : null}
      </Modal>
    </div>
  );
}

function EmailVerifyBanner({ email }: { email: string }) {
  const { showToast } = useToast();
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);
  if (dismissed) return null;
  const resend = async () => {
    setSending(true);
    try {
      await resendVerification();
      showToast("Verification email sent — check your inbox.");
    } catch {
      showToast("Could not send verification email right now.");
    } finally {
      setSending(false);
    }
  };
  return (
    <Notice
      amber
      icon="mail"
      title="Verify your email address"
      desc={`We sent a confirmation link to ${email}. Verify to keep your account secure.`}
      action={
        <div className="row" style={{ gap: 8 }}>
          <Btn v="outline" sm onClick={resend} disabled={sending}>
            {sending ? "Sending…" : "Resend link"}
          </Btn>
          <Btn v="ghost" sm onClick={() => setDismissed(true)}>
            Dismiss
          </Btn>
        </div>
      }
    />
  );
}
