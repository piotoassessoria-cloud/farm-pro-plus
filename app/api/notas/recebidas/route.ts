import { exigirSessao } from '@/lib/auth'
import {
  listarNfeRecebidas,
  upsertNfeRecebidaDeDocumento,
} from '@/lib/nfe-recebida'
import type { DocumentoContra } from '@/lib/nfe/distribuicao'
import { lerDadosXmlNfe } from '@/lib/nfe/xml-nfe-leitura'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status') || searchParams.get('statusProcessamento')
  const busca = searchParams.get('busca') || searchParams.get('q')
  const chave = searchParams.get('chave')
  const id = searchParams.get('id')
  const incluirIgnoradas = searchParams.get('incluirIgnoradas') === '1'

  try {
    const notas = await listarNfeRecebidas({
      contaId: gate.contaId,
      statusProcessamento: status,
      busca,
      chave,
      id,
      incluirIgnoradas,
    })
    return Response.json({ ok: true, notas })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao listar NF-e recebidas.', { notas: [] })
  }
}

/** Importação avulsa / migração: corpo com xml ou documento DistDFe. */
export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  try {
    const produtorId = corpo.produtorId ? String(corpo.produtorId) : null
    const contaId = gate.contaId

    if (Array.isArray(corpo.documentos)) {
      let novas = 0
      for (const raw of corpo.documentos as DocumentoContra[]) {
        const antes = await listarNfeRecebidas({
          contaId,
          chave: raw.chave,
          incluirIgnoradas: true,
        })
        const row = await upsertNfeRecebidaDeDocumento({
          produtorId,
          contaId,
          documento: raw,
        })
        if (row && antes.length === 0 && raw.tipo === 'nota') novas += 1
      }
      const notas = await listarNfeRecebidas({ contaId, incluirIgnoradas: false })
      return Response.json({ ok: true, novas, notas })
    }

    const xml = String(corpo.xml || '')
    if (!xml.trim()) {
      return jsonErro(400, 'Informe xml ou documentos.')
    }
    const dados = lerDadosXmlNfe(xml)
    if (!dados || dados.chave.replace(/\D/g, '').length !== 44) {
      return jsonErro(400, 'XML de NF-e não reconhecido.')
    }
    const documento: DocumentoContra = {
      nsu: '000000000000000',
      tipo: 'nota',
      chave: dados.chave,
      serie: String(dados.serie),
      numero: String(dados.numero),
      dhEmi: dados.dhEmi,
      emitente: dados.emitente.nome,
      documentoEmitente: dados.emitente.documento.replace(/\D/g, ''),
      ieEmitente: dados.emitente.inscricaoEstadual || '',
      ieDestinatario: dados.destinatario.inscricaoEstadual || '',
      valor: dados.totalNota,
      protocolo: dados.protocolo,
      cSitNFe: '1',
      xml,
      resumo: false,
    }
    const item = await upsertNfeRecebidaDeDocumento({ produtorId, contaId, documento })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao importar NF-e recebida.'
    return jsonErro(500, mensagem)
  }
}
