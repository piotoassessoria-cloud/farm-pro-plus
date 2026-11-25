import { exigirSessao } from '@/lib/auth'
import { criarDocumento, salvarArquivoDocumento, vinculosDeFormData } from '@/lib/documentos'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return Response.json({ ok: false, erro: 'FormData inválido.' }, { status: 400 })
  }

  const file = form.get('arquivo')
  if (!(file instanceof File)) {
    return Response.json({ ok: false, erro: 'Envie o arquivo (PDF, PNG, JPG ou WebP).' }, { status: 400 })
  }

  try {
    const salvo = await salvarArquivoDocumento(file)
    const documento = await criarDocumento({
      titulo: String(form.get('titulo') || file.name || 'Documento'),
      categoria: String(form.get('categoria') || ''),
      subcategoria: String(form.get('subcategoria') || ''),
      caminhoArquivo: salvo.caminhoArquivo,
      nomeArquivo: salvo.nomeArquivo,
      mimeType: salvo.mimeType,
      tamanhoBytes: salvo.tamanhoBytes,
      dataValidade: form.get('dataValidade') ? String(form.get('dataValidade')) : null,
      areaDeclaradaHa: form.get('areaDeclaradaHa')
        ? Number(String(form.get('areaDeclaradaHa')).replace(',', '.'))
        : null,
      dataEmissao: form.get('dataEmissao') ? String(form.get('dataEmissao')) : null,
      propriedadeId: form.get('propriedadeId') ? String(form.get('propriedadeId')) : null,
      veiculoId: form.get('veiculoId') ? String(form.get('veiculoId')) : null,
      funcionarioId: form.get('funcionarioId') ? String(form.get('funcionarioId')) : null,
      vinculos: ['CONTRATOS', 'PROPRIEDADES'].includes(String(form.get('categoria') || ''))
        ? vinculosDeFormData(form)
        : undefined,
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, documento })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha no upload.'
    return Response.json({ ok: false, erro: mensagem }, { status: 400 })
  }
}
