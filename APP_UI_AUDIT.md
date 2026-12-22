# Foodie Market — Complete UI/UX Audit (for AI redesign)

## 1. Product overview

**Foodie Market** is a two-sided food marketplace connecting home cooks (**vendors**) with local food lovers (**buyers**). Buyers post bespoke meal requests ("briefs"), vendors bid on them, the winning bid becomes an order secured by an **escrow payment via Paystack**. An **admin** role moderates vendors (KYC), disputes, payouts, and users.

- Market context: Nigerian/local — currency symbol via `CurrencyContext` (₦), Nigerian dishes (Jollof, Egusi, Puff Puff, Shawarma), Lagos-area locations.
- Roles: `buyer`, `vendor`, `admin` (role persisted in localStorage; `DashboardGuard` enforces `user.role === :roleSlug`).
- Core flow: Post request → vendors bid → buyer accepts/counters → Paystack checkout → order pipeline (New → Cooking → Ready/Out for delivery → Delivered) → review → escrow payout released by admin.
- Fees shown at checkout: food cost + delivery fee + platform fee (5%) + escrow fee (2%).

## 2. Tech stack (frontend)

- **React 18 + Vite + TypeScript**, `react-router-dom` v7
- **Tailwind CSS v4** (`@tailwindcss/vite`), plus `tw-animate-css`
- **shadcn/ui on Radix primitives** — full `hosting/src/components/ui/` kit (~45 components: button, card, dialog, dropdown-menu, tabs, table, select, accordion, sheet, sonner, etc.)
- **framer-motion** for all animations; **lucide-react** for icons
- MUI + Emotion + react-slick + recharts + react-dnd are installed but largely unused in the actual pages
- `socket.io-client` for realtime (SocketContext), 30s polling for notifications/bids
- `vite-plugin-pwa` configured
- Entry: `hosting/src/main.tsx` → `App.tsx` (Routes) wrapped in `ErrorBoundary` + `ToastViewport`

## 3. Design system status quo

- **Brand primary:** `orange-500` (CTAs, active states, accents); secondary amber-500.
- **Two parallel themes:**
  - *Public/community pages:* light — `bg-gray-50` / `bg-white`, gray-200 borders, `rounded-3xl` cards.
  - *Dashboards:* dark — page `bg-[#0a0b10]`, sidebar `bg-[#0f1117]`, cards `bg-[#1a1d27]`, `border-white/8`, `bg-white/5` insets, ambient orange/amber blur glows.
  - *Landing:* mixed — dark hero `#0f0f0f` + `bg-gray-950` sections on a white page.
- **Typography:** heavy weights — `font-black`/`font-extrabold` headings, micro-labels `text-[10px]/text-xs uppercase tracking-[0.2em]/tracking-widest`.
- **Radius:** `rounded-2xl` and `rounded-3xl` everywhere; pills `rounded-full`.
- **KPI cards:** gradient fills (`from-orange-500 to-amber-500`, `from-violet-600 to-purple-700`, `from-emerald-500 to-teal-600`, `from-blue-500 to-cyan-600`, `from-red-600 to-rose-700`).
- **Status colors:** emerald=success/delivered/verified, amber=pending, blue=in-progress/info, red=dispute/destructive, orange=active/action-needed.
- **Hardcoded Tailwind classes** throughout; `theme.css` defines CSS vars but pages don't use them — no real design-token layer.
- Animations: framer-motion `initial/animate/exit`, `AnimatePresence` for modals/drawers, `whileInView` scroll reveals, hover lifts (`-translate-y-1`, `scale`).

## 4. Route map

| Route | Page | Theme |
|---|---|---|
| `/` | `LandingPage` | dark sections on white |
| `/auth/sign-up` | `SignUpPage` | light (orange gradient side panel) |
| `/auth/sign-in` | `SignInPage` | light (dark side panel) |
| `/auth/forgot-password` | `ForgotPasswordPage` | light |
| `/community` | `FoodCommunity` | light gradient hub |
| `/community/buyer-market` | `BuyerMarket` | light |
| `/community/vendor-market` | `VendorMarket` | light |
| `/community/vendors/:id` | `VendorProfile` | light |
| `/community/dishes/:id` | `DishDetails` — **stub ("coming soon")** | light |
| `/community/vendor-bids` | `VendorBids` (vendor-only) | light |
| `/community/taste-match` | `TasteMatch` | light |
| `/community/circles`, `/community/circles/:id` | `FoodCircles` (list + detail) | light |
| `/dashboard` | `DashboardLanding` (redirect card) | light |
| `/dashboard/buyer` | `BuyerDashboard` | dark |
| `/dashboard/vendor` | `VendorDashboard` | dark |
| `/dashboard/admin` | `AdminDashboard` | dark |

