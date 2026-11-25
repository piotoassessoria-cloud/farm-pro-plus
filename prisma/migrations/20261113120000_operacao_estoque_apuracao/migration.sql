-- AlterTable RegistroOperacao: volumes de colheita
ALTER TABLE "RegistroOperacao" ADD COLUMN "volumeKg" REAL;
ALTER TABLE "RegistroOperacao" ADD COLUMN "volumeSacas" REAL;

-- CreateIndex
CREATE INDEX "RegistroOperacao_safraId_idx" ON "RegistroOperacao"("safraId");
CREATE INDEX "RegistroOperacao_talhaoId_idx" ON "RegistroOperacao"("talhaoId");

-- AlterTable MovimentacaoEstoque: vínculos denormalizados
ALTER TABLE "MovimentacaoEstoque" ADD COLUMN "contaId" TEXT;
ALTER TABLE "MovimentacaoEstoque" ADD COLUMN "safraId" TEXT;
ALTER TABLE "MovimentacaoEstoque" ADD COLUMN "talhaoId" TEXT;

-- CreateIndex
CREATE INDEX "MovimentacaoEstoque_contaId_idx" ON "MovimentacaoEstoque"("contaId");
CREATE INDEX "MovimentacaoEstoque_safraId_idx" ON "MovimentacaoEstoque"("safraId");
CREATE INDEX "MovimentacaoEstoque_talhaoId_idx" ON "MovimentacaoEstoque"("talhaoId");
CREATE INDEX "MovimentacaoEstoque_registroOperacaoId_idx" ON "MovimentacaoEstoque"("registroOperacaoId");
