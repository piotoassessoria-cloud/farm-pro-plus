-- AlterTable
ALTER TABLE "ManutencaoVeiculo" ADD COLUMN "proximaRevisaoData" DATETIME;

-- AlterTable
ALTER TABLE "DespesaTransporte" ADD COLUMN "kmTroca" REAL;
ALTER TABLE "DespesaTransporte" ADD COLUMN "validadeEm" DATETIME;

-- AlterTable
ALTER TABLE "ManutencaoPreventiva" ADD COLUMN "validadeEm" DATETIME;

-- CreateIndex
CREATE INDEX "DespesaTransporte_validadeEm_idx" ON "DespesaTransporte"("validadeEm");

-- CreateIndex
CREATE INDEX "ManutencaoPreventiva_validadeEm_idx" ON "ManutencaoPreventiva"("validadeEm");
