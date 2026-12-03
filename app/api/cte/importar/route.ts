import { exigirSessao } from '@/lib/auth'
import { detectarTipoXml, importarCteXml } from '@/lib/cte/importar'
import { jsonErro } from '@/lib/api-resposta'
export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let body: { xml?: string; xmls?: string[] }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  const lista = [
    ...(body.xml ? [body.xml] : []),
    ...(Array.isArray(body.xmls) ? body.xmls : []),
  ].filter((x) => String(x || '').trim())

  if (lista.length === 0) {
    return jsonErro(400, 'Envie ao menos um XML.')
  }

  const resultados: Array<{
    ok: boolean
    tipo: string
    mensagem: string
    chave?: string
    origem?: string
    novo?: boolean
  }> = []

  let importados = 0
  let duplicados = 0
  let erros = 0

  for (const xml of lista) {
    const tipo = detectarTipoXml(xml)
    if (tipo === 'nfe') {
      resultados.push({
        ok: false,
        tipo: 'nfe',
        mensagem: 'XML de NF-e detectado — use a aba Importar XML (NF-e) ou envie só CT-e neste lote.',
      })
      erros += 1
      continue
    }
    if (tipo !== 'cte') {
      resultados.push({ ok: false, tipo: 'desconhecido', mensagem: 'Arquivo não é CT-e nem NF-e.' })
      erros += 1
      continue
    }
    const r = await importarCteXml(xml, gate.contaId)
    if (!r.ok) {
      resultados.push({ ok: false, tipo: 'cte', mensagem: r.erro })
      erros += 1
      continue
    }
    if (r.item.novo) importados += 1
    else duplicados += 1
    resultados.push({
      ok: true,
      tipo: 'cte',
      mensagem: r.item.novo
        ? `CT-e ${r.item.serie}/${r.item.numero} importado (${r.item.origem === 'EMITIDA' ? 'emitido' : 'tomado'}).`
        : `CT-e ${r.item.chaveAcesso} já estava importado.`,
      chave: r.item.chaveAcesso,
      origem: r.item.origem,
      novo: r.item.novo,
    })
  }

  return Response.json({
    ok: erros === 0 || importados + duplicados > 0,
    importados,
    duplicados,
    erros,
    resultados,
    mensagem: resumir(importados, duplicados, erros),
  })
}

function resumir(importados: number, duplicados: number, erros: number) {
  const partes: string[] = []
  if (importados) partes.push(`${importados} CT-e novo(s)`)
  if (duplicados) partes.push(`${duplicados} já existia(m)`)
  if (erros) partes.push(`${erros} com erro`)
  return partes.length ? partes.join(' · ') : 'Nenhum arquivo processado.'
}
