-- The person's id in Supabase Auth. Empty until their first sign-in there.
ALTER TABLE "User" ADD COLUMN "authId" TEXT;
CREATE UNIQUE INDEX "User_authId_key" ON "User"("authId");
