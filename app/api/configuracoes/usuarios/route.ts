import { NextResponse } from 'next/server'
import { criarUsuarioNaConta, exigirAdmin, normalizarEmail } from '@/lib/auth'
import { ehFuncaoValida } from '@/lib/auth-client'
import { prisma } from '@/lib/db'
import { listarUsuariosParaAdmin } from '@/lib/migrar-conta'
import { jsonErro } from '@/lib/api-resposta'

function paraDto(u: {
  id: string
  nome: string
  email: string
  funcao: string
  ativo: boolean
  contaId: string
  ultimoAcesso: Date | null | string
  createdAt: Date | string
  contaNome?: string
  ambienteIsolado?: boolean
}) {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    funcao: u.funcao,
    ativo: u.ativo,
    contaId: u.contaId,
    contaNome: u.contaNome,
    ambienteIsolado: u.ambienteIsolado ?? u.contaId !== 'default',
    ultimoAcesso:
      u.ultimoAcesso instanceof Date
        ? u.ultimoAcesso.toISOString()
        : u.ultimoAcesso || null,
    createdAt:
      u.createdAt instanceof Date ? u.createdAt.toISOString() : String(u.createdAt),
  }
}

export async function GET() {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  // Admin da assessoria vê TODOS os utilizadores (incluindo contas isoladas).
  const lista = await listarUsuariosParaAdmin()
  return NextResponse.json({ ok: true, usuarios: lista.map(paraDto) })
}

export async function POST(request: Request) {
  const gate = await exigirAdmin()
  if (!gate.ok) return gate.response

  try {
    const corpo = (await request.json()) as {
      nome?: string
      email?: string
      senha?: string
      funcao?: string
      ativo?: boolean
      ambienteIsolado?: boolean
    }
    const nome = String(corpo.nome || '').trim()
    const email = normalizarEmail(String(corpo.email || ''))
    const senha = String(corpo.senha || '')
    const funcao = String(corpo.funcao || 'OPERADOR')
    const ativo = corpo.ativo !== false
    const ambienteIsolado =
      corpo.ambienteIsolado === true || (corpo.ambienteIsolado !== false && funcao === 'PRODUTOR')

    if (nome.length < 2) {
      return jsonErro(400, 'Informe o nome completo.')
    }
    if (!email.includes('@') || !email.includes('.')) {
      return jsonErro(400, 'Informe um e-mail válido.')
    }
    if (senha.length < 6) {
      return jsonErro(400, 'A senha precisa ter ao menos 6 caracteres.')
    }
    if (!ehFuncaoValida(funcao)) {
      return jsonErro(400, 'Função inválida.')
    }

    const existente = await prisma.usuario.findUnique({ where: { email } })
    if (existente) {
      return jsonErro(409, 'Já existe um usuário com este e-mail.')
    }

    const criado = await criarUsuarioNaConta({
      nome,
      email,
      senha,
      funcao,
      ativo,
      ambienteIsolado,
      contaAtualId: gate.contaId,
    })

    const completo = await prisma.usuario.findUniqueOrThrow({ where: { id: criado.id } })
    return NextResponse.json({
      ok: true,
      usuario: paraDto(completo),
      ambienteIsolado,
      mensagem: ambienteIsolado
        ? 'Utilizador criado em ambiente isolado (dados começam do zero).'
        : 'Utilizador criado na mesma conta.',
    })
  } catch (error) {
    console.error('[usuarios POST]', error)
    return jsonErro(500, 'Falha ao cadastrar usuário.')
  }
}
