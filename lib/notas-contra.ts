/**
 * Cliente das NF-e recebidas (contra o produtor).
 * Persistência 100% Prisma via /api/notas/recebidas e /api/sefaz/consultar-contra.
 * Mantém assinaturas usadas pela UI; sem gravação em localStorage.
 */
import type { Invoice } from '@/lib/invoices'
import type { NotaFiscalEmitida, ManifestoEmitido } from '@/components/nota-fiscal/types'
import type { TipoManifestacaoDestinatario } from '@/lib/nfe/tipos'
import { nfeRecebidaParaInvoice, type NfeRecebidaApi } from '@/lib/nfe-recebida-ui'

export type ManifestacaoDestinatario = {
  tipo: TipoManifestacaoDestinatario
  protocolo?: string
  dhEvento?: string
  cStat?: string
  xml?: string
  justificativa?: string
}

let emCurso: Promise<{ mensagem: string; erro: boolean }> | null = null

export type ResultadoBuscaContra = {
  mensagem: string
  erro: boolean
  bloqueado?: boolean
  aindaHaBacklog?: boolean
  novas?: number
  xmlCompletos?: number
  ciencias?: number
  cStat?: string
  xMotivo?: string
  ultNSU?: string
  maxNSU?: string
  minutosRestantes?: number
  liberadoEm?: string | null
  lotes?: number
}

export function buscarNotasContra(): Promise<ResultadoBuscaContra> {
  if (emCurso) return emCurso
  emCurso = (async () => {
    try {
      const res = await fetch('/api/sefaz/consultar-contra', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ambiente: 'producao' }),
      })
      const json = (await res.json()) as {
        mensagem?: string
        erro?: boolean
        ok?: boolean
        bloqueado?: boolean
        aindaHaBacklog?: boolean
        novas?: number
        xmlCompletos?: number
        ciencias?: number
        cStat?: string
        xMotivo?: string
        ultNSU?: string
        maxNSU?: string
        minutosRestantes?: number
        liberadoEm?: string | null
        lotes?: number
      }
      return {
        mensagem: json.mensagem || (res.ok ? 'Consulta concluída.' : 'Falha na consulta SEFAZ.'),
        erro: Boolean(json.erro) || !res.ok,
        bloqueado: Boolean(json.bloqueado),
        aindaHaBacklog: Boolean(json.aindaHaBacklog) && !json.bloqueado,
        novas: Number(json.novas) || 0,
        xmlCompletos: Number(json.xmlCompletos) || 0,
        ciencias: Number(json.ciencias) || 0,
        cStat: json.cStat || '',
        xMotivo: json.xMotivo || '',
        ultNSU: json.ultNSU || '',
        maxNSU: json.maxNSU || '',
        minutosRestantes: json.minutosRestantes ? Number(json.minutosRestantes) : undefined,
        liberadoEm: json.liberadoEm || null,
        lotes: Number(json.lotes) || 0,
      }
    } catch {
      return { mensagem: 'Não foi possível consultar a SEFAZ.', erro: true }
    }
  })().finally(() => {
    emCurso = null
  })
  return emCurso
}

export async function carregarNotasContraApi(filtro?: {
  status?: string
  busca?: string
  todasContas?: boolean
}): Promise<Array<Invoice & { notaEmitida?: NotaFiscalEmitida }>> {
  const params = new URLSearchParams()
  if (filtro?.status) params.set('status', filtro.status)
  if (filtro?.busca) params.set('busca', filtro.busca)
  if (filtro?.todasContas) params.set('todasContas', '1')
  const qs = params.toString()
  const res = await fetch(`/api/notas/recebidas${qs ? `?${qs}` : ''}`, { cache: 'no-store' })
  if (!res.ok) throw new Error('Não foi possível carregar as NF-e recebidas.')
  const json = (await res.json()) as { ok?: boolean; notas?: NfeRecebidaApi[]; erro?: string }
  if (!json.ok) throw new Error(json.erro || 'Falha ao listar NF-e recebidas.')
  return (json.notas || []).map(nfeRecebidaParaInvoice)
}

/** @deprecated use carregarNotasContraApi — mantido vazio para não ler localStorage. */
export function lerNotasContra(): Array<Invoice & { notaEmitida?: NotaFiscalEmitida }> {
  return []
}

export async function lerNotaContraPorChaveApi(chave: string): Promise<NfeRecebidaApi | null> {
  const digitos = chave.replace(/\D/g, '')
  const res = await fetch(`/api/notas/recebidas?chave=${encodeURIComponent(digitos)}`, {
    cache: 'no-store',
  })
  if (!res.ok) return null
  const json = (await res.json()) as { ok?: boolean; notas?: NfeRecebidaApi[] }
  return json.notas?.[0] || null
}

/** @deprecated */
export function lerNotaContraPorChave(_chave: string): null {
  return null
}

export async function gravarStatusProcessamentoContraApi(
  chaveOuId: string,
  statusProcessamento: string,
) {
  const res = await fetch(`/api/notas/recebidas/${encodeURIComponent(chaveOuId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ statusProcessamento }),
  })
  const json = (await res.json()) as { ok?: boolean; erro?: string }
  if (!res.ok || !json.ok) throw new Error(json.erro || 'Falha ao atualizar status.')
}

/** Compat: encaminha para API (fire-and-forget seguro). */
export function gravarStatusProcessamentoContra(
  chave: string,
  statusProcessamento:
    | 'PENDENTE'
    | 'EM_REVISAO'
    | 'PROCESSADA_FAZENDA'
    | 'PROCESSADA_TRANSPORTE'
    | 'IGNORADA_PESSOAL',
) {
  void gravarStatusProcessamentoContraApi(chave, statusProcessamento).catch(() => null)
}

export async function gravarManifestoContraApi(chave: string, manifesto?: ManifestoEmitido) {
  const nota = await lerNotaContraPorChaveApi(chave)
  if (!nota) return
  await fetch(`/api/notas/recebidas/${encodeURIComponent(nota.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      statusProcessamento: nota.statusProcessamento,
      manifestoJson: manifesto ? JSON.stringify(manifesto) : null,
    }),
  }).catch(() => null)
}

