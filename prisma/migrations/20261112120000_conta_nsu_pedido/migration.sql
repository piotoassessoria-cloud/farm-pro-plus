-- DfeNsuCursor: isolar por contaId + documento + ambiente
-- SQLite: recria tabela com nova unique (Prisma/SQLite pattern)

PRAGMA foreign_keys=OFF;

CREATE TABLE "DfeNsuCursor_new" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contaId" TEXT NOT NULL DEFAULT 'default',
    "documento" TEXT NOT NULL,
    "ambiente" TEXT NOT NULL,
    "ultNSU" TEXT NOT NULL DEFAULT '000000000000000',
    "maxNSU" TEXT NOT NULL DEFAULT '000000000000000',
    "consultadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cStat" TEXT NOT NULL DEFAULT ''
);

INSERT INTO "DfeNsuCursor_new" ("id", "contaId", "documento", "ambiente", "ultNSU", "maxNSU", "consultadoEm", "cStat")
SELECT
  d."id",
  COALESCE(
    (
      SELECT p."contaId"
      FROM "Produtor" p
      WHERE REPLACE(REPLACE(REPLACE(p."documento", '.', ''), '-', ''), '/', '') =
            REPLACE(REPLACE(REPLACE(d."documento", '.', ''), '-', ''), '/', '')
      ORDER BY CASE WHEN p."contaId" != 'default' THEN 0 ELSE 1 END
      LIMIT 1
    ),
    'default'
  ),
  d."documento",
  d."ambiente",
  d."ultNSU",
  d."maxNSU",
  d."consultadoEm",
  d."cStat"
FROM "DfeNsuCursor" d;

DROP TABLE "DfeNsuCursor";
ALTER TABLE "DfeNsuCursor_new" RENAME TO "DfeNsuCursor";
CREATE UNIQUE INDEX "DfeNsuCursor_contaId_documento_ambiente_key" ON "DfeNsuCursor"("contaId", "documento", "ambiente");
CREATE INDEX "DfeNsuCursor_documento_idx" ON "DfeNsuCursor"("documento");
CREATE INDEX "DfeNsuCursor_contaId_idx" ON "DfeNsuCursor"("contaId");

-- PedidoCompra: adicionar contaId
ALTER TABLE "PedidoCompra" ADD COLUMN "contaId" TEXT NOT NULL DEFAULT 'default';
CREATE INDEX "PedidoCompra_contaId_idx" ON "PedidoCompra"("contaId");

PRAGMA foreign_keys=ON;