Legacy static files at repo root (`index.html`, `customers.html`, `cooks.html`, `trust.html`) are meta-refresh redirects to `/`. A `figma design/` folder contains the original Figma-exported landing page source.

## 5. Shared chrome

### Navbar (`components/Navbar.tsx`) — public pages
- Fixed top, `bg-white/80 backdrop-blur-md`, shadow on scroll.
- Left: mobile hamburger + logo (`/logo.png`).
- Center: search bar ("Search for dishes or chefs...") → routes to `/community/vendor-market?search=` (or buyer-market if already there).
- Right: "Community" and "Become a Chef" ghost links (desktop); signed-out: "Sign in" ghost + orange "Join" button; signed-in: avatar chip → dropdown (user name/email, "Open hub" → `/dashboard/{role}`, Sign out); cart icon → `/dashboard/buyer` with order-count badge.
- Mobile: slide-in drawer (logo, Food Community, Browse Market, Become a Chef, Food Circles; auth buttons or user card) + a second search bar row pinned under the nav.

### DashboardLayout (`layouts/DashboardLayout.tsx`) — all dashboards
- Dark shell `bg-[#0a0b10]` with two fixed ambient blur glows.
- Desktop sidebar (260px, sticky): logo + "FOODIE" wordmark, "{Role} Menu" label, nav items (active = orange→amber gradient pill), Sign-out button at bottom.
- Mobile: hamburger opens a slide-in sidebar w/ backdrop.
- Sticky header: menu button, "{ROLE} HUB" eyebrow + page title, `RoleToggle` (Buyer/Vendor pill — navigates to `/dashboard/{role}`), "Find dishes..." search box (vendors → buyer-market, others → vendor-market), notification bell (unread count badge → white dropdown card w/ list, mark-read / mark-all-read, polls every 30s), avatar circle (initial) → white dropdown (name, email, sign out), plus per-page `actions` slot.

## 6. Page-by-page inventory

### 6.1 Landing `/` — sections in order
1. **Hero** — full-screen cinematic: dark food-photo background + orange/amber blur blobs. Left: trust pill ("100% Verified Home Chefs · Escrow Protected"), headline "Real Food, Real Chefs, Your Door.", rotating category pills (8 dishes, auto-cycles 2.5s), location input + "Find Food" button (saves to localStorage, links to buyer dashboard), secondary links (Explore Food Community / Sell your cooking), stats row (500+ chefs, 10k+ customers, 50+ cuisines). Right (desktop): dish image card w/ "Most ordered today" label + rating, two floating "X just ordered" toast cards, "Identity & Kitchen Verified" badge card.
2. **HowItWorks** — `bg-gray-950`, 3 step cards (Browse & Request → Chef Cooks Fresh → Delivered to You) with gradient icon tiles, step numbers, connector line.
3. **FeaturedChefs** — `bg-gray-950`, live-fetches verified vendors (top 4); cards: image, badge (Top Rated/Verified/Popular/Healthy), rating pill, name/kitchen/specialty, reviews, distance + delivery-time row (synthetic values).
4. **PopularDishes** — `bg-gray-950`, category filter tabs (dynamic from data), dish cards (image, favorite heart persisted to localStorage, category eyebrow, name, chef, price, "Order" button → buyer dashboard).
5. **CTASection** — `bg-gray-950` w/ photo bg: "Turn Your Passion Into Profit" for chefs; benefits list (Earn Extra Income, Flexible Schedule, Grow Your Brand), CTAs (Start Selling Today / sign in), 3 metric cards ($2,500+ avg earnings, 500+ chefs, 4.9★), testimonial card (Amaka Okafor, ₦180,000/month), "Explore the Food Community" strip.
6. **Footer** — `bg-gray-900`: brand col + 4 link columns (Company, For Chefs, Support, Discover); many links are placeholder "coming soon"; social icons non-functional.

