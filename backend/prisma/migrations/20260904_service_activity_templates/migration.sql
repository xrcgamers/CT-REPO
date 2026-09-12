CREATE TABLE "service_activity_templates" (
    "id" TEXT NOT NULL,
    "serviceType" "ServiceType" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_activity_templates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "service_activity_templates_serviceType_title_key"
ON "service_activity_templates"("serviceType", "title");

CREATE INDEX "service_activity_templates_serviceType_active_sortOrder_idx"
ON "service_activity_templates"("serviceType", "active", "sortOrder");
