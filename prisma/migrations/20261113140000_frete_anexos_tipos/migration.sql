-- AlterTable ViagemFrete / ReceitaFrete: anexos tipados
ALTER TABLE "ReceitaFrete" ADD COLUMN "comprovanteCfArquivo" TEXT;
ALTER TABLE "ReceitaFrete" ADD COLUMN "cteArquivo" TEXT;
ALTER TABLE "ReceitaFrete" ADD COLUMN "romaneioArquivo" TEXT;
ALTER TABLE "ReceitaFrete" ADD COLUMN "reciboArquivo" TEXT;

-- Backfill legado: DANFE → Comprovante CF
UPDATE "ReceitaFrete"
SET "comprovanteCfArquivo" = "danfeArquivo"
WHERE "comprovanteCfArquivo" IS NULL
  AND "danfeArquivo" IS NOT NULL
  AND TRIM("danfeArquivo") != '';
