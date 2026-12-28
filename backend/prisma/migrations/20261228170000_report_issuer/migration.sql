-- The report issuer is picked from a list fixed in code (src/modules/report/issuers.ts):
-- 'swiftant' (default) or 'none' (reports carry no company). Deleting the
-- issuer's built-in logo makes reports print its name instead.
ALTER TABLE "Organization"
  ADD COLUMN "reportIssuer" TEXT NOT NULL DEFAULT 'swiftant',
  ADD COLUMN "issuerLogoRemoved" BOOLEAN NOT NULL DEFAULT false;
