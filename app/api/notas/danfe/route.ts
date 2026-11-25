import { gerarDanfePdf } from '@/lib/danfe-pdf'
import { danfeDeXmlNfe } from '@/lib/nfe/xml-nfe-leitura'

/** Gera DANFE nativo (pdf-lib) a partir do XML da NF-e. */
export async function POST(request: Request) {
  let corpo: { xml?: string }
  try {
    corpo = (await request.json()) as { xml?: string }
  } catch {
    return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  }

  if (typeof corpo.xml !== 'string' || !corpo.xml.trim()) {
    return Response.json({ erro: 'Informe o XML da NF-e.' }, { status: 400 })
  }

  try {
    const dados = danfeDeXmlNfe(corpo.xml)
    if (!dados) {
      return Response.json({ erro: 'Não foi possível montar o DANFE a partir do XML.' }, { status: 422 })
    }
    const pdf = await gerarDanfePdf(dados)
    return new Response(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="DANFE.pdf"',
        'Cache-Control': 'no-store',
      },
    })
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Não foi possível gerar o PDF do DANFE.'
    return Response.json({ erro: mensagem }, { status: 500 })
  }
}
