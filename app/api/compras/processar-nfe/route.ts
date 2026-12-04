import { exigirSessao } from '@/lib/auth'
import {
  garantirNotaRecebida,
  obterNotaRecebida,
  processarNfeFazenda,
  processarNfePessoal,
  processarNfeTransporte,
  type ItemFazendaInput,
  type ItemFrotaInput,
} from '@/lib/compras-nfe-recebida'
import { prisma } from '@/lib/db'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id') || searchParams.get('chave')
  if (!id) return jsonErro(400, 'Informe id ou chave.')
  const resultado = await obterNotaRecebida(id, gate.contaId)
  if (!resultado) return jsonErro(404, 'Nota não encontrada.')
  return Response.json({
    ok: true,
    nota: resultado.nota,
    dados: resultado.dados,
  })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  const acao = String(corpo.acao || 'processar')

  try {
    if (acao === 'registrar' || acao === 'abrir') {
      const chave = String(corpo.chave || '')
      const xml = String(corpo.xml || '')
      const produtorId = String(corpo.produtorId || '')
      if (!chave || !xml) {
        return jsonErro(400, 'Informe a chave e o XML da NF-e.')
      }
      const { nota, dados } = await garantirNotaRecebida({
        contaId: gate.contaId,
        chave,
        xml,
        produtorId: produtorId || undefined,
        propriedadeId: corpo.propriedadeId ? String(corpo.propriedadeId) : undefined,
        produtorNome: corpo.produtorNome ? String(corpo.produtorNome) : undefined,
        produtorDocumento: corpo.produtorDocumento ? String(corpo.produtorDocumento) : undefined,
        ieDestinatario: corpo.ieDestinatario ? String(corpo.ieDestinatario) : undefined,
      })
      return Response.json({ ok: true, nota, dados })
    }

    const destino = String(corpo.destino || '').toUpperCase()
    const notaFiscalId = String(corpo.notaFiscalId || '')
    if (!notaFiscalId) {
      return jsonErro(400, 'Informe notaFiscalId.')
    }

    const notaDaConta = await prisma.notaFiscal.findFirst({
      where: { id: notaFiscalId, contaId: gate.contaId },
      select: { id: true },
    })
    if (!notaDaConta) {
      return jsonErro(404, 'Nota não encontrada nesta conta.')
    }

    if (destino === 'FAZENDA') {
      const itens = Array.isArray(corpo.itens) ? (corpo.itens as ItemFazendaInput[]) : []
      const resultado = await processarNfeFazenda({
        notaFiscalId,
        itens,
        dataVencimento: corpo.dataVencimento ? String(corpo.dataVencimento) : undefined,
        statusPagamento: corpo.statusPagamento ? String(corpo.statusPagamento) : 'A_PAGAR',
      })
      return Response.json({ ok: true, ...resultado })
    }

    if (destino === 'TRANSPORTE') {
      const itens = Array.isArray(corpo.itens) ? (corpo.itens as ItemFrotaInput[]) : undefined
      const resultado = await processarNfeTransporte({
        notaFiscalId,
        veiculoPlaca: String(corpo.veiculoPlaca || ''),
        codigoViagem: corpo.codigoViagem ? String(corpo.codigoViagem) : null,
        hodometroKm:
          corpo.hodometroKm == null || corpo.hodometroKm === ''
            ? null
            : Number(corpo.hodometroKm),
        dataVencimento: corpo.dataVencimento ? String(corpo.dataVencimento) : undefined,
        statusPagamento: corpo.statusPagamento ? String(corpo.statusPagamento) : 'A_PAGAR',
        itens,
        categoria: corpo.categoria ? String(corpo.categoria) : undefined,
        tipoManutencao: corpo.tipoManutencao ? String(corpo.tipoManutencao) : null,
        detalheDespesa: corpo.detalheDespesa ? String(corpo.detalheDespesa) : undefined,
        qtd: corpo.qtd == null ? undefined : Number(corpo.qtd),
        valorLitro:
          corpo.valorLitro == null || corpo.valorLitro === '' ? null : Number(corpo.valorLitro),
        tanqueCheio: corpo.tanqueCheio !== false,
      })
      return Response.json({ ok: true, ...resultado })
    }

    if (destino === 'PESSOAL') {
      const resultado = await processarNfePessoal({ notaFiscalId })
      return Response.json({ ok: true, ...resultado })
    }

    return jsonErro(400, 'Destino inválido. Use FAZENDA, TRANSPORTE ou PESSOAL (ou acao=registrar).')
  } catch (error) {
    return respostaDeErro(error, 'Falha ao processar NF-e.')
  }
}
