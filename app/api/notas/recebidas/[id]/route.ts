import { exigirSessao } from '@/lib/auth'
import {
  atualizarStatusNfeRecebida,
  obterNfeRecebidaPorIdOuChave,
} from '@/lib/nfe-recebida'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { id } = await context.params
  const nota = await obterNfeRecebidaPorIdOuChave(id, gate.contaId)
  if (!nota) return Response.json({ ok: false, erro: 'Nota não encontrada.' }, { status: 404 })
  return Response.json({ ok: true, nota })
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { id } = await context.params
  let corpo: Record<string, unknown>
  try {
    corpo = (await request.json()) as Record<string, unknown>
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
  }

  const existente = await obterNfeRecebidaPorIdOuChave(id, gate.contaId)
  if (!existente) {
    return Response.json({ ok: false, erro: 'Nota não encontrada.' }, { status: 404 })
  }

  const statusProcessamento = String(
    corpo.statusProcessamento || existente.statusProcessamento || 'PENDENTE',
  ).trim()

  try {
    const nota = await atualizarStatusNfeRecebida(id, statusProcessamento, gate.contaId, {
      conferencia: corpo.conferencia ? String(corpo.conferencia) : undefined,
      manifestoJson:
        'manifestoJson' in corpo
          ? corpo.manifestoJson == null
            ? null
            : String(corpo.manifestoJson)
          : undefined,
      manifestacaoJson:
        'manifestacaoJson' in corpo
          ? corpo.manifestacaoJson == null
            ? null
            : String(corpo.manifestacaoJson)
          : undefined,
    })
    return Response.json({ ok: true, nota })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao atualizar status.'
    const status = mensagem.includes('não encontrada') ? 404 : 400
    return Response.json({ ok: false, erro: mensagem }, { status })
  }
}
