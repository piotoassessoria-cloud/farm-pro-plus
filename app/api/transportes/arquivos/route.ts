import { pastaTransporteValida, salvarArquivoTransporte } from '@/lib/arquivos-locais'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonErro(400, 'FormData inválido.')
  }
  const pasta = String(form.get('pasta') || 'outros')
  const file = form.get('arquivo')
  if (!pastaTransporteValida(pasta)) {
    return jsonErro(400, 'Pasta inválida.')
  }
  if (!(file instanceof File)) {
    return jsonErro(400, 'Envie o arquivo.')
  }
  try {
    const caminho = await salvarArquivoTransporte(file, pasta)
    return Response.json({ ok: true, caminho, nome: file.name })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha no upload.'
    return jsonErro(500, mensagem)
  }
}
