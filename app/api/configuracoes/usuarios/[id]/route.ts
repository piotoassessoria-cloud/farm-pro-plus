import { NextResponse } from 'next/server'
import { exigirAdmin, hashSenha, normalizarEmail } from '@/lib/auth'
import { ehFuncaoValida } from '@/lib/auth-client'
import { prisma } from '@/lib/db'

function paraDto(u: {
  id: string
  nome: string
  email: string
  funcao: string
  ativo: boolean
  ultimoAcesso: Date | null
  createdAt: Date
}) {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    funcao: u.funcao,
    ativo: u.ativo,
    ultimoAcesso: u.ultimoAcesso ? u.ultimoAcesso.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
  }
}

type Ctx = { params: Promise<{ id: string }> }

async function atualizar(request: Request, ctx: Ctx) {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  const { id } = await ctx.params
  const alvo = await prisma.usuario.findUnique({ where: { id } })
  // Admin da assessoria gere utilizadores de qualquer conta.
  if (!alvo) {
    return NextResponse.json({ ok: false, erro: 'Usuário não encontrado.' }, { status: 404 })
  }

  try {
    const corpo = (await request.json()) as {
      nome?: string
      email?: string
      funcao?: string
      ativo?: boolean
      senha?: string
    }

    const data: {
      nome?: string
      email?: string
      funcao?: string
      ativo?: boolean
      senhaHash?: string
    } = {}

    if (corpo.nome !== undefined) {
      const nome = String(corpo.nome).trim()
      if (nome.length < 2) {
        return NextResponse.json({ ok: false, erro: 'Informe o nome completo.' }, { status: 400 })
      }
      data.nome = nome
    }

    if (corpo.email !== undefined) {
      const email = normalizarEmail(String(corpo.email))
      if (!email.includes('@') || !email.includes('.')) {
        return NextResponse.json({ ok: false, erro: 'Informe um e-mail válido.' }, { status: 400 })
      }
      const outro = await prisma.usuario.findUnique({ where: { email } })
      if (outro && outro.id !== id) {
        return NextResponse.json({ ok: false, erro: 'Já existe um usuário com este e-mail.' }, { status: 409 })
      }
      data.email = email
    }

    if (corpo.funcao !== undefined) {
      const funcao = String(corpo.funcao)
      if (!ehFuncaoValida(funcao)) {
        return NextResponse.json({ ok: false, erro: 'Função inválida.' }, { status: 400 })
      }
      if (alvo.id === gate.usuario.id && funcao !== 'ADMIN') {
        return NextResponse.json(
          { ok: false, erro: 'Você não pode remover o próprio perfil de administrador.' },
          { status: 400 },
        )
      }
      data.funcao = funcao
    }

    if (corpo.ativo !== undefined) {
      if (alvo.id === gate.usuario.id && corpo.ativo === false) {
        return NextResponse.json(
          { ok: false, erro: 'Você não pode desativar a própria conta.' },
          { status: 400 },
        )
      }
      data.ativo = Boolean(corpo.ativo)
    }

    if (corpo.senha !== undefined && String(corpo.senha).length > 0) {
      const senha = String(corpo.senha)
      if (senha.length < 6) {
        return NextResponse.json({ ok: false, erro: 'A senha precisa ter ao menos 6 caracteres.' }, { status: 400 })
      }
      data.senhaHash = await hashSenha(senha)
    }

    const atualizado = await prisma.usuario.update({ where: { id }, data })
    return NextResponse.json({ ok: true, usuario: paraDto(atualizado) })
  } catch (error) {
    console.error('[usuarios PATCH]', error)
    return NextResponse.json({ ok: false, erro: 'Falha ao atualizar usuário.' }, { status: 500 })
  }
}

export async function PATCH(request: Request, ctx: Ctx) {
  return atualizar(request, ctx)
}

export async function PUT(request: Request, ctx: Ctx) {
  return atualizar(request, ctx)
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  const { id } = await ctx.params
  if (id === gate.usuario.id) {
    return NextResponse.json(
      { ok: false, erro: 'Você não pode excluir a própria conta.' },
      { status: 400 },
    )
  }

  const alvo = await prisma.usuario.findUnique({ where: { id } })
  if (!alvo) {
    return NextResponse.json({ ok: false, erro: 'Usuário não encontrado.' }, { status: 404 })
  }

  await prisma.usuario.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