### 6.2 Auth pages
- **SignIn** — centered card split in two: left dark `bg-gray-900` panel (brand + welcome copy + "Create an account"), right form (email, password w/ show/hide eye, error line, orange "Continue" submit, "Forgot password?" + "Create one" links). Redirects to `/dashboard/{role}` on success.
- **SignUp** — same split-card shell; left orange→rose gradient panel ("What you unlock" bullets). Form: Full Name, Email, Password (show/hide + 3-bar strength meter Weak/Fair/Strong), role picker (two selectable cards: Buyer / Vendor). When role=vendor, a dashed-orange **verification section** appears: progress bar + 3 step chips (Address & landmark / Kitchen media / Identity & utility); fields: street address (120-char counter), city, state, landmark; kitchen media multi-upload (≤6 files, 10MB cap, image compression, previews w/ remove), ID card capture, utility bill. Client-side validation blocks submit until all vendor requirements met; docs upload to Cloudinary post-signup.
- **ForgotPassword** — single centered card, 2 steps: (1) email → "Send reset link"; (2) reset token input + new password (strength meter) + confirm password w/ mismatch hint → success → auto-redirect to sign-in.

### 6.3 Food Community hub `/community`
- Orange-50→amber-50→yellow-50 gradient bg, centered title + 4 large white cards in a 2×2 grid:
  - **Buyer Market** (orange icon) — "post a brief, compare bids"
  - **Vendor Market** (emerald icon) — "browse ready-made dishes"
  - **Taste Match** (orange/pink gradient icon) — "personalized vendor recommendations"
  - **Food Circles** (emerald/teal gradient icon) — "pool orders, split delivery fees"

### 6.4 Buyer Market `/community/buyer-market`
- Light page. Header: title + description; buyer sees "Post a request" CTA; "Back to Food Community" button.
- **Filter bar card:** search input (requests/cuisines/locations), category `<select>`, collapsible Filters panel (min budget, max budget, delivery date, has-bids select, sort pills: Newest / Budget low→high / high→low / Most bids, clear-filters). Active-filter count badge.
- Signed-out banner prompting sign-in.
- **Request cards:** food name + category chip + "Bid selected" badge, buyer name, delivery date/time, address, budget range (min–max), quantity+unit, instructions box. Vendors see "Place bid"; the owning buyer sees "Manage request".
- **Bids section per request:** grid of bid cards — vendor avatar initials + kitchen name + verified badge, bid amount, prep time, ETA, message (counter-offers highlighted orange w/ "Counter:" prefix). Buyer actions on active bids: **Accept** (→ Paystack checkout), **Counter** (modal), **Reject**. Vendor sees "Edit bid" on own bid; status chips Selected/Rejected. Clicking vendor opens **VendorProfileModal** (avatar, verified/online chips, rating, specialties, location).
- Modals: `BidModal` (place/edit: amount, prep minutes, ETA text, message), `CounterModal` (amount + message), `VendorProfileModal`, `PaystackCheckout`, `NewRequestModal`.
- Behavior: incremental polling every 30s + on window focus; handles Paystack `?payment=success&ref=` callback → verify → toast.

### 6.5 Vendor Market `/community/vendor-market`
- Light page. Header + ("My Bids" if vendor) + back button.
- **Filter bar:** search (dishes/cuisines/kitchens), category select, collapsible filters (min rating select, specialty select, location input, dish price min–max, "Verified only" + "Online now" checkboxes, clear).
- **Vendor cards:** banner image (first menu image or Unsplash fallback) w/ gradient overlay, initials avatar, kitchen name, city/state, Online/Offline pill; meta row (rating + order count, Verified badge, top 3 specialties); "Top Dishes" grid (up to 3: image, price chip, name, description, orange "Request dish" button); "+N more dishes" link → vendor profile.
- `RequestDishModal` (buyers only): quantity, servings, delivery datetime, **proposed price**, note to vendor → creates a `VendorMarketOffer`.

