-- CreateTable
CREATE TABLE "Produtor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "documento" TEXT NOT NULL,
    "inscricaoEstadual" TEXT NOT NULL DEFAULT '',
    "inscricoesEstaduais" TEXT NOT NULL DEFAULT '[]',
    "telefone" TEXT NOT NULL DEFAULT '',
    "endereco" TEXT NOT NULL DEFAULT '',
    "uf" TEXT,
    "certificado" TEXT,
    "certificadoPfx" TEXT,
    "certificadoSenha" TEXT,
    "certificadoArquivo" TEXT,
    "diasVencimento" INTEGER,
    "vencimento" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "envioAutomatico" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Propriedade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "inscricaoEstadual" TEXT NOT NULL DEFAULT '',
    "municipioUf" TEXT NOT NULL DEFAULT '',
    "areaHa" REAL NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Cliente" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "documento" TEXT NOT NULL,
    "inscricaoEstadual" TEXT NOT NULL DEFAULT '',
    "municipioUf" TEXT NOT NULL DEFAULT '',
    "endereco" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "indicadorIe" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "envioAutomatico" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Produto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "descricao" TEXT NOT NULL,
    "ncm" TEXT NOT NULL DEFAULT '',
    "unidade" TEXT NOT NULL DEFAULT 'KG',
    "quantidade" REAL NOT NULL DEFAULT 1,
    "valorUnitario" REAL NOT NULL DEFAULT 0,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "cfop" TEXT,
    "cst" TEXT,
    "aliquotaIcms" REAL,
    "reducaoIcms" REAL,
    "diferimentoIcms" REAL,
    "aliquotaFcp" REAL,
    "baseStRetido" REAL,
    "aliquotaSt" REAL,
    "icmsStRetido" REAL,
    "icmsSubstituto" REAL,
    "ibsCbs" TEXT,
    "icmsDesonerado" BOOLEAN NOT NULL DEFAULT false,
    "incluirDescricao" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "NotaFiscal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "numeroNota" INTEGER NOT NULL,
    "serie" INTEGER NOT NULL,
    "chaveAcesso" TEXT NOT NULL,
    "dataEmissao" TEXT NOT NULL,
    "produtorId" TEXT NOT NULL,
    "propriedadeId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "total" REAL NOT NULL DEFAULT 0,
    "payload" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "NotaFiscal_produtorId_fkey" FOREIGN KEY ("produtorId") REFERENCES "Produtor" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "NotaFiscal_chaveAcesso_idx" ON "NotaFiscal"("chaveAcesso");

-- CreateIndex
CREATE INDEX "NotaFiscal_status_idx" ON "NotaFiscal"("status");

-- CreateIndex
CREATE INDEX "NotaFiscal_produtorId_idx" ON "NotaFiscal"("produtorId");
