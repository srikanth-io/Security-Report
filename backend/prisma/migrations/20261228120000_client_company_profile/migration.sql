-- Clients are the companies the organisation holds data for (user decision
-- 2026-12-28): each gets a company profile, a logo and its own report branding.
ALTER TABLE "Client"
  ADD COLUMN "logoBlobId" TEXT,
  ADD COLUMN "legalName" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "registrationNo" TEXT,
  ADD COLUMN "website" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "brandColor" TEXT,
  ADD COLUMN "reportDisclaimer" TEXT,
  ADD COLUMN "reportFooter" TEXT;

-- The issuer's own logo for report covers (none: the built-in SwiftAnt logo).
ALTER TABLE "Organization" ADD COLUMN "logoBlobId" TEXT;

-- Invitations to create a new company (no organizationId) are no longer accepted by the API; they stay inert.
