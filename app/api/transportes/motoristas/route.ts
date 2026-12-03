import { exigirSessao } from '@/lib/auth'
import { excluirMotorista, listarMotoristas, upsertMotorista } from '@/lib/persistencia-transportes'
import { jsonErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const motoristas = await listarMotoristas(gate.contaId)
  return Response.json({ motoristas })
}

export async function POST(request: Request) {
  let dado: Record<string, unknown>
  try {
    dado = (await request.json()) as Record<string, unknown>
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  if (!dado?.nome || !dado?.cpf) {
    return jsonErro(400, 'Informe nome e CPF.')
  }
  try {
    const item = await upsertMotorista(dado as Parameters<typeof upsertMotorista>[0])
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return jsonErro(500, mensagem)
  }
}

export async function DELETE(request: Request) {
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return jsonErro(400, 'Informe o id do motorista.')
  try {
    await excluirMotorista(id)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return jsonErro(500, mensagem)
  }
}
