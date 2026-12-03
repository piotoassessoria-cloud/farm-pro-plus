import { createHash } from 'crypto'
import bcrypt from 'bcryptjs'
import { cookies, headers } from 'next/headers'
import { CONTA_PADRAO, criarContaIsolada, garantirContaPadrao } from '@/lib/conta'
import { prisma } from '@/lib/db'
import {
  SESSION_COOKIE,
  SESSION_COOKIE_LEGACY,
  assinarSessao,
  opcoesCookieSessao,
  verificarSessao,
  type SessionPayload,
} from '@/lib/auth-session'

import type { UsuarioPublico } from '@/lib/auth-client'

export type { UsuarioPublico }

export function normalizarEmail(email: string) {
  return email.trim().toLowerCase().replace(/\s+/g, '')
}

/** Aceita hashes bcrypt e o formato legado local (SHA-256 sal:senha). */
export async function verificarSenha(senha: string, senhaHash: string, salLegado?: string | null) {
  if (senhaHash.startsWith('$2a$') || senhaHash.startsWith('$2b$') || senhaHash.startsWith('$2y$')) {
    return bcrypt.compare(senha, senhaHash)
  }
  if (salLegado) {
    const digest = createHash('sha256').update(`${salLegado}:${senha}`).digest('hex')
    return digest === senhaHash
  }
  return false
}

export async function hashSenha(senha: string) {
  return bcrypt.hash(senha, 10)
}

export function paraPublico(u: {
  id: string
  nome: string
  email: string
  funcao: string
  contaId?: string | null
}): UsuarioPublico {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    funcao: u.funcao,
    contaId: u.contaId || CONTA_PADRAO,
  }
}

export async function garantirAdminInicial(input: {
  nome: string
  email: string
  senha: string
}): Promise<UsuarioPublico | null> {
  const total = await prisma.usuario.count()
  if (total > 0) return null
  await garantirContaPadrao(input.nome.trim() || 'Conta principal')
  const email = normalizarEmail(input.email)
  const criado = await prisma.usuario.create({
    data: {
      nome: input.nome.trim() || 'Administrador',
      email,
      senhaHash: await hashSenha(input.senha),
      funcao: 'ADMIN',
      contaId: CONTA_PADRAO,
      ultimoAcesso: new Date(),
    },
  })
  return paraPublico(criado)
}

export async function autenticar(emailBruto: string, senha: string, nomeBootstrap?: string) {
  const email = normalizarEmail(emailBruto)
  if (!email.includes('@') || !email.includes('.')) {
    return { ok: false as const, erro: 'Informe um e-mail válido.' }
  }
  if (senha.length < 6) {
    return { ok: false as const, erro: 'A senha precisa ter ao menos 6 caracteres.' }
  }

  await garantirContaPadrao()

  const total = await prisma.usuario.count()
  if (total === 0) {
    const admin = await garantirAdminInicial({
      nome: nomeBootstrap?.trim() || 'Administrador',
      email,
      senha,
    })
    if (!admin) return { ok: false as const, erro: 'Não foi possível criar o administrador inicial.' }
    return { ok: true as const, usuario: admin, bootstrap: true }
  }

  const usuario = await prisma.usuario.findUnique({ where: { email } })
  if (!usuario || !usuario.ativo) {
    return { ok: false as const, erro: 'E-mail ou senha incorretos.' }
  }
  const ok = await verificarSenha(senha, usuario.senhaHash)
  if (!ok) return { ok: false as const, erro: 'E-mail ou senha incorretos.' }

  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { ultimoAcesso: new Date() },
  })

  return { ok: true as const, usuario: paraPublico(usuario), bootstrap: false }
}

async function headersDaRequisicao(req?: Request | Headers | null) {
  if (req instanceof Request) return req.headers
  if (req instanceof Headers) return req
  return headers()
}

