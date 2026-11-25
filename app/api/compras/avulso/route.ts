import { exigirSessao } from '@/lib/auth'
import {
  listarNfeRecebidasPrisma,
  listarPedidosAvulsos,
  processarAvulsoFazenda,
  processarAvulsoTransporte,
} from '@/lib/compras-avulso'
import { listarPedidosCompra } from '@/lib/persistencia-modulos'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const [nfeRecebidas, pedidosAvulsos, pedidos] = await Promise.all([
    listarNfeRecebidasPrisma(gate.contaId),
    listarPedidosAvulsos(gate.contaId),
    listarPedidosCompra(gate.contaId),
  ])
  return Response.json({ nfeRecebidas, pedidosAvulsos, pedidos })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  const destino = String(corpo.destino || '').toUpperCase()
  try {
    if (destino === 'FAZENDA') {
      const resultado = await processarAvulsoFazenda({
        contaId: gate.contaId,
        data: corpo.data ? String(corpo.data) : undefined,
        descricao: String(corpo.descricao || ''),
        quantidade: corpo.quantidade == null ? undefined : Number(corpo.quantidade),
        valorUnitario: corpo.valorUnitario == null ? undefined : Number(corpo.valorUnitario),
        valorTotal: corpo.valorTotal == null ? undefined : Number(corpo.valorTotal),
        unidade: corpo.unidade ? String(corpo.unidade) : undefined,
        categoriaItem: corpo.categoriaItem ? String(corpo.categoriaItem) : undefined,
        ncm: corpo.ncm ? String(corpo.ncm) : undefined,
        itemEstoqueId: corpo.itemEstoqueId ? String(corpo.itemEstoqueId) : null,
        criarItem: corpo.criarItem !== false,
        nomeItem: corpo.nomeItem ? String(corpo.nomeItem) : undefined,
        statusPagamento: corpo.statusPagamento ? String(corpo.statusPagamento) : undefined,
        dataVencimento: corpo.dataVencimento ? String(corpo.dataVencimento) : undefined,
      })
      return Response.json({ ok: true, ...resultado })
    }
    if (destino === 'TRANSPORTE' || destino === 'FROTA') {
      const resultado = await processarAvulsoTransporte({
        contaId: gate.contaId,
        data: corpo.data ? String(corpo.data) : undefined,
        detalheDespesa: String(corpo.descricao || corpo.detalheDespesa || ''),
        valor: Number(corpo.valor) || 0,
        veiculoPlaca: String(corpo.veiculoPlaca || ''),
        categoria: String(corpo.categoria || 'OUTROS'),
        quantidade:
          corpo.litros == null && corpo.quantidade == null
            ? undefined
            : Number(corpo.litros ?? corpo.quantidade),
        valorLitro: corpo.valorLitro == null ? undefined : Number(corpo.valorLitro),
        hodometroKm:
          corpo.hodometro == null && corpo.hodometroKm == null
            ? null
            : Number(corpo.hodometro ?? corpo.hodometroKm),
        tanqueCheio: corpo.tanqueCheio !== false,
        statusPagamento: corpo.statusPagamento ? String(corpo.statusPagamento) : undefined,
      })
      return Response.json({ ok: true, ...resultado })
    }
    return Response.json({ ok: false, erro: 'Destino inválido.' }, { status: 400 })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao processar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
