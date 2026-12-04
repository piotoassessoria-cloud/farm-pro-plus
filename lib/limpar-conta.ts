import { prisma } from '@/lib/db'
import { CONTA_PADRAO } from '@/lib/conta'

export type ResultadoLimpezaConta = {
  contaId: string
  email?: string
  removidos: Record<string, number>
  usuarioRemovido: boolean
  contaRemovida: boolean
}

function add(removidos: Record<string, number>, nome: string, count: number) {
  if (count > 0) removidos[nome] = (removidos[nome] || 0) + count
}

export async function limparDadosDaConta(contaId: string): Promise<Record<string, number>> {
  const removidos: Record<string, number> = {}

  const produtores = await prisma.produtor.findMany({
    where: { contaId },
    select: { id: true, documento: true },
  })
  const produtorIds = produtores.map((p) => p.id)
  const docs = produtores.map((p) => p.documento.replace(/\D/g, '')).filter(Boolean)

  // NfeRecebida por conta ou pelo produtor/documento do Andre
  add(
    removidos,
    'nfeRecebida',
    (
      await prisma.nfeRecebida.deleteMany({
        where: {
          OR: [
            { contaId },
            ...(produtorIds.length ? [{ produtorId: { in: produtorIds } }] : []),
          ],
        },
      })
    ).count,
  )

  const itens = await prisma.itemEstoque.findMany({ where: { contaId }, select: { id: true } })
  if (itens.length) {
    add(
      removidos,
      'movimentacaoEstoque',
      (await prisma.movimentacaoEstoque.deleteMany({ where: { itemId: { in: itens.map((i) => i.id) } } }))
        .count,
    )
  }

  const veiculos = await prisma.veiculo.findMany({
    where: { contaId },
    select: { id: true, placa: true },
  })
  if (veiculos.length) {
    const vids = veiculos.map((v) => v.id)
    const placas = veiculos.map((v) => v.placa)
    add(removidos, 'abastecimento', (await prisma.abastecimento.deleteMany({ where: { veiculoId: { in: vids } } })).count)
    add(
      removidos,
      'manutencaoVeiculo',
      (await prisma.manutencaoVeiculo.deleteMany({ where: { veiculoId: { in: vids } } })).count,
    )
    add(
      removidos,
      'manutencaoPreventiva',
      (await prisma.manutencaoPreventiva.deleteMany({ where: { contaId } })).count,
    )
    add(
      removidos,
      'documentoFrota',
      (await prisma.documentoFrota.deleteMany({ where: { cavaloPlaca: { in: placas } } })).count,
    )
    add(
      removidos,
      'viagemOperacional',
      (await prisma.viagemOperacional.deleteMany({ where: { veiculoId: { in: vids } } })).count,
    )
  }

  const funcionarios = await prisma.funcionario.findMany({ where: { contaId }, select: { id: true } })
  if (funcionarios.length) {
    add(
      removidos,
      'apontamentoDiaria',
      (
        await prisma.apontamentoDiaria.deleteMany({
          where: { funcionarioId: { in: funcionarios.map((f) => f.id) } },
        })
      ).count,
    )
  }

  const safras = await prisma.safra.findMany({ where: { contaId }, select: { id: true } })
  if (safras.length) {
    const sids = safras.map((s) => s.id)
    add(
      removidos,
      'registroOperacao',
      (await prisma.registroOperacao.deleteMany({ where: { safraId: { in: sids } } })).count,
    )
    add(removidos, 'talhao', (await prisma.talhao.deleteMany({ where: { safraId: { in: sids } } })).count)
  }

  add(removidos, 'notaFiscal', (await prisma.notaFiscal.deleteMany({ where: { contaId } })).count)
  add(
    removidos,
    'lancamentoFinanceiro',
    (await prisma.lancamentoFinanceiro.deleteMany({ where: { contaId } })).count,
  )
  add(removidos, 'itemEstoque', (await prisma.itemEstoque.deleteMany({ where: { contaId } })).count)
  add(removidos, 'documento', (await prisma.documento.deleteMany({ where: { contaId } })).count)
  add(removidos, 'safra', (await prisma.safra.deleteMany({ where: { contaId } })).count)
  add(removidos, 'funcionario', (await prisma.funcionario.deleteMany({ where: { contaId } })).count)
  add(removidos, 'viagemFrete', (await prisma.viagemFrete.deleteMany({ where: { contaId } })).count)
  add(
    removidos,
    'despesaTransporte',
    (await prisma.despesaTransporte.deleteMany({ where: { contaId } })).count,
  )
  add(removidos, 'motorista', (await prisma.motorista.deleteMany({ where: { contaId } })).count)
  add(removidos, 'veiculo', (await prisma.veiculo.deleteMany({ where: { contaId } })).count)
  add(
    removidos,
    'naturezaOperacao',
    (await prisma.naturezaOperacao.deleteMany({ where: { contaId } })).count,
  )
  add(removidos, 'cliente', (await prisma.cliente.deleteMany({ where: { contaId } })).count)
  add(removidos, 'produto', (await prisma.produto.deleteMany({ where: { contaId } })).count)
  add(removidos, 'propriedade', (await prisma.propriedade.deleteMany({ where: { contaId } })).count)
  add(removidos, 'produtor', (await prisma.produtor.deleteMany({ where: { contaId } })).count)

  // Pedidos de compra da conta (avulsos e NF-e)
  add(removidos, 'pedidoCompra', (await prisma.pedidoCompra.deleteMany({ where: { contaId } })).count)

  // Cursor DistDFe isolado por conta
  add(removidos, 'dfeNsuCursor', (await prisma.dfeNsuCursor.deleteMany({ where: { contaId } })).count)

  await prisma.configuracaoEmissor
    .updateMany({
      where: { id: contaId },
      data: {
        ultimoNumeroNfe: 0,
        ultimoNumeroMdfe: 0,
        contadorNome: '',
        contadorCnpj: '',
        contadorEmail: '',
        ultNsuDfe: '000000000000000',
        maxNsuDfe: '000000000000000',
        dfeBloqueadoAte: null,
      },
    })
    .catch(() => {})

  return removidos
}

