import { inspecionarCertificado } from '@/lib/nfe/certificado'

type Body = {
  pfx?: string
  senha?: string
  documento?: string
  /** Se true, permite salvar mesmo com CPF/CNPJ divergente (procuração). */
  permitirDocumentoDivergente?: boolean
}

export async function POST(request: Request) {
  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  }

  const pfx = String(body.pfx || '').replace(/^data:.*?;base64,/, '').trim()
  const senha = String(body.senha || '')
  if (!pfx) return Response.json({ erro: 'Envie o arquivo A1 (.pfx).' }, { status: 400 })
  if (!senha) return Response.json({ erro: 'Informe a senha do certificado.' }, { status: 400 })

  try {
    const info = inspecionarCertificado(pfx, senha, body.documento)
    if (info.status === 'vencido') {
      return Response.json(
        {
          erro: `Este certificado venceu em ${info.validadeFim}.`,
          info,
        },
        { status: 422 },
      )
    }

    const avisoDocumento =
      !info.confereDocumento && body.documento
        ? `O CPF/CNPJ do certificado (${info.documento || 'não identificado'}) difere do produtor (${body.documento}). Use apenas se for procuração ou matriz/filial.`
        : null

    if (!info.confereDocumento && body.permitirDocumentoDivergente === false) {
      return Response.json(
        {
          erro: `O certificado não pertence ao documento ${body.documento}. Use o A1 do próprio produtor.`,
          avisoDocumento,
          info,
        },
        { status: 422 },
      )
    }

    return Response.json({
      ok: true,
      info,
      avisoDocumento,
      documentoDivergente: Boolean(avisoDocumento),
    })
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Não foi possível validar o certificado A1.'
    return Response.json(
      {
        erro: /Senha do certificado incorreta|\.pfx inválido/i.test(msg)
          ? 'Senha do certificado incorreta ou arquivo .pfx inválido.'
          : msg,
      },
      { status: 422 },
    )
  }
}
