import { exigirSessao } from '@/lib/auth'
import { atualizarDocumento, excluirDocumento, salvarArquivoDocumento, vinculosDeFormData } from '@/lib/documentos'

type Params = { params: Promise<{ id: string }> }

function campoOpcional(form: FormData, chave: string) {
  const bruto = form.get(chave)
  if (bruto == null) return null
  const texto = String(bruto).trim()
  return texto || null
}

export async function PATCH(request: Request, { params }: Params) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { id } = await params
  if (!id?.trim()) {
    return Response.json({ ok: false, erro: 'ID obrigatório.' }, { status: 400 })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return Response.json({ ok: false, erro: 'FormData inválido.' }, { status: 400 })
  }

  const titulo = String(form.get('titulo') || '').trim()
  const categoria = String(form.get('categoria') || '')
  if (!titulo || !categoria) {
    return Response.json({ ok: false, erro: 'Informe título e categoria.' }, { status: 400 })
  }

  try {
    const file = form.get('arquivo')
    const arquivoNovo =
      file instanceof File && file.size > 0 ? await salvarArquivoDocumento(file) : null

    const documento = await atualizarDocumento(
      id,
      {
        titulo,
        categoria,
        subcategoria: String(form.get('subcategoria') || ''),
        dataValidade: campoOpcional(form, 'dataValidade'),
        areaDeclaradaHa: form.get('areaDeclaradaHa')
          ? Number(String(form.get('areaDeclaradaHa')).replace(',', '.'))
          : null,
        dataEmissao: campoOpcional(form, 'dataEmissao'),
        propriedadeId: campoOpcional(form, 'propriedadeId'),
        veiculoId: campoOpcional(form, 'veiculoId'),
        funcionarioId: campoOpcional(form, 'funcionarioId'),
        vinculos: categoria === 'CONTRATOS' || categoria === 'PROPRIEDADES' ? vinculosDeFormData(form) : undefined,
        arquivo: arquivoNovo
          ? {
              caminhoArquivo: arquivoNovo.caminhoArquivo,
              nomeArquivo: arquivoNovo.nomeArquivo,
              mimeType: arquivoNovo.mimeType,
              tamanhoBytes: arquivoNovo.tamanhoBytes,
            }
          : null,
      },
      { contaId: gate.contaId, admin: gate.usuario.funcao === 'ADMIN' },
    )
    return Response.json({ ok: true, documento })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao atualizar documento.'
    const status = mensagem.includes('não encontrado') ? 404 : 400
    return Response.json({ ok: false, erro: mensagem }, { status })
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  const { id } = await params
  if (!id?.trim()) {
    return Response.json({ ok: false, erro: 'ID obrigatório.' }, { status: 400 })
  }
  try {
    const removido = await excluirDocumento(id, {
      contaId: gate.contaId,
      admin: gate.usuario.funcao === 'ADMIN',
    })
    if (!removido) {
      return Response.json({ ok: false, erro: 'Documento não encontrado nesta conta.' }, { status: 404 })
    }
    return Response.json({ ok: true, id })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha ao excluir documento.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
