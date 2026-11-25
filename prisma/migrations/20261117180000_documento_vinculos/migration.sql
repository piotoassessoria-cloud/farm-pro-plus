-- CreateTable
CREATE TABLE "DocumentoVinculo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "documentoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "alvoId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DocumentoVinculo_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "Documento" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "DocumentoVinculo_documentoId_tipo_alvoId_key" ON "DocumentoVinculo"("documentoId", "tipo", "alvoId");

-- CreateIndex
CREATE INDEX "DocumentoVinculo_documentoId_idx" ON "DocumentoVinculo"("documentoId");

-- CreateIndex
CREATE INDEX "DocumentoVinculo_tipo_alvoId_idx" ON "DocumentoVinculo"("tipo", "alvoId");

-- Backfill: contratos (e demais) com vínculo único passam a ter linha na N:N.
INSERT INTO "DocumentoVinculo" ("id", "documentoId", "tipo", "alvoId", "createdAt")
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6))),
       "id", 'PROPRIEDADE', "propriedadeId", CURRENT_TIMESTAMP
FROM "Documento"
WHERE "propriedadeId" IS NOT NULL AND TRIM("propriedadeId") != '';

INSERT INTO "DocumentoVinculo" ("id", "documentoId", "tipo", "alvoId", "createdAt")
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6))),
       "id", 'VEICULO', "veiculoId", CURRENT_TIMESTAMP
FROM "Documento"
WHERE "veiculoId" IS NOT NULL AND TRIM("veiculoId") != '';

INSERT INTO "DocumentoVinculo" ("id", "documentoId", "tipo", "alvoId", "createdAt")
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(2)) || '-' || hex(randomblob(6))),
       "id", 'FUNCIONARIO', "funcionarioId", CURRENT_TIMESTAMP
FROM "Documento"
WHERE "funcionarioId" IS NOT NULL AND TRIM("funcionarioId") != '';
