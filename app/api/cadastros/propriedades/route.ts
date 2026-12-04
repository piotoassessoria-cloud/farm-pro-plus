import { listarPropriedades, salvarPropriedades } from '@/lib/persistencia-sqlite'
import type { PropriedadeCadastro } from '@/components/nota-fiscal/types'
import { exigirSessao } from '@/lib/auth'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET() {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const itens = await listarPropriedades(gate.contaId)
    return Response.json(itens)
  } catch (error) {
    return respostaDeErro(error, 'Falha ao listar propriedades.')
  }
}

export async function PUT(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let itens: PropriedadeCadastro[]
  try {
    itens = (await request.json()) as PropriedadeCadastro[]
  } catch {
    return jsonErro(400, 'Lista inválida.')
  }
  if (!Array.isArray(itens)) return jsonErro(400, 'Esperava um array.')
  try {
    await salvarPropriedades(itens, gate.contaId)
    return Response.json({ ok: true, total: itens.length })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao salvar propriedades.')
  }
}
