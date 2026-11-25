import { NextResponse } from 'next/server'
import { autenticar, definirCookieSessao } from '@/lib/auth'
import { prisma } from '@/lib/db'

export async function POST(request: Request) {
  try {
    const corpo = (await request.json()) as {
      email?: string
      senha?: string
      nome?: string
    }
    const email = String(corpo.email || '')
    const senha = String(corpo.senha || '')
    const nome = String(corpo.nome || '')

    const vazio = (await prisma.usuario.count()) === 0
    if (vazio && !nome.trim()) {
      return NextResponse.json(
        { ok: false, erro: 'Informe o nome para criar o administrador inicial.', bootstrap: true },
        { status: 400 },
      )
    }

    const resultado = await autenticar(email, senha, nome || undefined)
    if (!resultado.ok) {
      return NextResponse.json({ ok: false, erro: resultado.erro }, { status: 401 })
    }

    await definirCookieSessao(resultado.usuario, request)
    return NextResponse.json({
      ok: true,
      usuario: resultado.usuario,
      bootstrap: resultado.bootstrap,
    })
  } catch (error) {
    console.error('[auth/login]', error)
    return NextResponse.json({ ok: false, erro: 'Falha ao autenticar.' }, { status: 500 })
  }
}

export async function GET() {
  const total = await prisma.usuario.count()
  return NextResponse.json({ ok: true, precisaBootstrap: total === 0 })
}
