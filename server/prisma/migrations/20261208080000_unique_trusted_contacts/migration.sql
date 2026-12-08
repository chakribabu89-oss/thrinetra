-- Repeated seed/demo runs created duplicate trusted contacts. Keep the oldest
-- record for each member/number pair before enforcing the invariant.
DELETE FROM "Contact" AS older
USING "Contact" AS keeper
WHERE older."userId" = keeper."userId"
  AND older."phone" = keeper."phone"
  AND (
    older."createdAt" > keeper."createdAt"
    OR (older."createdAt" = keeper."createdAt" AND older."id" > keeper."id")
  );

CREATE UNIQUE INDEX "Contact_userId_phone_key" ON "Contact"("userId", "phone");
