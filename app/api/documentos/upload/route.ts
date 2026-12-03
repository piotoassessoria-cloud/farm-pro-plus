import { exigirSessao } from '@/lib/auth'
import { criarDocumento, salvarArquivoDocumento } from '@/lib/documentos'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonErro(400, 'FormData inválido.')
  }

  const file = form.get('arquivo')
  if (!(file instanceof File)) {
    return jsonErro(400, 'Envie o arquivo (PDF, PNG, JPG ou WebP).')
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
      contaId: gate.contaId,
    })
    return Response.json({ ok: true, documento })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha no upload.'
    return jsonErro(400, mensagem)
  }
}
