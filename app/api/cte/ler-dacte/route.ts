import { exigirSessao } from '@/lib/auth'
import { lerDactePdf } from '@/lib/cte/dacte-pdf'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'
export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return jsonErro(400, 'Envie o PDF do DACTE (multipart).')
  }

  const arquivo = form.get('arquivo') || form.get('pdf') || form.get('file')
  const chaveHint = String(form.get('chave') || form.get('chaveAcesso') || '').replace(/\D/g, '')

  if (!(arquivo instanceof File)) {
    return jsonErro(400, 'Arquivo PDF do DACTE não enviado.')
  }
  if (!/pdf/i.test(arquivo.type) && !arquivo.name.toLowerCase().endsWith('.pdf')) {
    return jsonErro(400, 'Envie um arquivo PDF do DACTE.')
  }

  try {
    const buffer = Buffer.from(await arquivo.arrayBuffer())
    const dados = await lerDactePdf(buffer, chaveHint || undefined)
    if (!dados.valorPrestacao && !dados.emitenteNome && !dados.dataEmissao) {
      return Response.json({
        ok: false,
        erro: 'Não foi possível ler os dados do DACTE. Preencha o registro rápido manualmente.',
        dados,
      })
    }
    return Response.json({
      ok: true,
      dados: {
        ...dados,
        chaveAcesso: dados.chaveAcesso || (chaveHint.length === 44 ? chaveHint : undefined),
      },
    })
  } catch (error) {
    return respostaDeErro(error, 'Falha ao ler o PDF do DACTE.')
  }
}
