import { randomUUID } from 'crypto'
import { prisma } from '@/lib/db'

export const CONTA_PADRAO = 'default'

export async function garantirContaPadrao(nome = 'Conta principal') {
  await prisma.conta.upsert({
    where: { id: CONTA_PADRAO },
    create: { id: CONTA_PADRAO, nome },
    update: {},
  })
  return CONTA_PADRAO
}

export async function criarContaIsolada(nome: string) {
  const id = randomUUID()
  await prisma.conta.create({
    data: { id, nome: nome.trim() || 'Nova conta' },
  })
  // Configuração fiscal própria do ambiente (id = contaId)
  const base = await prisma.configuracaoEmissor.findUnique({ where: { id: CONTA_PADRAO } })
  await prisma.configuracaoEmissor.upsert({
    where: { id },
    create: {
      id,
      serieAtual: base?.serieAtual ?? 920,
      ultimoNumeroNfe: 0,
      serieMdfe: (base as { serieMdfe?: number } | null)?.serieMdfe ?? base?.serieAtual ?? 920,
      ultimoNumeroMdfe: 0,
      ambienteSefaz: base?.ambienteSefaz ?? 1,
      aliquotaFunrural: base?.aliquotaFunrural ?? 1.5,
      contadorNome: '',
      contadorCnpj: '',
      contadorEmail: '',
    },
    update: {},
  })
  return id
}

export type SessaoComConta = {
  id: string
  nome: string
  email: string
  funcao: string
  contaId: string
}
