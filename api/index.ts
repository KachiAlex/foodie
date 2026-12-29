import "dotenv/config";
import * as Sentry from "@sentry/node";
import express, { Request, Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { createServer } from "http";
import { setupCors } from "./middleware/cors";
import { errorHandler } from "./middleware/errorHandler";
import { initSocket } from "./lib/socket";
import routes from "./routes";
import { startEscrowReconciler } from "./services/escrowReconciler";
import fs from "fs";
import path from "path";
import { prisma } from "./lib/prisma";

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || "production",
    tracesSampleRate: 0.1,
  });
}

const app = express();
const httpServer = createServer(app);
initSocket(httpServer);

app.set("trust proxy", 1);
const PORT = process.env.PORT || 3000;

// Dynamic Meta Tags for Social Sharing (Reach)
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function injectMeta(
  html: string,
  meta: { title: string; description: string; image: string; url: string; jsonLd?: object }
): string {
  const title = escapeHtml(String(meta.title ?? ""));
  const description = escapeHtml(String(meta.description ?? ""));
  const image = escapeHtml(String(meta.image ?? ""));
  const url = escapeHtml(String(meta.url ?? ""));
  let out = html
    .replace(/<title>.*?<\/title>/g, `<title>${title}</title>`)
    .replace(/<meta name="description" content=".*?" \/>/g, `<meta name="description" content="${description}" />`)
    .replace(/<meta property="og:title" content=".*?" \/>/g, `<meta property="og:title" content="${title}" />`)
    .replace(/<meta property="og:description" content=".*?" \/>/g, `<meta property="og:description" content="${description}" />`)
    .replace(/<meta property="og:image" content=".*?" \/>/g, `<meta property="og:image" content="${image}" />`)
    .replace(/<meta property="og:url" content=".*?" \/>/g, `<meta property="og:url" content="${url}" />`)
    .replace(/<meta property="twitter:title" content=".*?" \/>/g, `<meta property="twitter:title" content="${title}" />`)
    .replace(/<meta property="twitter:description" content=".*?" \/>/g, `<meta property="twitter:description" content="${description}" />`)
    .replace(/<meta property="twitter:image" content=".*?" \/>/g, `<meta property="twitter:image" content="${image}" />`);
  if (meta.jsonLd) {
    const safeJson = JSON.stringify(meta.jsonLd).replace(/</g, "\\u003c");
    out = out.replace(
      "</head>",
      `<script type="application/ld+json">${safeJson}</script>\n  </head>`
    );
  }
  return out;
}

function serveMetaPage(res: Response, build: (html: string) => string) {
  const indexPath = path.join(process.cwd(), "hosting/dist/index.html");
  try {
    const html = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, "utf8") : "";
    res.send(build(html));
  } catch {
    res.sendFile(indexPath);
  }
}

app.get(["/sell", "/vendor", "/become-a-vendor"], (_req, res) => {
  serveMetaPage(res, (html) =>
    injectMeta(html, {
      title: "Sell your food on ChopVela | Vendor sign-up",
      description:
        "Turn your kitchen into a business. Join ChopVela, receive orders from hungry customers near you, and get paid securely through escrow. Free to sign up.",
      image: "https://chopvela.com.ng/og-cover.png",
      url: "https://chopvela.com.ng/sell",
    })
  );
});

app.get("/community/vendors/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const vendor = await prisma.vendorProfile.findFirst({
      where: { OR: [{ id }, { userId: id }] },
      include: {
        user: { select: { name: true } },
        menuItems: { take: 1, select: { imageUrl: true } },
        _count: { select: { reviews: true } },
      },
    });

    serveMetaPage(res, (html) => {
      if (!vendor) return html;
      const title = `${vendor.kitchenName} | ChopVela`;
      const description = `Check out ${vendor.kitchenName}'s delicious home-cooked meals on ChopVela.`;
      const image = vendor.menuItems[0]?.imageUrl || "https://chopvela.com.ng/logo.png";
      const url = `https://chopvela.com.ng/community/vendors/${id}`;
      const jsonLd: Record<string, unknown> = {
        "@context": "https://schema.org",
        "@type": "FoodEstablishment",
        name: vendor.kitchenName,
        url,
        image,
        servesCuisine: "Nigerian",
        address: {
          "@type": "PostalAddress",
          addressLocality: vendor.city ?? "Lagos",
          addressRegion: vendor.state ?? undefined,
          addressCountry: "NG",
        },
      };
      if (vendor.rating > 0 && vendor._count.reviews > 0) {
        jsonLd.aggregateRating = {
          "@type": "AggregateRating",
          ratingValue: vendor.rating,
          reviewCount: vendor._count.reviews,
        };
      }
      return injectMeta(html, { title, description, image, url, jsonLd });
    });
  } catch (error) {
    console.error("[Dynamic Tags Error]", error);
    res.sendFile(path.join(process.cwd(), "hosting/dist/index.html"));
  }
});

