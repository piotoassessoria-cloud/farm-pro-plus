-- AlterTable
ALTER TABLE "ManutencaoPreventiva" ADD COLUMN "contaId" TEXT NOT NULL DEFAULT 'default';

-- Backfill: vincula preventiva à conta do veículo pela placa (quando existir).
UPDATE "ManutencaoPreventiva"
SET "contaId" = (
  SELECT v."contaId"
  FROM "Veiculo" v
  WHERE REPLACE(UPPER(v."placa"), ' ', '') = REPLACE(UPPER("ManutencaoPreventiva"."placa"), ' ', '')
  LIMIT 1
)
WHERE EXISTS (
  SELECT 1
  FROM "Veiculo" v
  WHERE REPLACE(UPPER(v."placa"), ' ', '') = REPLACE(UPPER("ManutencaoPreventiva"."placa"), ' ', '')
);

-- CreateIndex
CREATE INDEX "ManutencaoPreventiva_contaId_idx" ON "ManutencaoPreventiva"("contaId");

-- CreateIndex
CREATE INDEX "ManutencaoPreventiva_contaId_placa_idx" ON "ManutencaoPreventiva"("contaId", "placa");
