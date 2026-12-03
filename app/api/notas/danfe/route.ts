import bwipjs from 'bwip-js/node'
import { exigirSessao } from '@/lib/auth'
import { gerarDanfePdf } from '@/lib/danfe-pdf'
import { danfeDeXmlNfe } from '@/lib/nfe/xml-nfe-leitura'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: { chave?: string; html?: string; xml?: string }
  try {
    corpo = (await request.json()) as { chave?: string; html?: string; xml?: string }
  } catch {
    return jsonErro(400, 'Pedido inválido.')
  }

  if (typeof corpo.xml === 'string' && corpo.xml.trim()) {
    try {
      const dados = danfeDeXmlNfe(corpo.xml)
      if (!dados) {
        return jsonErro(400, 'Não foi possível montar o DANFE a partir do XML.')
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
      return jsonErro(500, mensagem)
    }
  }

  if (typeof corpo.html === 'string' && corpo.html.trim()) {
    return jsonErro(400, 'Geração por HTML não está disponível. Envie o XML da NF-e no campo xml.')
  }

  const chave = String(corpo.chave || '').replace(/\D/g, '')
  if (chave.length !== 44) {
    return jsonErro(400, 'A chave de acesso precisa ter 44 dígitos.')
  }

  const svg = bwipjs.toSVG({
    bcid: 'code128',
    text: chave,
    scale: 2,
    height: 12,
    includetext: false,
    backgroundcolor: 'FFFFFF',
  })
  const barcode = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  return Response.json({ barcode })
}