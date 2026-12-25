import { forwardRef, useEffect, useRef, useState } from "react";
import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { Link } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Heart,
  Home,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Truck,
  Users,
  User,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import { useCurrency } from "@/context/CurrencyContext";

/* ── Icons ─────────────────────────────────────────────────────────────── */

const iconMap = {
  home: Home,
  market: Store,
  requests: ClipboardList,
  orders: ShoppingBag,
  menu: Menu,
  wallet: Wallet,
  pin: MapPin,
  search: Search,
  bell: Bell,
  shield: ShieldCheck,
  lock: Lock,
  fork: UtensilsCrossed,
  chevron: ChevronRight,
  arrow: ArrowRight,
  plus: Plus,
  check: Check,
  close: X,
  clock: Clock,
  people: Users,
  user: User,
  mail: Mail,
  file: FileText,
  edit: Pencil,
  filter: SlidersHorizontal,
  spark: Sparkles,
  star: Star,
  heart: Heart,
  alert: AlertTriangle,
  logout: LogOut,
  truck: Truck,
  chart: BarChart3,
  settings: Settings,
} as const;

export type IconName = keyof typeof iconMap;

export function Ic({ n, c = "" }: { n: IconName; c?: string }) {
  const Cmp = iconMap[n] ?? Home;
  return <Cmp className={`icon ${c}`} aria-hidden="true" />;
}

/* ── Helpers ───────────────────────────────────────────────────────────── */

