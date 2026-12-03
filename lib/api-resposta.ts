/** Respostas HTTP padronizadas das rotas `/api/**`. */

import { Prisma } from '@prisma/client'

export type StatusErroHttp = 400 | 401 | 403 | 404 | 409 | 422 | 500

const MSG_500 = 'Erro interno do servidor. Tente novamente em instantes.'
const MSG_P2002 = 'Já existe um registro cadastrado com estes dados nesta conta.'
const MSG_P2025 = 'Registro não encontrado ou já removido.'
const MSG_P2003 = 'Operação bloqueada: existem registros vinculados a este cadastro.'

function codigoPrisma(erro: unknown): string | null {
  if (erro instanceof Prisma.PrismaClientKnownRequestError) return erro.code
  if (erro && typeof erro === 'object' && 'code' in erro) {
    const code = String((erro as { code?: unknown }).code || '')
    if (/^P\d{4}$/.test(code)) return code
  }
  return null
}

export function jsonErro(
  status: StatusErroHttp,
  erro: string,
  extra?: Record<string, unknown>,
) {
  const mensagem = String(erro || '').trim() || MSG_500
  return Response.json({ ok: false, erro: mensagem, error: mensagem, ...extra }, { status })
}

export function jsonOk<T extends Record<string, unknown>>(data: T, status = 200) {
  return Response.json({ ok: true, ...data }, { status })
}

/** Mensagem limpa para o cliente (Prisma → PT-BR; sem SQL/stack). */
export function mensagemDeErro(erro: unknown, fallback = MSG_500): string {
  const code = codigoPrisma(erro)
  if (code === 'P2002') return MSG_P2002
  if (code === 'P2025') return MSG_P2025
  if (code === 'P2003') return MSG_P2003

  if (erro instanceof Error) {
    const msg = erro.message.trim()
    if (!msg) return fallback
    // Evita vazar detalhes internos do engine/SQL
    if (
      /prisma|invocation|sqlite|sql\s|constraint failed|unique constraint|foreign key/i.test(msg) &&
      !/não encontrad|informe|obrigat|inválid|já existe|permiss|acesso|sessão/i.test(msg)
    ) {
      return fallback
    }
    return msg
  }
  if (typeof erro === 'string' && erro.trim()) return erro.trim()
  return fallback
}

/** Mapeia erro de domínio/Prisma para status semântico. */
export function statusDeErro(erro: unknown): StatusErroHttp {
  const code = codigoPrisma(erro)
  if (code === 'P2002') return 409
  if (code === 'P2025') return 404
  if (code === 'P2003') return 400

  const msg = erro instanceof Error ? erro.message : String(erro || '')
  if (/não autenticado|sessão expir|faça login|sem sessão/i.test(msg)) return 401
  if (/permiss|apenas admin|acesso negado|forbidden/i.test(msg)) return 403
  if (/não encontrad|já removido/i.test(msg)) return 404
  if (/já existe|duplicad|unique/i.test(msg)) return 409
  if (/obrigat|informe|inválid|inválido|selecione|bloquead|formato/i.test(msg)) return 400
  return 500
}

/**
 * Resposta de erro a partir de um `catch` desconhecido:
 * Prisma → 409/404/400; domínio → statusDeErro; 500 → loga no servidor.
 */
export function respostaDeErro(
  erro: unknown,
  fallback?: string,
  extra?: Record<string, unknown>,
) {
  const status = statusDeErro(erro)
  const mensagem = mensagemDeErro(
    erro,
    fallback || (status === 500 ? MSG_500 : 'Falha na operação.'),
  )
  if (status === 500) {
    console.error('[api]', erro)
  }
  return jsonErro(status, mensagem, extra)
}
