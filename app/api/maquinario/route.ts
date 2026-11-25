import { exigirSessao } from '@/lib/auth'
import { excluirMaquina, listarMaquinas, upsertMaquina } from '@/lib/maquinario'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const ativos = new URL(request.url).searchParams.get('ativos') === '1'
  const itens = await listarMaquinas(gate.contaId, ativos)
  return Response.json({ ok: true, itens })
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }
  const dado = (corpo.dado && typeof corpo.dado === 'object' ? corpo.dado : corpo) as Record<
    string,
    unknown
  >
  try {
    const item = await upsertMaquina({
      id: dado.id ? String(dado.id) : undefined,
      contaId: gate.contaId,
      nome: String(dado.nome || ''),
      tipo: String(dado.tipo || 'OUTRO'),
      marca: dado.marca ? String(dado.marca) : '',
      modelo: dado.modelo ? String(dado.modelo) : '',
      ano: dado.ano == null || dado.ano === '' ? null : Number(dado.ano),
      horimetroAtual: dado.horimetroAtual == null ? 0 : Number(dado.horimetroAtual),
      revisaoCadaHoras:
        dado.revisaoCadaHoras == null || dado.revisaoCadaHoras === ''
          ? null
          : Number(dado.revisaoCadaHoras),
      horimetroUltimaRevisao:
        dado.horimetroUltimaRevisao == null || dado.horimetroUltimaRevisao === ''
          ? null
          : Number(dado.horimetroUltimaRevisao),
      ativo: dado.ativo === undefined ? true : Boolean(dado.ativo),
    })
    return Response.json({ ok: true, item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao gravar.'
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}

export async function PUT(request: Request) {
  return POST(request)
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return Response.json({ ok: false, erro: 'Informe o id.' }, { status: 400 })
  try {
    await excluirMaquina(id, gate.contaId)
    const itens = await listarMaquinas(gate.contaId)
    return Response.json({ ok: true, itens })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir.'
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}