/** Grava o cookie de sessão; `secure` segue HTTPS do proxy/tunnel (`x-forwarded-proto`). */
export async function definirCookieSessao(
  usuario: UsuarioPublico,
  req?: Request | Headers | null,
  opcoes?: { contaAtivaId?: string | null; contaHomeId?: string },
) {
  const contaHome = opcoes?.contaHomeId || usuario.contaHomeId || usuario.contaId || CONTA_PADRAO
  const contaAtiva =
    opcoes && 'contaAtivaId' in (opcoes || {})
      ? opcoes?.contaAtivaId || undefined
      : usuario.contaId && usuario.contaId !== contaHome
        ? usuario.contaId
        : undefined
  const token = await assinarSessao({
    sub: usuario.id,
    email: usuario.email,
    nome: usuario.nome,
    funcao: usuario.funcao,
    contaId: contaHome,
    ...(contaAtiva && contaAtiva !== contaHome ? { contaAtivaId: contaAtiva } : {}),
  })
  const h = await headersDaRequisicao(req)
  const jar = await cookies()
  const opts = opcoesCookieSessao(h)
  jar.set(SESSION_COOKIE, token, opts)
  // Remove cookie legado após gravar o novo
  jar.set(SESSION_COOKIE_LEGACY, '', { ...opts, maxAge: 0 })
}

export async function limparCookieSessao(req?: Request | Headers | null) {
  const h = await headersDaRequisicao(req)
  const jar = await cookies()
  const opts = { ...opcoesCookieSessao(h), maxAge: 0 }
  jar.set(SESSION_COOKIE, '', opts)
  jar.set(SESSION_COOKIE_LEGACY, '', opts)
}

export async function lerSessaoServidor(): Promise<SessionPayload | null> {
  try {
    const jar = await cookies()
    const token =
      jar.get(SESSION_COOKIE)?.value || jar.get(SESSION_COOKIE_LEGACY)?.value
    const sessao = await verificarSessao(token)
    // Migra cookie legado → farmpro_session quando ainda só existe o antigo
    if (sessao && !jar.get(SESSION_COOKIE)?.value && jar.get(SESSION_COOKIE_LEGACY)?.value) {
      const h = await headers()
      const opts = opcoesCookieSessao(h)
      jar.set(SESSION_COOKIE, token!, opts)
      jar.set(SESSION_COOKIE_LEGACY, '', { ...opts, maxAge: 0 })
    }
    return sessao
  } catch {
    // Prerender / cookies() fora de request → trata como sem sessão
    return null
  }
}

async function resolverContaAtiva(
  usuarioDb: { id: string; nome: string; email: string; funcao: string; contaId: string | null },
  sessao: SessionPayload,
): Promise<{ contaHomeId: string; contaId: string }> {
  const contaHomeId = usuarioDb.contaId || CONTA_PADRAO
  if (usuarioDb.funcao !== 'ADMIN') {
    return { contaHomeId, contaId: contaHomeId }
  }
  const candidata = String(sessao.contaAtivaId || '').trim()
  if (!candidata || candidata === contaHomeId) {
    return { contaHomeId, contaId: contaHomeId }
  }
  const existe = await prisma.conta.findUnique({ where: { id: candidata }, select: { id: true } })
  if (!existe) return { contaHomeId, contaId: contaHomeId }
  return { contaHomeId, contaId: candidata }
}

export async function usuarioDaSessao(): Promise<UsuarioPublico | null> {
  const sessao = await lerSessaoServidor()
  if (!sessao) return null
  const usuario = await prisma.usuario.findUnique({ where: { id: sessao.sub } })
  if (!usuario || !usuario.ativo) return null
  const { contaHomeId, contaId } = await resolverContaAtiva(usuario, sessao)
  return {
    ...paraPublico(usuario),
    contaId,
    contaHomeId,
  }
}

/** Sessão autenticada com contaId ativo (fazenda selecionada pelo ADMIN, se houver). */
export async function exigirSessao(): Promise<
  { ok: true; usuario: UsuarioPublico; contaId: string; contaHomeId: string } | { ok: false; response: Response }
