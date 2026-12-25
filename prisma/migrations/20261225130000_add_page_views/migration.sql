CREATE TABLE "page_views" (
    "id" TEXT NOT NULL,
    "event" TEXT NOT NULL DEFAULT 'pageview',
    "path" TEXT NOT NULL,
    "referrer" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_views_pkey" PRIMARY KEY ("id")
);