### 6.6 Vendor Profile `/community/vendors/:id`
- 40vh hero image w/ dark overlay: back link, big initials tile, kitchen name, rating + orders, verified badge, location, "Share Profile" button (navigator.share / clipboard).
- Main: 2-col layout — "Kitchen Menu" dish grid (square image, name, price, description, "Request Dish") + sidebar ("About this Kitchen": specialty chips, online status; "Customer Reviews": reviewer avatar, star row, comment, photo thumbnails, "Verified Purchase" + date).

### 6.7 My Bids `/community/vendor-bids` (vendor-only)
- Guard: non-vendors get a notice. Header + links (Vendor Market, Find requests).
- Debounced search, status filter pills (derived from data), server-side pagination (Prev/Next + "Page X of Y").
- Bid cards: request food name + status chip (selected/rejected/active), placed date, bid amount, prep time, ETA, request status, message, "View request" button. Polls every 30s.

### 6.8 Taste Match `/community/taste-match`
- Sign-in wall for guests. Header w/ gradient Sparkles tile + links.
- Vendor match cards: kitchen name, rating, location, specialty chips, and a **match-score tile** color-coded (≥75 emerald "Great match", ≥50 orange "Good", ≥30 yellow "Fair", else gray "Low"). Cards link to vendor profile. Empty state prompts ordering/reviewing.

### 6.9 Food Circles `/community/circles` + `/:id`
- Sign-in wall for guests.
- **List view:** header + "Create circle" CTA; circle cards (name, neighborhood/city/state, member + group-order counts, Join circle / Member+Leave).
- **Detail view:** circle name + location + member count header; "Members" card (avatar chips w/ kitchen name, Admin badge); "Active Group Orders" — each order: food name, cuisine by kitchen, delivery window + address, per-serving price (incl. delivery), **progress bar** (filled/target servings), slot chips ("Name: N servings"), join flow (servings stepper → total → Confirm), "Fully booked" state.
- Modals: **Create Food Circle** (name, neighborhood, city, state) and **Start group order** (vendor select, food name, cuisine, target servings, price/serving, delivery fee, window, address).

### 6.10 Buyer Dashboard `/dashboard/buyer` — tabs via `?tab=`
- Sidebar nav: **Overview**, **Requests** (`?tab=requests`), **Orders** (`?tab=orders`). Header actions: "Find Vendors" (→ vendor market), "New Request" (orange CTA → modal).
- **Overview:**
  - *Needs Action strip* (orange gradient banner): requests collecting bids — shows bid count, lowest bid, budget, "Review bids" (expands + scrolls to card).
  - *4 KPI gradient cards:* Active briefs, Active orders, Total spent, On-time rate.
  - *Spend chart card:* 7d/30d pill toggle, interactive bar chart (hover/focus inspect + keyboard arrows), avg ticket.
  - *Next delivery card* (dark): chef, dishes, status, amount, ETA chip; empty state w/ CTA.
  - *Fulfillment card:* % delivered + progress bars (Delivered/Cooking/En route).
  - *Requests list:* filter pills (All / Collecting bids / In progress / Fulfilled); cards w/ status chip + "Action needed" zap badge, title, cuisine/portion/servings/window, budget + bid count; expandable bid grid (chef, match %, price, ETA, "Accept this bid" → Paystack); per-card buttons: View timeline, Details, Reopen request (when eligible).
  - *Right rail:* Active orders mini-list, Verified chefs list (→ market), "Post a new request" gradient CTA card.
- **Requests tab:** same requests list standalone.
- **Orders tab:** order-history card grid — chef, date, status chip, meal items box, amount; delivered orders show rating or "Rate Meal" → `ReviewModal`.
- Modals: `NewRequestModal` (3-step wizard: Details [title, cuisine select, address, date, time] → Portion & Budget [portion type Pot/Portion/Tray, UoM select grouped Single/Bulk/Quantitative, servings, budget] → Review), `BidTimelineModal` (milestones + active bids), `BriefDetailModal`, `ReviewModal`, `PaystackCheckout`.

