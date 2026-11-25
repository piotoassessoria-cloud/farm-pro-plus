import {
  CONFIG_EMISSOR_PADRAO,
  type ConfiguracaoEmissorDto,
} from '@/lib/configuracoes-tipos'

export type { ConfiguracaoEmissorDto }
export { CONFIG_EMISSOR_PADRAO }

let cache: ConfiguracaoEmissorDto | null = null
let carregando: Promise<ConfiguracaoEmissorDto> | null = null

export function configuracaoEmCache(): ConfiguracaoEmissorDto {
  return cache ?? CONFIG_EMISSOR_PADRAO
}

export function definirCacheConfiguracao(config: ConfiguracaoEmissorDto) {
  cache = config
}

export async function carregarConfiguracoes(): Promise<ConfiguracaoEmissorDto> {
  if (carregando) return carregando
  carregando = (async () => {
    const res = await fetch('/api/configuracoes', { cache: 'no-store' })
    const json = (await res.json().catch(() => null)) as
      | { ok?: boolean; config?: ConfiguracaoEmissorDto; erro?: string }
      | null
    if (!res.ok || !json?.config) {
      throw new Error(json?.erro || 'Falha ao carregar configurações do emissor.')
    }
    cache = json.config
    return json.config
  })()
  try {
    return await carregando
  } finally {
    carregando = null
  }
}

export async function salvarConfiguracoes(
  patch: Partial<ConfiguracaoEmissorDto>,
): Promise<ConfiguracaoEmissorDto> {
  const res = await fetch('/api/configuracoes', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  const json = (await res.json().catch(() => null)) as
    | { ok?: boolean; config?: ConfiguracaoEmissorDto; erro?: string }
    | null
  if (!res.ok || !json?.config) {
    throw new Error(json?.erro || 'Falha ao salvar configurações do emissor.')
  }
  cache = json.config
  return json.config
}

export async function reservarNumeroNfeApi(seriePreferida?: number): Promise<{
  serie: number
  numero: number
}> {
  const res = await fetch('/api/configuracoes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reservarNfe: true,
      ...(seriePreferida != null ? { seriePreferida } : {}),
    }),
  })
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean
    serie?: number
    numero?: number
    config?: ConfiguracaoEmissorDto
    erro?: string
  } | null
  if (!res.ok || !json?.ok || json.serie == null || json.numero == null) {
    throw new Error(json?.erro || 'Falha ao reservar número da NF-e.')
  }
  if (json.config) cache = json.config
  return { serie: json.serie, numero: json.numero }
}

export async function reservarNumeroMdfeApi(seriePreferida?: number): Promise<{
  serie: number
  numero: number
}> {
  const res = await fetch('/api/configuracoes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reservarMdfe: true,
      ...(seriePreferida != null ? { seriePreferida } : {}),
    }),
  })
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean
    serie?: number
    numero?: number
    config?: ConfiguracaoEmissorDto
    erro?: string
  } | null
  if (!res.ok || !json?.ok || json.serie == null || json.numero == null) {
    throw new Error(json?.erro || 'Falha ao reservar número do MDF-e.')
  }
  if (json.config) cache = json.config
  return { serie: json.serie, numero: json.numero }
}

export async function avancarNumeracaoDuplicidadeApi(input: {
  tipo: 'nfe' | 'mdfe'
  serie: number
  numero: number
}): Promise<{ config: ConfiguracaoEmissorDto; proximo: number }> {
  const res = await fetch('/api/configuracoes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      avancarDuplicidade: true,
      tipo: input.tipo,
      serie: input.serie,
      numero: input.numero,
    }),
  })
  const json = (await res.json().catch(() => null)) as {
    ok?: boolean
    config?: ConfiguracaoEmissorDto
    proximo?: number
    erro?: string
  } | null
  if (!res.ok || !json?.ok || !json.config || json.proximo == null) {
    throw new Error(json?.erro || 'Falha ao avançar numeração após duplicidade.')
  }
  cache = json.config
  return { config: json.config, proximo: json.proximo }
}