> {
  const sessao = await lerSessaoServidor()
  if (!sessao) {
    return {
      ok: false,
      response: Response.json({ ok: false, erro: 'Não autenticado.' }, { status: 401 }),
    }
  }
  const usuarioDb = await prisma.usuario.findUnique({ where: { id: sessao.sub } })
  if (!usuarioDb || !usuarioDb.ativo) {
    return {
      ok: false,
      response: Response.json({ ok: false, erro: 'Não autenticado.' }, { status: 401 }),
    }
  }
  const { contaHomeId, contaId } = await resolverContaAtiva(usuarioDb, sessao)
  const usuario: UsuarioPublico = {
    ...paraPublico(usuarioDb),
    contaId,
    contaHomeId,
  }
  return { ok: true, usuario, contaId, contaHomeId }
}

/** Exige sessão ADMIN. Retorna o utilizador ou uma Response 401/403. */
export async function exigirAdmin(): Promise<
  { ok: true; usuario: UsuarioPublico; contaId: string; contaHomeId: string } | { ok: false; response: Response }
> {
  const gate = await exigirSessao()
  if (!gate.ok) return gate
  if (gate.usuario.funcao !== 'ADMIN') {
    return {
      ok: false,
      response: Response.json({ ok: false, erro: 'Apenas administradores.' }, { status: 403 }),
    }
  }
  return gate
}

/** Lista contas disponíveis para o seletor do ADMIN. */
export async function listarContasParaAdmin() {
  return prisma.conta.findMany({
    orderBy: [{ nome: 'asc' }],
    select: { id: true, nome: true },
  })
}

/**
 * Alterna a fazenda/conta ativa na sessão (só ADMIN).
 * Não altera `Usuario.contaId` no banco.
 */
export async function definirContaAtivaNaSessao(
  contaAtivaId: string | null,
  req?: Request | Headers | null,
) {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate

  let ativa: string | null = contaAtivaId ? String(contaAtivaId).trim() : null
  if (ativa === gate.contaHomeId || ativa === '') ativa = null
  if (ativa) {
    const existe = await prisma.conta.findUnique({ where: { id: ativa }, select: { id: true } })
    if (!existe) {
      return {
        ok: false as const,
        response: Response.json({ ok: false, erro: 'Conta/fazenda não encontrada.' }, { status: 404 }),
      }
    }
  }

  await definirCookieSessao(
    {
      ...gate.usuario,
      contaId: ativa || gate.contaHomeId,
      contaHomeId: gate.contaHomeId,
    },
    req,
    { contaHomeId: gate.contaHomeId, contaAtivaId: ativa },
  )

  const usuario: UsuarioPublico = {
    ...gate.usuario,
    contaId: ativa || gate.contaHomeId,
    contaHomeId: gate.contaHomeId,
  }
  return { ok: true as const, usuario, contaId: usuario.contaId, contaHomeId: gate.contaHomeId }
}

/** Cria utilizador; se ambienteIsolado, gera Conta vazia. */
export async function criarUsuarioNaConta(input: {
  nome: string
  email: string
  senha: string
  funcao: string
  ativo?: boolean
  ambienteIsolado?: boolean
  contaAtualId: string
}) {
  const nome = input.nome.trim()
  const email = normalizarEmail(input.email)
  let contaId = input.contaAtualId || CONTA_PADRAO
  if (input.ambienteIsolado) {
    contaId = await criarContaIsolada(nome)
  } else {
    await garantirContaPadrao()
  }
  const criado = await prisma.usuario.create({
    data: {
      nome,
      email,
      senhaHash: await hashSenha(input.senha),
      funcao: input.funcao,
      ativo: input.ativo !== false,
      contaId,
    },
  })
  return paraPublico(criado)
}

export { rotuloFuncao } from '@/lib/auth-client'
export { criarContaIsolada, garantirContaPadrao, CONTA_PADRAO } from '@/lib/conta'