export async function purgarContaPorEmailOuId(input: {
  email?: string
  contaId?: string
  removerUsuario?: boolean
}): Promise<ResultadoLimpezaConta> {
  let contaId = String(input.contaId || '').trim()
  let email: string | undefined
  let usuarioId: string | undefined

  if (!contaId && input.email) {
    const emailNorm = String(input.email).trim().toLowerCase()
    const u = await prisma.usuario.findUnique({ where: { email: emailNorm } })
    if (!u) throw new Error(`Utilizador não encontrado: ${emailNorm}`)
    contaId = u.contaId
    email = u.email
    usuarioId = u.id
  }

  if (!contaId) throw new Error('Informe email ou contaId.')

  if (!email) {
    const u = await prisma.usuario.findFirst({ where: { contaId } })
    email = u?.email
    usuarioId = u?.id
  }

  const removidos = await limparDadosDaConta(contaId)
  let usuarioRemovido = false
  let contaRemovida = false

  if (input.removerUsuario !== false) {
    if (usuarioId) {
      await prisma.usuario.delete({ where: { id: usuarioId } })
      usuarioRemovido = true
    } else {
      const r = await prisma.usuario.deleteMany({ where: { contaId } })
      usuarioRemovido = r.count > 0
    }

    if (contaId !== CONTA_PADRAO) {
      const restantes = await prisma.usuario.count({ where: { contaId } })
      if (restantes === 0) {
        await prisma.configuracaoEmissor.deleteMany({ where: { id: contaId } }).catch(() => {})
        await prisma.conta.delete({ where: { id: contaId } }).catch(() => {})
        contaRemovida = true
      }
    }
  }

  return { contaId, email, removidos, usuarioRemovido, contaRemovida }
}

/** Vincula NfeRecebida legadas à conta do produtor; órfãs vão para a conta destino (Julio/default). */
export async function atribuirLegadosAConta(contaIdDestino = CONTA_PADRAO) {
  const atualizados: Record<string, number> = {}
  const rows = await prisma.nfeRecebida.findMany({
    select: { id: true, produtorId: true, contaId: true },
  })
  for (const row of rows) {
    let destino = contaIdDestino
    if (row.produtorId) {
      const prod = await prisma.produtor.findUnique({
        where: { id: row.produtorId },
        select: { contaId: true },
      })
      if (prod?.contaId) destino = prod.contaId
    }
    if (row.contaId !== destino) {
      await prisma.nfeRecebida.update({
        where: { id: row.id },
        data: { contaId: destino },
      })
      atualizados.nfeRecebida = (atualizados.nfeRecebida || 0) + 1
    }
  }
  return atualizados
}
