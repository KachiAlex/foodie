ALTER TABLE "users" ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "vendor_documents" ADD COLUMN "rejectionReason" TEXT;
