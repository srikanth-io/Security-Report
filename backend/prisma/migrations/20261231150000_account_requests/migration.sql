-- People who asked for an account from the sign-in page. A request can do
-- nothing until an owner approves it, which turns it into a "User". Like
-- "User" and "Invite" it is not granted to the company role.
CREATE TABLE "AccountRequest" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "fullName" TEXT,
    "passwordHash" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountRequest_username_key" ON "AccountRequest"("username");
CREATE UNIQUE INDEX "AccountRequest_email_key" ON "AccountRequest"("email");
CREATE INDEX "AccountRequest_organizationId_idx" ON "AccountRequest"("organizationId");
ALTER TABLE "AccountRequest" ADD CONSTRAINT "AccountRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
