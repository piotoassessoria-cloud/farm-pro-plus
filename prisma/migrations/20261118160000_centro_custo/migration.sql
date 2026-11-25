-- CreateTable
CREATE TABLE "CentroCusto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contaId" TEXT NOT NULL DEFAULT 'default',
    "nome" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "CentroCusto_contaId_idx" ON "CentroCusto"("contaId");

-- CreateIndex
CREATE UNIQUE INDEX "CentroCusto_contaId_codigo_key" ON "CentroCusto"("contaId", "codigo");

-- RedefineTable
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_LancamentoFinanceiro" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "descricao" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "valor" REAL NOT NULL,
    "dataVencimento" DATETIME NOT NULL,
    "dataPagamento" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PENDENTE',
    "clienteId" TEXT,
    "produtorId" TEXT,
    "origemTipo" TEXT,
    "origemId" TEXT,
    "centroCustoId" TEXT,
    "contaId" TEXT NOT NULL DEFAULT 'default',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LancamentoFinanceiro_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "Cliente" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LancamentoFinanceiro_produtorId_fkey" FOREIGN KEY ("produtorId") REFERENCES "Produtor" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LancamentoFinanceiro_centroCustoId_fkey" FOREIGN KEY ("centroCustoId") REFERENCES "CentroCusto" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_LancamentoFinanceiro" ("id", "descricao", "tipo", "categoria", "valor", "dataVencimento", "dataPagamento", "status", "clienteId", "produtorId", "origemTipo", "origemId", "contaId", "createdAt", "updatedAt")
SELECT "id", "descricao", "tipo", "categoria", "valor", "dataVencimento", "dataPagamento", "status", "clienteId", "produtorId", "origemTipo", "origemId", "contaId", "createdAt", "updatedAt" FROM "LancamentoFinanceiro";
DROP TABLE "LancamentoFinanceiro";
ALTER TABLE "new_LancamentoFinanceiro" RENAME TO "LancamentoFinanceiro";
CREATE INDEX "LancamentoFinanceiro_contaId_idx" ON "LancamentoFinanceiro"("contaId");
CREATE INDEX "LancamentoFinanceiro_centroCustoId_idx" ON "LancamentoFinanceiro"("centroCustoId");
CREATE UNIQUE INDEX "LancamentoFinanceiro_origemTipo_origemId_key" ON "LancamentoFinanceiro"("origemTipo", "origemId");
CREATE INDEX "LancamentoFinanceiro_origemTipo_origemId_idx" ON "LancamentoFinanceiro"("origemTipo", "origemId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
