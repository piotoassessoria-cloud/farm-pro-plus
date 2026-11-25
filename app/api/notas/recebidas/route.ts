import { exigirSessao } from '@/lib/auth'
import {
  listarNfeRecebidas,
  upsertNfeRecebidaDeDocumento,
} from '@/lib/nfe-recebida'
import type { DocumentoContra } from '@/lib/nfe/distribuicao'
import { lerDadosXmlNfe } from '@/lib/nfe/xml-nfe-leitura'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status') || searchParams.get('statusProcessamento')
  const busca = searchParams.get('busca') || searchParams.get('q')
  const chave = searchParams.get('chave')
  const id = searchParams.get('id')
  const incluirIgnoradas = searchParams.get('incluirIgnoradas') === '1'
  const pediuTodas = searchParams.get('todasContas') === '1'
  const todasContas = gate.usuario.funcao === 'ADMIN' && pediuTodas

  try {
    const notas = await listarNfeRecebidas({
      contaId: gate.contaId,
      statusProcessamento: status,
      busca,
      chave,
      id,
      incluirIgnoradas,
      todasContas,
    })
    return Response.json({ ok: true, notas, todasContas })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao listar NF-e recebidas.'
    return Response.json({ ok: false, erro: mensagem, notas: [] }, { status: 500 })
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
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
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
      return Response.json({ ok: false, erro: 'Informe xml ou documentos.' }, { status: 400 })
    }
    const dados = lerDadosXmlNfe(xml)
    if (!dados || dados.chave.replace(/\D/g, '').length !== 44) {
      return Response.json({ ok: false, erro: 'XML de NF-e não reconhecido.' }, { status: 400 })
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
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
