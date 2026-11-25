import { exigirSessao } from '@/lib/auth'
import {
  criarSubcategoriaDocumento,
  excluirSubcategoriaDocumento,
  listarSubcategoriasDocumento,
} from '@/lib/documentos'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  try {
    const { searchParams } = new URL(request.url)
    const itens = await listarSubcategoriasDocumento(searchParams.get('categoria'))
    return Response.json({ ok: true, subcategorias: itens })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao listar subcategorias.'
    return Response.json({ ok: false, erro: mensagem, subcategorias: [] }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return Response.json({ ok: false, erro: 'JSON inválido.' }, { status: 400 })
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
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}

export async function DELETE(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id?.trim()) {
    return Response.json({ ok: false, erro: 'ID obrigatório.' }, { status: 400 })
  }
  try {
    const removido = await excluirSubcategoriaDocumento(id)
    if (!removido) {
      return Response.json({ ok: false, erro: 'Subcategoria não encontrada.' }, { status: 404 })
    }
    return Response.json({ ok: true, id })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir subcategoria.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
