import { exigirSessao } from '@/lib/auth'
import {
  gerarZipExportContador,
  PASTAS_EXPORT_PADRAO,
  type PastasExportContador,
  resolverContasExport,
} from '@/lib/export-contador'

type Body = {
  contaId?: string | null
  contaIds?: string[]
  todas?: boolean
  mes?: number
  ano?: number
  pastas?: Partial<PastasExportContador>
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  const mes = Number(body.mes || 0)
  const ano = Number(body.ano || 0)
  if (!mes || mes < 1 || mes > 12 || !ano || ano < 2000) {
    return Response.json({ ok: false, erro: 'Informe mês e ano válidos.' }, { status: 400 })
  }

  const resolvido = await resolverContasExport(gate, {
    contaId: body.contaId,
    contaIds: body.contaIds,
    todas: Boolean(body.todas),
  })
  if (!resolvido.ok) {
    return Response.json({ ok: false, erro: resolvido.erro }, { status: resolvido.status })
  }

  try {
    const resultado = await gerarZipExportContador({
      contaIds: resolvido.contaIds,
      mes,
      ano,
      pastas: { ...PASTAS_EXPORT_PADRAO, ...body.pastas },
    })

    // Cópia em ArrayBuffer “limpo” para Response (evita SharedArrayBuffer).
    const ab = new ArrayBuffer(resultado.bytes.byteLength)
    new Uint8Array(ab).set(resultado.bytes)

    return new Response(ab, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${resultado.nomeArquivo}"`,
        'Cache-Control': 'no-store',
        'X-AgroNota-Contagem': JSON.stringify(resultado.contagem),
        'X-AgroNota-Arquivo': resultado.nomeArquivo,
      },
    })
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Falha ao gerar o pacote do contador.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

/** Alternativa GET com query string (mesmos filtros da prévia). */
export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const url = new URL(request.url)
  const mes = Number(url.searchParams.get('mes') || 0)
  const ano = Number(url.searchParams.get('ano') || 0)
  if (!mes || mes < 1 || mes > 12 || !ano || ano < 2000) {
    return Response.json({ ok: false, erro: 'Informe mês e ano válidos.' }, { status: 400 })
  }

  const pastas: Partial<PastasExportContador> = {}
  for (const chave of Object.keys(PASTAS_EXPORT_PADRAO) as (keyof PastasExportContador)[]) {
    const v = url.searchParams.get(chave)
    if (v === '0' || v === 'false') pastas[chave] = false
    if (v === '1' || v === 'true') pastas[chave] = true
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
    const resultado = await gerarZipExportContador({
      contaIds: resolvido.contaIds,
      mes,
      ano,
      pastas,
    })
    const ab = new ArrayBuffer(resultado.bytes.byteLength)
    new Uint8Array(ab).set(resultado.bytes)
    return new Response(ab, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${resultado.nomeArquivo}"`,
        'Cache-Control': 'no-store',
        'X-AgroNota-Arquivo': resultado.nomeArquivo,
      },
    })
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Falha ao gerar o pacote do contador.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
