-- CreateTable
CREATE TABLE "recu_push" (
    "id" TEXT NOT NULL,
    "appareil_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recu_push_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "recu_push_created_at_idx" ON "recu_push"("created_at");

-- CreateIndex
CREATE INDEX "recu_push_appareil_id_idx" ON "recu_push"("appareil_id");

-- AddForeignKey
ALTER TABLE "recu_push" ADD CONSTRAINT "recu_push_appareil_id_fkey" FOREIGN KEY ("appareil_id") REFERENCES "appareil"("id") ON DELETE CASCADE ON UPDATE CASCADE;
