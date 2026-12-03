-- Idempotência financeira por conta: troca unique global (origemTipo, origemId)
-- por unique multi-conta (contaId, origemTipo, origemId).
-- Pré-check: sem duplicatas em (contaId, origemTipo, origemId).

DROP INDEX IF EXISTS "LancamentoFinanceiro_origemTipo_origemId_key";

CREATE UNIQUE INDEX "LancamentoFinanceiro_contaId_origemTipo_origemId_key"
ON "LancamentoFinanceiro"("contaId", "origemTipo", "origemId");
