import { exigirSessao } from '@/lib/auth'
import { pastaTransporteValida, salvarArquivoTransporte } from '@/lib/arquivos-locais'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return Response.json({ ok: false, erro: 'FormData inválido.' }, { status: 400 })
  }
  const pasta = String(form.get('pasta') || 'outros')
  const file = form.get('arquivo')
  if (!pastaTransporteValida(pasta)) {
    return Response.json({ ok: false, erro: 'Pasta inválida.' }, { status: 400 })
  }
  if (!(file instanceof File)) {
    return Response.json({ ok: false, erro: 'Envie o arquivo.' }, { status: 400 })
  }
  try {
    const caminho = await salvarArquivoTransporte(file, pasta)
    return Response.json({ ok: true, caminho, nome: file.name })
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : 'Falha no upload.'
    return Response.json({ ok: false, erro: mensagem }, { status: 500 })
  }
}
