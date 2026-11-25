import { exigirSessao } from '@/lib/auth'
import { excluirManutencao, listarManutencoes, upsertManutencao } from '@/lib/persistencia-transportes'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const manutencoes = await listarManutencoes(gate.contaId)
    return Response.json({ manutencoes })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao listar manutenções.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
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
  if (!dado?.veiculoId || !dado?.tipo || !dado?.descricao || !dado?.data) {
    return Response.json({ ok: false, erro: 'Informe veículo, tipo, descrição e data.' }, { status: 400 })
  }
  try {
    const item = await upsertManutencao({
      ...(dado as Parameters<typeof upsertManutencao>[0]),
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id da manutenção.' }, { status: 400 })
  try {
    await excluirManutencao(id, gate.contaId)
    return Response.json({ ok: true })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
