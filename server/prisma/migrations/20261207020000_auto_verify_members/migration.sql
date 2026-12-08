-- Invited members receive full member access immediately. Existing pending
-- accounts are promoted so no administrator approval is required.
UPDATE "User" SET "status" = 'VERIFIED' WHERE "status" = 'PENDING';

ALTER TABLE "User" ALTER COLUMN "status" SET DEFAULT 'VERIFIED';