export function useFmt() {
  const { symbol } = useCurrency();
  return (n: number) => `${symbol}${Number(n).toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
}

/* ── Brand ─────────────────────────────────────────────────────────────── */

export function Brand() {
  return (
    <Link to="/" className="brand" aria-label="ChopVela home">
      <img src="/brand-logo.png" alt="ChopVela" className="brandlogo" />
    </Link>
  );
}

/* ── Buttons & links ───────────────────────────────────────────────────── */

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  v?: "primary" | "outline" | "ghost" | "danger" | "";
  sm?: boolean;
  full?: boolean;
  icon?: IconName;
}

export const Btn = forwardRef<HTMLButtonElement, BtnProps>(function Btn(
  { v = "", sm, full, icon, className = "", children, type = "button", ...rest },
  ref
) {
  const cls = ["btn", v, sm ? "sm" : "", full ? "full" : "", className].filter(Boolean).join(" ");
  return (
    <button ref={ref} type={type} className={cls} {...rest}>
      {children}
      {icon ? <Ic n={icon} c="s" /> : null}
    </button>
  );
});

export function TextLink({
  to,
  onClick,
  children,
  className = "",
}: {
  to?: string;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  if (to) {
    return (
      <Link to={to} className={`textlink ${className}`}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={`textlink ${className}`} onClick={onClick}>
      {children}
    </button>
  );
}

/* ── Pills & status ────────────────────────────────────────────────────── */

export type PillColor = "" | "green" | "amber" | "blue" | "red" | "orange";

export function Pill({ label, color = "" }: { label: ReactNode; color?: PillColor }) {
  return <span className={`pill ${color}`}>{label}</span>;
}

export function statusColor(s: string): PillColor {
  if (/Delivered|Approved|Verified|Paid|Resolved|Accepted|Selected|Available|Active|fulfilled/i.test(s)) return "green";
  if (/Rejected|Disputed|Suspended|Cancelled|Flagged|Failed/i.test(s)) return "red";
  if (/Cooking|Transit|In progress|Out for|Ready|New/i.test(s)) return "blue";
  return "amber";
}

export function Status({ s }: { s: string }) {
  return <Pill label={s} color={statusColor(s)} />;
}

/* ── Surfaces ──────────────────────────────────────────────────────────── */

export function Panel({
  children,
  className = "",
  nopad,
  flat,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { nopad?: boolean; flat?: boolean }) {
  return (
    <div className={["panel", nopad ? "nopad" : "", flat ? "flat" : "", className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </div>
  );
}

export function PageHead({ title, desc, actions }: { title: string; desc?: string; actions?: ReactNode }) {
  return (
    <div className="pagehead">
      <div>
        <h1>{title}</h1>
        {desc ? <p>{desc}</p> : null}
      </div>
      <div className="row wrap">{actions}</div>
    </div>
  );
}

export function SectionHead({ title, desc, action }: { title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="sectionhead">
      <div>
        <h2>{title}</h2>
        {desc ? <p>{desc}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Crumb({ children }: { children: ReactNode }) {
  return <div className="crumb">{children}</div>;
}

export function IconBox({ icon, large }: { icon: IconName; large?: boolean }) {
  return (
    <div className="iconbox">
      <Ic n={icon} c={large ? "l" : ""} />
    </div>
  );
}

export function Notice({
  title,
  desc,
  icon = "shield",
  amber,
  action,
}: {
  title: string;
  desc?: string;
  icon?: IconName;
  amber?: boolean;
  action?: ReactNode;
}) {
  return (
    <div className={`notice ${amber ? "amber" : ""}`}>
      <Ic n={icon} />
      <div className="grow">
        <h3>{title}</h3>
        {desc ? <p>{desc}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Empty({ icon, title, desc, action }: { icon: IconName; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <IconBox icon={icon} large />
      <h3>{title}</h3>
      {desc ? <p>{desc}</p> : null}
      {action}
    </div>
  );
}

export function Avatar({ name, sm, onClick, label }: { name: string; sm?: boolean; onClick?: () => void; label?: string }) {
  if (onClick) {
    return (
      <button className={`avatar ${sm ? "sm" : ""}`} style={{ border: 0 }} aria-label={label ?? name} onClick={onClick}>
        {initials(name)}
      </button>
    );
  }
  return <div className={`avatar ${sm ? "sm" : ""}`}>{initials(name)}</div>;
}

/* Deterministic food image: uses real url when provided, else one of the
   packaged photos chosen by index. */
export function Food({ img, url, className = "", label }: { img?: number; url?: string | null; className?: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "250px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const style = url && visible ? { backgroundImage: `url(${url})` } : undefined;
  return (
    <div
      ref={ref}
      className={`food ${visible ? `f${img ?? 0}` : ""} ${className}`}
      role="img"
      aria-label={label ?? "Nigerian food and chef photography"}
      style={style}
    />
  );
}

/* ── Forms ─────────────────────────────────────────────────────────────── */

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, hint, id, className = "", ...rest },
  ref
) {
  const autoId = useRef(id ?? `f-${Math.random().toString(36).slice(2, 9)}`);
  const fid = id ?? autoId.current;
  return (
    <div className={`field ${className}`}>
      <label htmlFor={fid}>{label}</label>
      <input ref={ref} id={fid} className="input" {...rest} />
      {hint ? <small>{hint}</small> : null}
    </div>
  );
});

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: readonly string[] | { value: string; label: string }[];
  hint?: string;
}

export function SelectField({ label, options, hint, id, className = "", ...rest }: SelectFieldProps) {
  const autoId = useRef(id ?? `f-${Math.random().toString(36).slice(2, 9)}`);
  const fid = id ?? autoId.current;
  return (
    <div className={`field ${className}`}>
      <label htmlFor={fid}>{label}</label>
      <select id={fid} className="select" {...rest}>
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o} value={o}>
              {o}
            </option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          )
        )}
      </select>
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
}

export function TextArea({ label, hint, id, className = "", ...rest }: TextAreaProps) {
  const autoId = useRef(id ?? `f-${Math.random().toString(36).slice(2, 9)}`);
  const fid = id ?? autoId.current;
  return (
    <div className={`field ${className}`}>
      <label htmlFor={fid}>{label}</label>
      <textarea id={fid} {...rest} />
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder = "Search...",
  onEnter,
  id,
}: {
  value: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  onEnter?: (v: string) => void;
  id?: string;
}) {
  return (
    <div className="searchbox">
      <Ic n="search" />
      <input
        id={id}
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        onKeyDown={onEnter ? (e) => e.key === "Enter" && onEnter((e.target as HTMLInputElement).value) : undefined}
      />
    </div>
  );
}

/* ── Stepper ───────────────────────────────────────────────────────────── */

export function Stepper({ labels, step }: { labels: string[]; step: number }) {
  return (
    <div className="steps">
      {labels.map((x, i) => (
        <div key={x} className={`step ${i <= step ? "active" : ""}`}>
          <span className="marker">{i < step ? <Ic n="check" c="s" /> : i + 1}</span>
          {x}
        </div>
      ))}
    </div>
  );
}

/* ── KPI & chart ───────────────────────────────────────────────────────── */

export function Kpi({
  label,
  value,
  sub,
  icon = "chart",
  tone,
  progress,
}: {
  label: string;
  value: ReactNode;
  sub: string;
  icon?: IconName;
  tone?: "alert" | "warn";
  progress?: number;
}) {
  return (
    <div className={`panel kpi ${tone ?? ""}`}>
      <div className="klabel">
        {label}
        <Ic n={icon} />
      </div>
      <div className="kvalue">{value}</div>
      <div className="ksub">{sub}</div>
      {progress ? (
        <div className="track">
          <span style={{ width: `${progress}%` }} />
        </div>
      ) : null}
    </div>
  );
}

export function Track({ pct }: { pct: number }) {
  return (
    <div className="track">
      <span style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

export function BarChart({
  title,
  amount,
  values,
  labels,
  period,
  onPeriod,
  note = "Activity for the selected period",
}: {
  title: string;
  amount: ReactNode;
  values: number[];
  labels: string[];
  period?: string;
  onPeriod?: (p: string) => void;
  note?: string;
}) {
  const max = Math.max(...values, 1);
  return (
    <Panel>
      <div className="row between">
        <div>
          <p className="tiny">{title}</p>
          <div className="price" style={{ fontSize: 28 }}>
            {amount}
          </div>
        </div>
        {onPeriod ? (
          <select
            className="select"
            aria-label="Chart period"
            style={{ width: "auto", minHeight: 35, fontSize: 12 }}
            value={period}
            onChange={(e) => onPeriod(e.target.value)}
          >
            <option>7 days</option>
            <option>30 days</option>
          </select>
        ) : null}
      </div>
      <div className="chart" aria-label={`${title} bar chart`}>
        {values.map((v, i) => (
          <div className="barwrap" key={i}>
            <div
              className={`bar ${v === max && v > 0 ? "high" : ""}`}
              role="img"
              tabIndex={0}
              aria-label={`${labels[i]}: ${v}`}
              title={`${labels[i]}: ${v}`}
              style={{ height: `${(v / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="chartlabels">
        {labels.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
      <p className="tiny" style={{ marginTop: 14 }}>
        {note}
      </p>
    </Panel>
  );
}

/* ── Timeline ──────────────────────────────────────────────────────────── */

export function Timeline({ events }: { events: { label: string; detail: string; done: boolean }[] }) {
  return (
    <div className="timeline">
      {events.map((e, i) => (
        <div key={i} className={`event ${e.done ? "done" : ""}`}>
          <span className="state">{e.done ? <Ic n="check" c="s" /> : "·"}</span>
          <div>
            <strong>{e.label}</strong>
            <small>{e.detail}</small>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Fee rows ──────────────────────────────────────────────────────────── */

export function Fee({ label, value, total }: { label: string; value: ReactNode; total?: boolean }) {
  return (
    <div className={`fee ${total ? "total" : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

/* ── Table panel ───────────────────────────────────────────────────────── */

export function TablePanel({
  title,
  sub,
  action,
  columns,
  children,
  empty,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
  columns: string[];
  children: ReactNode;
  empty?: string;
}) {
  return (
    <Panel nopad>
      <div className="tablehead row between">
        <div>
          <h2>{title}</h2>
          {sub ? <p className="tiny">{sub}</p> : null}
        </div>
        {action}
      </div>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
        {empty ? <div className="data-empty">{empty}</div> : null}
      </div>
    </Panel>
  );
}

/* data-label wiring for ≤590px stacked cards */
export function Td({ label, children }: { label?: string; children: ReactNode }) {
  return <td data-label={label ?? ""}>{children}</td>;
}

/* ── Modal (Radix Dialog styled like the prototype) ────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  wide,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  wide?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay">
          <Dialog.Content className={`modal ${wide ? "wide" : ""}`} aria-describedby={undefined}>
          <div className="modal-head">
            <div>
              <Dialog.Title asChild>
                <h2 id="modal-title">{title}</h2>
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button className="close" aria-label="Close dialog">
                <Ic n="close" />
              </button>
            </Dialog.Close>
          </div>
          <div className="modal-body">{children}</div>
          {footer ? <div className="modal-foot">{footer}</div> : null}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ── Scroll reveal (fires once, respects reduced motion) ───────────────── */

export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setVisible(true);
            obs.unobserve(e.target);
          }
        });
      },
      { threshold: 0.04, rootMargin: "0px 0px 70px 0px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal-on-scroll ${visible ? "is-visible" : ""} ${className}`}>
      {children}
    </div>
  );
}

/* ── Route-change motion wrapper ───────────────────────────────────────── */

export function RouteMotion({ routeKey, children }: { routeKey: string; children: ReactNode }) {
  const [key, setKey] = useState(routeKey);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    if (routeKey !== key) {
      setKey(routeKey);
      setAnimate(true);
      const t = window.setTimeout(() => setAnimate(false), 500);
      return () => window.clearTimeout(t);
    }
  }, [routeKey, key]);
  useEffect(() => {
    setAnimate(true);
    const t = window.setTimeout(() => setAnimate(false), 500);
    return () => window.clearTimeout(t);
  }, []);
  return <div className={animate ? "route-motion" : ""}>{children}</div>;
}
