CREATE TABLE "ProfileProject" (
    "ownerId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "snapshot" JSONB,
    "snapshotBytes" INTEGER NOT NULL DEFAULT 0,
    "lastMutation" TEXT,
    "lastPayloadDigest" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ProfileProject_pkey" PRIMARY KEY ("ownerId", "id"),
    CONSTRAINT "ProfileProject_ownerId_fkey" FOREIGN KEY ("ownerId")
        REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
