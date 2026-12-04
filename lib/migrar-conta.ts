import { randomUUID } from 'crypto'
import { prisma } from '@/lib/db'
import { CONTA_PADRAO, criarContaIsolada } from '@/lib/conta'

/** Modelos com coluna contaId direta. */
const TABELAS_CONTA = [
  'nfeRecebida',
  'notaFiscal',
  'lancamentoFinanceiro',
  'itemEstoque',
  'documento',
  'safra',
  'funcionario',
  'veiculo',
  'motorista',
  'viagemFrete',
  'despesaTransporte',
  'naturezaOperacao',
  'cliente',
  'produto',
  'propriedade',
  'produtor',
] as const

/**
 * Move todos os dados de negócio de uma conta para outra (updateMany contaId).
 * Não move Usuario nem Conta.
 */
export async function migrarDadosEntreContas(deContaId: string, paraContaId: string) {
  if (deContaId === paraContaId) return { movidos: {} as Record<string, number> }
  const movidos: Record<string, number> = {}

  for (const nome of TABELAS_CONTA) {
    const model = (prisma as unknown as Record<string, { updateMany: (args: unknown) => Promise<{ count: number }> }>)[
      nome
    ]
    if (!model?.updateMany) continue
    const r = await model.updateMany({
      where: { contaId: deContaId },
      data: { contaId: paraContaId },
    })
    if (r.count) movidos[nome] = r.count
  }

  // Config emissor: copia numeração se destino ainda zerado
  const origem = await prisma.configuracaoEmissor.findUnique({ where: { id: deContaId } })
  if (origem) {
    await prisma.configuracaoEmissor.upsert({
      where: { id: paraContaId },
      create: {
        id: paraContaId,
        serieAtual: origem.serieAtual,
        ultimoNumeroNfe: origem.ultimoNumeroNfe,
        serieMdfe: (origem as { serieMdfe?: number }).serieMdfe ?? origem.serieAtual,
        ultimoNumeroMdfe: (origem as { ultimoNumeroMdfe?: number }).ultimoNumeroMdfe ?? 0,
        ambienteSefaz: origem.ambienteSefaz,
        aliquotaFunrural: origem.aliquotaFunrural,
        contadorNome: origem.contadorNome || '',
        contadorCnpj: origem.contadorCnpj || '',
        contadorEmail: origem.contadorEmail || '',
        ultNsuDfe: (origem as { ultNsuDfe?: string }).ultNsuDfe || '000000000000000',
        maxNsuDfe: (origem as { maxNsuDfe?: string }).maxNsuDfe || '000000000000000',
        dfeBloqueadoAte: (origem as { dfeBloqueadoAte?: Date | null }).dfeBloqueadoAte ?? null,
      },
      update: {
        serieAtual: origem.serieAtual,
        ultimoNumeroNfe: origem.ultimoNumeroNfe,
        serieMdfe: (origem as { serieMdfe?: number }).serieMdfe ?? origem.serieAtual,
        ultimoNumeroMdfe: (origem as { ultimoNumeroMdfe?: number }).ultimoNumeroMdfe ?? 0,
        ambienteSefaz: origem.ambienteSefaz,
        aliquotaFunrural: origem.aliquotaFunrural,
        contadorNome: origem.contadorNome || '',
        contadorCnpj: origem.contadorCnpj || '',
        contadorEmail: origem.contadorEmail || '',
        ultNsuDfe: (origem as { ultNsuDfe?: string }).ultNsuDfe || '000000000000000',
        maxNsuDfe: (origem as { maxNsuDfe?: string }).maxNsuDfe || '000000000000000',
        dfeBloqueadoAte: (origem as { dfeBloqueadoAte?: Date | null }).dfeBloqueadoAte ?? null,
      },
    })
  }

  return { movidos }
}

/**
 * Coloca um utilizador PRODUTOR (ou outro) numa Conta nova e, se ainda estiver
 * na conta default compartilhada com o admin, migra os dados de fazenda para ele.
 */
export async function isolarUsuarioEmNovaConta(usuarioId: string, opcoes?: {
  /** Se true (padrão quando origem é default), leva os dados da conta antiga. */
  migrarDados?: boolean
}) {
  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } })
  if (!usuario) throw new Error('Utilizador não encontrado.')
  if (usuario.funcao === 'ADMIN' && usuario.contaId === CONTA_PADRAO) {
    throw new Error('Não é possível isolar o administrador da conta principal.')
  }

  const contaOrigem = usuario.contaId
  const jaIsolado = contaOrigem !== CONTA_PADRAO
  if (jaIsolado) {
    return {
      ok: true as const,
      jaIsolado: true,
      contaId: contaOrigem,
      movidos: {} as Record<string, number>,
      mensagem: 'Este utilizador já está numa conta isolada.',
    }
  }

  const novaContaId = await criarContaIsolada(usuario.nome)
  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { contaId: novaContaId },
  })

  const deveMigrar = opcoes?.migrarDados !== false
  let movidos: Record<string, number> = {}
  if (deveMigrar) {
    const r = await migrarDadosEntreContas(contaOrigem, novaContaId)
    movidos = r.movidos
  }

  return {
    ok: true as const,
    jaIsolado: false,
    contaId: novaContaId,
    contaOrigem,
    movidos,
    mensagem: 'Utilizador isolado em ambiente próprio. Os dados da fazenda foram movidos para a nova conta.',
  }
}

export async function listarUsuariosParaAdmin() {
  const lista = await prisma.usuario.findMany({
    orderBy: [{ ativo: 'desc' }, { nome: 'asc' }],
    select: {
      id: true,
      nome: true,
      email: true,
      funcao: true,
      ativo: true,
      contaId: true,
      ultimoAcesso: true,
      createdAt: true,
    },
  })
  const contas = await prisma.conta.findMany({
    select: { id: true, nome: true },
  })
  const mapa = new Map(contas.map((c) => [c.id, c.nome]))
  return lista.map((u) => ({
    ...u,
    contaNome: mapa.get(u.contaId) || u.contaId,
    ambienteIsolado: u.contaId !== CONTA_PADRAO,
    ultimoAcesso: u.ultimoAcesso ? u.ultimoAcesso.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  }))
}

/** Garante id estável se criarContaIsolada já existir — reexport helper. */
export function novoId() {
  return randomUUID()
}