### 6.11 Vendor Dashboard `/dashboard/vendor` — "Chef Command Hub"
- Sidebar nav: **Overview**, **Requests**, **Offers**, **Menu**, **Settings** (all `?tab=`).
- Header actions: **Pause/Resume Orders** toggle (disabled while pending verification), "Add Menu Item" CTA, avatar dropdown (Profile / Log out).
- **Pending-verification banner** (amber): blocks bidding/menu until admin approves.
- **Overview:** `VendorMetricsGrid` (3 dark metric cards w/ colored accent bars: earnings-style metrics w/ trend), `BidHealthChart` (7-day bar chart, total bids, avg response 14m, "View playbook" toast stub, Win rate / Total earned / Orders done stat tiles), `KitchenReadinessCard` (compliance checklist: menu items added, profile verified, orders fulfilled + progress bar + "Update compliance kit"/"Sync audits" toast-stub buttons), `BidMarketplace` (open requests w/ cuisine-tag filter, cards: id, title, location, servings, budget, deadline + tag chips, "View brief"/"Submit bid"), `MenuHighlights` compact, `OrdersPipeline` (4-column kanban New → Cooking → Ready → Delivered; cards w/ "→ next status" buttons; "Sync courier" toast stub + "Print prep list" via window.print).
- **Requests tab:** full `BidMarketplace`.
- **Offers tab:** `VendorOfferInbox` — buyer dish offers (item, buyer, qty × servings, delivery date, note, proposed price) w/ Accept/Decline (status pending/accepted/rejected/countered).
- **Menu tab:** menu item cards (name, availability, price, tag chips) + empty state + Add item.
- **Settings tab:** display name, email, verification status card (Verified ✓ / Pending review).
- Modals: `BidRequestModal` (3-step wizard — Proposal: bid amount + kitchen notes + **AI Bid Assistant** `BidPricingPanel` [suggested bid, win probability, confidence, avg winning bid, min profitable, "Use suggested bid"] → Attachments: mock asset library checkboxes → Review summary; escrow-release + buyer-rating chips; success banner), `AddMenuItemModal` (name, price, availability select, tags).

### 6.12 Admin Dashboard `/dashboard/admin` — "Marketplace Control"
- Sidebar nav: **Overview**, **Orders & Payouts**, **Vendors**, **Users**, **Compliance**. Per-tab lazy fetching + skeleton shimmer states.
- **Overview:** 5 clickable KPI cards (Total Requests, Active Bids, Escrow Held→orders, Open Disputes→compliance [red if >3], Pending KYC→vendors [amber if >0]); priority-alert banners (disputes>3, escrow backlog>10k, vendors awaiting KYC); "Network activity" recent-orders table (top 5, click → order modal); "Pending KYC" snapshot panel.
- **Orders & Payouts:** KPI strip (total orders, pending payouts, escrow held); searchable orders table (order, buyer, item, amount, status chip, Review → `AdminOrderDetailModal`); **Payout queue** panel (vendor, age, amount, status, "Approve payout" per item).
- **Vendors:** KPI strip (total, pending KYC, approved); "KYC Queue" — searchable vendor cards (name, kitchen/address, email, status chip Approved/Pending/No Profile) w/ "View dossier", "Approve", "Audit" buttons.
- **Users:** KPI strip (total, buyers, vendors, suspended); role filter pills + search; users table (user+kitchen, role chip, status chip, orders, joined, Suspend / Delete icon actions w/ confirm).
- **Compliance:** KPI strip (open disputes, resolved, escrow backlog); alert banners; disputes list (reason, opener, order ref, date, status chip; Resolve + View order buttons).
- Modals: `AdminOrderDetailModal` (buyer/item/request/total/created cards), `VendorDossierModal` (vendor info + **documents review** — each `VendorDocument` w/ approve/reject; "Flag vendor").

## 7. Modal & component inventory

