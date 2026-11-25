import { exigirSessao } from '@/lib/auth'
import {
  PASTAS_EXPORT_PADRAO,
  previewExportContador,
  resolverContasExport,
  type PastasExportContador,
} from '@/lib/export-contador'

function lerPastas(url: URL): Partial<PastasExportContador> {
  const pastas: Partial<PastasExportContador> = {}
  for (const chave of Object.keys(PASTAS_EXPORT_PADRAO) as (keyof PastasExportContador)[]) {
    const v = url.searchParams.get(chave)
    if (v === '0' || v === 'false') pastas[chave] = false
    if (v === '1' || v === 'true') pastas[chave] = true
  }
  return pastas
}

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const mes = Number(url.searchParams.get('mes') || 0)
  const ano = Number(url.searchParams.get('ano') || 0)
  if (!mes || mes < 1 || mes > 12 || !ano || ano < 2000) {
    return Response.json({ ok: false, erro: 'Informe mês e ano válidos.' }, { status: 400 })
  }

  const contaIdsParam = url.searchParams.get('contaIds')
  const resolvido = await resolverContasExport(gate, {
    contaId: url.searchParams.get('contaId'),
    todas: url.searchParams.get('todas') === '1',
    contaIds: contaIdsParam ? contaIdsParam.split(',').map((s) => s.trim()) : undefined,
  })
  if (!resolvido.ok) {
    return Response.json({ ok: false, erro: resolvido.erro }, { status: resolvido.status })
  }

  try {
    const preview = await previewExportContador({
      contaIds: resolvido.contaIds,
      mes,
      ano,
      pastas: lerPastas(url),
    })
    return Response.json(preview)
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Falha na prévia do pacote.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
