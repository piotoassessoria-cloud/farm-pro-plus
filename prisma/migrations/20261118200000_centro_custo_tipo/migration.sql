-- AlterTable
ALTER TABLE "CentroCusto" ADD COLUMN "tipo" TEXT NOT NULL DEFAULT 'FAZENDA';

-- Backfill legado (centros antigos LAVOURA/ADMIN/FROTA/BENFEITORIAS)
UPDATE "CentroCusto" SET "tipo" = 'FROTA' WHERE "codigo" = 'FROTA';
UPDATE "CentroCusto" SET "tipo" = 'ADMIN' WHERE "codigo" IN ('ADMIN', 'BENFEITORIAS');
UPDATE "CentroCusto" SET "tipo" = 'FAZENDA' WHERE "tipo" IS NULL OR "tipo" = '';

-- CreateIndex
CREATE INDEX "CentroCusto_contaId_tipo_idx" ON "CentroCusto"("contaId", "tipo");