| Component | Trigger | Contents |
|---|---|---|
| `NewRequestModal` | Buyer dashboard / Buyer Market | 3-step wizard: Details → Portion & Budget → Review |
| `PaystackCheckout` | Accepting a bid | Confirm (fee breakdown: food cost, delivery, platform 5%, escrow 2%) → opens Paystack popup → polls close → verify → success/error |
| `BidRequestModal` | Vendor "Submit bid" | 3-step: Proposal (amount, notes, AI Bid Assistant) → Attachments → Review |
| `BidPricingPanel` | Inside BidRequestModal | Collapsible "AI Bid Assistant": suggested bid, win %, confidence chip, avg winning bid, min profitable, apply button |
| `BidModal` / `CounterModal` / `VendorProfileModal` | Buyer Market | Place/edit bid (amount, prep min, ETA, msg); counter-offer; vendor quick-info |
| `RequestDishModal` | Vendor Market/Profile | qty, servings, datetime, proposed price, note → creates offer |
| `ReviewModal` | Buyer Orders tab | 5-star rating, comment, photo upload (Cloudinary), submit |
| `AddMenuItemModal` | Vendor dashboard | name, price, availability, tags |
| `BidTimelineModal` / `BriefDetailModal` | Buyer request cards | milestones + bids / request details |
| `AdminOrderDetailModal` / `VendorDossierModal` | Admin tables | order summary / KYC docs + flag |
| Create Circle / Group Order modals | Food Circles | inline forms |
| `RoleToggle` | Dashboard header | Buyer/Vendor pill switch |
| `ToastViewport` (`sonner`) + `ToastContext` | global | toast notifications |
| `RoleToast`, `ErrorBoundary`, `ImageWithFallback` | global | misc utilities |

## 8. State & data layer

- **Contexts:** `AuthContext` (JWT user, signIn/signUp/signOut), `AppContext` (requests, orders, bids, vendorOrders, menuItems, vendorMetrics, vendorOpenRequests + mutations), `RoleContext`, `CurrencyContext` (symbol), `ToastContext`, `SocketContext`.
- **Services** (`hosting/src/services/`): `apiClient` + `adminApi`, `authApi`, `bidPricingApi`, `communityApi`, `currencyApi`, `foodCircleApi`, `marketApi`, `notificationApi`, `orderApi`, `paymentApi`, `requestApi`, `reviewApi`, `tasteMatchApi`, `vendorApi`.
- **Domain types:** `BuyerRequest` (status: draft/collecting_bids/in_progress/fulfilled), `BuyerOrder` (New/Cooking/Out for delivery/Delivered/Disputed/Cancelled), `VendorBid`, `VendorOpenRequest`, `VendorOrderStage` (New/Cooking/Ready/Delivered), `MenuItem`, `VendorMetric`, `AdminVendorRecord`.
- **Loading/empty states:** skeleton shimmer cards, dashed-border empty states w/ icon + CTA — consistent pattern worth keeping/systemizing.
- Polling: notifications + markets every 30s; window-focus refresh on BuyerMarket.

## 9. Backend (context for redesign scope)

Express + Prisma/Postgres API (`api/`): controllers for auth, requests, bids, orders, escrow (Paystack), vendor docs (Cloudinary upload), admin, notifications, reviews, food circles, group orders, taste-match scoring, bid-price recommendations; socket.io for realtime; rate-limited + helmet + zod validation.

## 10. Redesign notes — quirks & gaps to be aware of

1. **Split visual identity:** public pages are light/playful (rounded-3xl, orange), dashboards are dark "control-center" — decide whether the redesign unifies or formalizes the split.
2. **Hardcoded hex tokens:** `#0a0b10`, `#1a1d27`, `#0f1117` and `white/8` borders are duplicated everywhere; `theme.css` vars are largely unused. A tokenized theme would pay off.
3. **`/community/dishes/:id` is a stub** — no real dish detail page exists.
4. Some navigation uses `<a href>` (full reload) instead of `<Link>` in VendorMarket/VendorBids/TasteMatch.
5. `FeaturedChefs` distance/delivery-time and review counts are **synthetic/derived**; `BidRequestModal` attachments are a **mock library**; `OrdersPipeline` "Sync courier" and `KitchenReadinessCard` buttons are **toast stubs**; footer links/socials are non-functional.
6. Two bidding surfaces overlap: the **dashboard** `BidMarketplace`/`BidRequestModal` flow vs. the **community** `BuyerMarket`/`BidModal` flow (different fields & UX).
7. Modals are hand-rolled fixed overlays (not consistently using the shadcn `Dialog` that's installed).
8. Navbar has a dual search (desktop center + mobile bottom row) and a cart icon that actually means "my orders".
9. `use-mobile.ts`, `chart.tsx`, `sidebar.tsx` shadcn helpers exist; chart deps (recharts) installed but dashboards use custom CSS bar charts.
10. Currency is abstracted (`useCurrency().symbol`) — keep redesign currency-agnostic.
11. Accessibility: some custom chart bars have keyboard support; modals lack focus-trapping (except where Radix is used).
