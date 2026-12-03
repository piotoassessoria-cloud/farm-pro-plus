import { enviarDanfeAutorizadoPorEmail, type PedidoEmailSefaz } from '@/lib/nfe/email-automatico'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let corpo: PedidoEmailSefaz
  try {
    corpo = (await request.json()) as PedidoEmailSefaz
  } catch {
    return jsonErro(400, 'Pedido inválido.')
  }

  try {
    const resultado = await enviarDanfeAutorizadoPorEmail(corpo)
    return Response.json({ ok: true, ...resultado })
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'Não foi possível enviar o e-mail.'
    return jsonErro(400, mensagemSegura(mensagem))
  }
}

function mensagemSegura(texto: string): string {
  if (
    texto.startsWith('Cadastre') ||
    texto.startsWith('Informe') ||
    texto.startsWith('A porta') ||
    texto.startsWith('A mensagem') ||
    texto.startsWith('O anexo') ||
    texto.startsWith('O XML')
  ) return texto
  if (/535|534|Invalid login|authentication|EAUTH/i.test(texto)) return 'O servidor recusou o usuário ou a senha do e-mail.'
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNECTION|ESOCKET|certificate|greeting/i.test(texto)) {
    return 'Não foi possível conectar ao servidor de e-mail.'
  }
  if (/Consulta DANFE|PDF/i.test(texto)) return texto
  return 'O e-mail não foi enviado.'
}