app.get("/community/dishes/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const item = await prisma.menuItem.findUnique({
      where: { id },
      include: { vendor: { select: { kitchenName: true, id: true } } },
    });

    serveMetaPage(res, (html) => {
      if (!item) return html;
      const title = `${item.name} by ${item.vendor.kitchenName} | ChopVela`;
      const description =
        item.description ||
        `Order ${item.name} freshly prepared by ${item.vendor.kitchenName} on ChopVela.`;
      const image = item.imageUrl || "https://chopvela.com.ng/logo.png";
      const url = `https://chopvela.com.ng/community/dishes/${id}`;
      const jsonLd = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: item.name,
        description,
        image,
        brand: { "@type": "Brand", name: item.vendor.kitchenName },
        offers: {
          "@type": "Offer",
          url,
          price: Number(item.price),
          priceCurrency: "NGN",
          availability: item.isAvailable
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
        },
      };
      return injectMeta(html, { title, description, image, url, jsonLd });
    });
  } catch (error) {
    console.error("[Dish Meta Error]", error);
    res.sendFile(path.join(process.cwd(), "hosting/dist/index.html"));
  }
});

app.get("/sitemap.xml", async (_req, res) => {
  const base = "https://chopvela.com.ng";
  try {
    const [vendors, items] = await Promise.all([
      prisma.vendorProfile.findMany({ where: { verified: true }, select: { userId: true, id: true } }),
      prisma.menuItem.findMany({ where: { isAvailable: true }, select: { id: true } }),
    ]);
    const statics = [
      { loc: "/", priority: "1.0", freq: "weekly" },
      { loc: "/community", priority: "0.8", freq: "weekly" },
      { loc: "/community/vendor-market", priority: "0.9", freq: "daily" },
      { loc: "/community/buyer-market", priority: "0.8", freq: "daily" },
      { loc: "/community/circles", priority: "0.7", freq: "weekly" },
      { loc: "/community/taste-match", priority: "0.6", freq: "weekly" },
      { loc: "/auth/sign-up", priority: "0.5", freq: "monthly" },
    ];
    const urls = [
      ...statics.map((s) => `  <url><loc>${base}${s.loc}</loc><changefreq>${s.freq}</changefreq><priority>${s.priority}</priority></url>`),
      ...vendors.map((v) => `  <url><loc>${base}/community/vendors/${v.userId}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`),
      ...items.map((i) => `  <url><loc>${base}/community/dishes/${i.id}</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>`),
    ];
    res
      .type("application/xml")
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`);
  } catch (error) {
    console.error("[Sitemap Error]", error);
    res.status(500).send("Sitemap unavailable");
  }
});

app.use(helmet());
// Raw body for Paystack webhook signature verification (must run before express.json)
app.use("/api/escrow/webhook", express.raw({ type: "application/json", limit: "256kb" }));
app.use("/api/escrow/verify-payment", express.raw({ type: "application/json", limit: "256kb" }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(setupCors());

app.post("/api/track", (req, res) => {
  const { event, path: p, referrer } = req.body ?? {};
  prisma.pageView
    .create({
      data: {
        event: typeof event === "string" ? event.slice(0, 64) : "pageview",
        path: typeof p === "string" ? p.slice(0, 255) : "/",
        referrer: typeof referrer === "string" ? referrer.slice(0, 255) : null,
        userAgent: (req.headers["user-agent"] ?? "").slice(0, 255),
      },
    })
    .catch((e) => console.error("[track]", e));
  res.status(204).end();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { message: "Too many requests. Please try again later." } },
});

const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { message: "Too many password reset attempts. Please try again in an hour." } },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/api/health",
  message: { success: false, error: { message: "Too many requests. Please try again later." } },
});

// Request logging (skip health checks to reduce noise)
app.use((req: Request, _res: Response, next: () => void) => {
  if (req.path !== "/api/health") {
    console.log(`[req] ${req.method} ${req.originalUrl} - ${req.ip}`);
  }
  next();
});

app.use("/api/auth/sign-in", authLimiter);
app.use("/api/auth/sign-up", authLimiter);
app.use("/api/auth/request-password-reset", passwordResetLimiter);
app.use("/api/auth/reset-password", passwordResetLimiter);

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api", apiLimiter, routes);

if (process.env.SENTRY_DSN) {
  Sentry.setupExpressErrorHandler(app);
}

app.use(errorHandler);

if (!process.env.VERCEL) {
  httpServer.listen(PORT, () => {
    console.log(`ChopVela API running on http://localhost:${PORT}`);
    startEscrowReconciler();
  });
}

export default app;
