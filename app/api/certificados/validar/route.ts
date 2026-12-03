import { inspecionarCertificado } from '@/lib/nfe/certificado'
import { jsonErro, respostaDeErro } from '@/lib/api-resposta'

type Body = {
  pfx?: string
  senha?: string
  documento?: string
}

export async function POST(request: Request) {
  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return jsonErro(400, 'Pedido inválido.')
  }

  const pfx = String(body.pfx || '').replace(/^data:.*?;base64,/, '').trim()
  const senha = String(body.senha || '')
  if (!pfx) return jsonErro(400, 'Envie o arquivo A1 (.pfx).')
  if (!senha) return jsonErro(400, 'Informe a senha do certificado.')

  try {
    const info = inspecionarCertificado(pfx, senha, body.documento)
    if (!info.confereDocumento) {
      return jsonErro(
        422,
        `O certificado não pertence ao documento ${body.documento}. Use o A1 do próprio produtor.`,
        { info },
      )
    }
    if (info.status === 'vencido') {
      return jsonErro(422, `Este certificado venceu em ${info.validadeFim}.`, { info })
    }
    return Response.json({ ok: true, info })
  } catch (error) {
    return respostaDeErro(error, 'Não foi possível validar o certificado A1.')
  }
}