export function gravarManifestoContra(chave: string, manifesto?: ManifestoEmitido) {
  void gravarManifestoContraApi(chave, manifesto)
}

export async function gravarConferenciaContraApi(
  chave: string,
  conferencia: 'pendente' | 'conferida',
) {
  const nota = await lerNotaContraPorChaveApi(chave)
  if (!nota) return
  await fetch(`/api/notas/recebidas/${encodeURIComponent(nota.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      statusProcessamento: nota.statusProcessamento,
      conferencia,
    }),
  }).catch(() => null)
}

export function gravarConferenciaContra(chave: string, conferencia: 'pendente' | 'conferida') {
  void gravarConferenciaContraApi(chave, conferencia)
}

export async function gravarManifestacaoContraApi(
  chave: string,
  manifestacao: ManifestacaoDestinatario,
) {
  const nota = await lerNotaContraPorChaveApi(chave)
  if (!nota) return
  await fetch(`/api/notas/recebidas/${encodeURIComponent(nota.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      statusProcessamento: nota.statusProcessamento,
      manifestacaoJson: JSON.stringify(manifestacao),
    }),
  }).catch(() => null)
}

export function gravarManifestacaoContra(chave: string, manifestacao: ManifestacaoDestinatario) {
  void gravarManifestacaoContraApi(chave, manifestacao)
}

export async function importarNotaContraDeXml(xml: string): Promise<{
  ok: boolean
  mensagem: string
  chave?: string
  nova?: boolean
}> {
  try {
    const res = await fetch('/api/notas/recebidas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ xml }),
    })
    const json = (await res.json()) as {
      ok?: boolean
      erro?: string
      item?: { chaveAcesso?: string }
    }
    if (!res.ok || !json.ok) {
      return { ok: false, mensagem: json.erro || 'Falha ao importar XML.' }
    }
    return {
      ok: true,
      chave: json.item?.chaveAcesso,
      nova: true,
      mensagem: 'Nota importada para o SQLite local.',
    }
  } catch {
    return { ok: false, mensagem: 'Não foi possível importar o XML.' }
  }
}

export type BloqueioCteChave = {
  chave: string
  cStat: string
  mensagem: string
}

export async function importarNotasPorChaves(
  chaves: string[],
): Promise<{
  mensagem: string
  erro: boolean
  importadas: number
  bloqueadasCte?: BloqueioCteChave[]
  mensagemBloqueio?: string
}> {
  const validas = [...new Set(chaves.map((c) => c.replace(/\D/g, '')).filter((c) => c.length === 44))]
  if (validas.length === 0) {
    return { mensagem: 'Informe chaves de acesso com 44 dígitos.', erro: true, importadas: 0 }
  }

  // dígitos 21–22 (1-based) = slice(20, 22): 57 = CT-e → /api/cte; demais → NF-e
  const ctes = validas.filter((c) => c.slice(20, 22) === '57')
  const nfes = validas.filter((c) => c.slice(20, 22) === '55')
  const outras = validas.filter((c) => c.slice(20, 22) !== '57' && c.slice(20, 22) !== '55')
  const partes: string[] = []
  let importadas = 0
  let houveErro = false
  let bloqueadasCte: BloqueioCteChave[] = []
  let mensagemBloqueio: string | undefined

  try {
    if (outras.length > 0) {
      partes.push(`${outras.length} chave(s) ignorada(s): modelo diferente de 55/57.`)
    }

    if (ctes.length > 0) {
      const res = await fetch('/api/cte/consultar-chave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chaves: ctes }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean
        erro?: boolean | string
        mensagem?: string
        importadas?: number
        bloqueadas?: BloqueioCteChave[]
        mensagemBloqueio?: string
      } | null
      if (!res.ok || !json) {
        houveErro = true
        partes.push(
          (typeof json?.erro === 'string' && json.erro) || 'Falha ao consultar CT-e na SEFAZ.',
        )
      } else {
        importadas += Number(json.importadas) || 0
        if (json.mensagem) partes.push(json.mensagem)
        bloqueadasCte = json.bloqueadas || []
        mensagemBloqueio = json.mensagemBloqueio
        if (json.erro && !bloqueadasCte.length) houveErro = true
      }
    }

    if (nfes.length > 0) {
      const res = await fetch('/api/sefaz/consultar-chave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chaves: nfes }),
      })
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean
        erro?: boolean | string
        mensagem?: string
        importadas?: number
      } | null
      if (!res.ok || !json) {
        houveErro = true
        partes.push(
          (typeof json?.erro === 'string' && json.erro) || 'Falha ao consultar a SEFAZ por chave.',
        )
      } else {
        importadas += Number(json.importadas) || 0
        if (json.mensagem) partes.push(json.mensagem)
        if (json.erro || !json.ok) houveErro = true
      }
    }

    return {
      mensagem: partes.join(' ') || (importadas ? 'Importação concluída.' : 'Nenhuma nota importada.'),
      erro: houveErro && importadas === 0 && bloqueadasCte.length === 0,
      importadas,
      bloqueadasCte,
      mensagemBloqueio,
    }
  } catch {
    return { mensagem: 'Não foi possível importar as notas por chave.', erro: true, importadas: 0 }
  }
}
