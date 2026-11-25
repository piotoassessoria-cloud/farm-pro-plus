import { exigirSessao } from '@/lib/auth'
import { excluirMotorista, listarMotoristas, upsertMotorista } from '@/lib/persistencia-transportes'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const motoristas = await listarMotoristas(gate.contaId)
  return Response.json({ motoristas })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  if (!dado?.nome || !dado?.cpf) {
    return Response.json({ ok: false, erro: 'Informe nome e CPF.' }, { status: 400 })
  }
  try {
    const item = await upsertMotorista({
      ...(dado as Parameters<typeof upsertMotorista>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = mensagemMotorista(error)
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id do motorista.' }, { status: 400 })
  try {
    await excluirMotorista(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = mensagemMotorista(error)
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

function mensagemMotorista(error: unknown) {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
    return 'Este CPF já está cadastrado. Selecione o motorista na lista.'
  }
  return error instanceof Error ? error.message : 'Falha ao gravar.'
}
