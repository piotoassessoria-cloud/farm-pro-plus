-- CreateTable
CREATE TABLE "MatriculaImovel" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "numero" TEXT NOT NULL,
    "cartorio" TEXT NOT NULL DEFAULT '',
    "comarca" TEXT NOT NULL DEFAULT '',
    "areaHa" REAL,
    "propriedadeId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MatriculaImovel_propriedadeId_fkey" FOREIGN KEY ("propriedadeId") REFERENCES "Propriedade" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "MatriculaImovel_propriedadeId_idx" ON "MatriculaImovel"("propriedadeId");

-- CreateIndex
CREATE INDEX "MatriculaImovel_numero_idx" ON "MatriculaImovel"("numero");
