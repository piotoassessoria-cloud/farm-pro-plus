-- Backfill legado: DANFE → Comprovante CF (para bases que já tinham as colunas)
UPDATE "ReceitaFrete"
SET "comprovanteCfArquivo" = "danfeArquivo"
WHERE "comprovanteCfArquivo" IS NULL
  AND "danfeArquivo" IS NOT NULL
  AND TRIM("danfeArquivo") != '';
