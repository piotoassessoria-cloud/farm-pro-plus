/** Extrai mensagem de erro legível de respostas fetch/API (sem mascarar como “rede”). */
export function mensagemDePayload(data: unknown): string {
  if (!data || typeof data !== 'object') return ''
  const o = data as { erro?: unknown; error?: unknown; message?: unknown; xMotivo?: unknown }
  return String(o.erro || o.error || o.message || o.xMotivo || '').trim()
}

export async function mensagemErroResposta(
  res: Response,
  fallback = 'Falha na operação.',
): Promise<string> {
  try {
    const json = await res.clone().json()
    const msg = mensagemDePayload(json)
    if (msg) return msg
  } catch {
    /* corpo não-JSON */
  }
  if (res.status === 401) return 'Sessão expirada. Faça login novamente.'
  if (res.status === 403) return 'Sem permissão para esta operação.'
  if (res.status === 404) return 'Registro não encontrado.'
  if (res.status === 400) return 'Dados inválidos.'
  if (res.status >= 500) return 'Erro interno do servidor.'
  if (!res.ok) return `${fallback} (HTTP ${res.status}).`
  return fallback
}

/**
 * Mensagem amigável para `catch` de fetch — nunca use “Falha de rede” genérica
 * quando houver detalhe HTTP/JSON disponível.
 */
export function mensagemErroCatch(
  erro: unknown,
  fallback = 'Não foi possível concluir a operação.',
): string {
  if (erro instanceof TypeError && /fetch|network|failed/i.test(erro.message)) {
    return 'Sem conexão com o servidor. Verifique a rede e tente novamente.'
  }
  if (erro instanceof Error && erro.message.trim()) return erro.message.trim()
  return fallback
}

export async function lerJsonOuErro<T extends Record<string, unknown>>(
  res: Response,
  fallback = 'Falha na operação.',
): Promise<{ ok: true; data: T } | { ok: false; erro: string; status: number }> {
  let data: T | null = null
  try {
    data = (await res.json()) as T
  } catch {
    return {
      ok: false,
      erro: res.ok ? 'Resposta inválida do servidor.' : await mensagemErroResposta(res, fallback),
      status: res.status,
    }
  }
  if (!res.ok) {
    const msg = mensagemDePayload(data)
    return {
      ok: false,
      erro: msg || (await mensagemErroResposta(res, fallback)),
      status: res.status,
    }
  }
  // Alguns handlers devolvem 200 com { ok: false, erro }
  if (data && typeof data === 'object' && (data as { ok?: boolean }).ok === false) {
    const msg = mensagemDePayload(data)
    return {
      ok: false,
      erro: msg || fallback,
      status: res.status,
    }
  }
  return { ok: true, data: data as T }
}

/** Fetch JSON com tratamento único de erro HTTP/corpo. */
export async function fetchJson<T extends Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit,
  fallback = 'Falha na operação.',
): Promise<{ ok: true; data: T } | { ok: false; erro: string; status: number }> {
  try {
    const res = await fetch(input, init)
    return await lerJsonOuErro<T>(res, fallback)
  } catch (erro) {
    return { ok: false, erro: mensagemErroCatch(erro, fallback), status: 0 }
  }
}
