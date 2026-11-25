-- Metadados do certificado A1 no Produtor
ALTER TABLE "Produtor" ADD COLUMN "certificadoTitular" TEXT;
ALTER TABLE "Produtor" ADD COLUMN "certificadoDocumento" TEXT;
ALTER TABLE "Produtor" ADD COLUMN "certificadoValidade" DATETIME;
ALTER TABLE "Produtor" ADD COLUMN "certificadoDocDiverge" BOOLEAN NOT NULL DEFAULT false;
