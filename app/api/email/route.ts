import { enviarEmail, type PedidoEmail } from '@/lib/email/enviar'
import { jsonErro } from '@/lib/api-resposta'

export async function POST(request: Request) {
  let pedido: PedidoEmail
  try {
    pedido = (await request.json()) as PedidoEmail
  } catch {
    return jsonErro(400, 'Pedido inválido.')
  }
  try {
    await enviarEmail(pedido)
    return Response.json({ ok: true })
  } catch (erro) {
    return jsonErro(400, mensagemSegura(erro))
  }
}

function mensagemSegura(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : ''
  if (
    texto.startsWith('Cadastre') ||
    texto.startsWith('Informe') ||
    texto.startsWith('A porta') ||
    texto.startsWith('A mensagem') ||
    texto.startsWith('O anexo')
  ) return texto
  if (/535|534|Invalid login|authentication|EAUTH/i.test(texto)) return 'O servidor recusou o usuário ou a senha do e-mail.'
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNECTION|ESOCKET|certificate|greeting/i.test(texto)) return 'Não foi possível conectar ao servidor de e-mail.'
  return 'O e-mail não foi enviado.'
}
