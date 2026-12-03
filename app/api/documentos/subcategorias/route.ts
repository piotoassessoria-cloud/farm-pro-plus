import {
  criarSubcategoriaDocumento,
  excluirSubcategoriaDocumento,
  listarSubcategoriasDocumento,
} from '@/lib/documentos'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const itens = await listarSubcategoriasDocumento(searchParams.get('categoria'))
    return Response.json({ ok: true, subcategorias: itens })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao listar subcategorias.', { subcategorias: [] })
  }
}

export async function POST(request: Request) {
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }
  const obj = (corpo && typeof corpo === 'object' ? corpo : {}) as {
    categoria?: string
    nome?: string
  }
  try {
    const item = await criarSubcategoriaDocumento({
      categoria: String(obj.categoria || ''),
      nome: String(obj.nome || ''),
    })
    return Response.json({ ok: true, subcategoria: item })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao cadastrar subcategoria.'
    return jsonErro(400, mensagem)
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id?.trim()) {
    return jsonErro(400, 'ID obrigatório.')
  }
  try {
    const removido = await excluirSubcategoriaDocumento(id)
    if (!removido) {
      return jsonErro(404, 'Subcategoria não encontrada.')
    }
    return Response.json({ ok: true, id })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir subcategoria.'
    return jsonErro(500, mensagem)
  }
}
