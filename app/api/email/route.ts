import { enviarEmail, type PedidoEmail } from '@/lib/email/enviar'

export async function POST(request: Request) {
  let pedido: PedidoEmail
  try {
    pedido = (await request.json()) as PedidoEmail
  } catch {
    return Response.json({ ok: false, erro: 'Pedido inválido.' }, { status: 400 })
  }
  try {
    await enviarEmail(pedido)
    return Response.json({ ok: true })
  } catch (erro) {
    return Response.json({ ok: false, erro: mensagemSegura(erro) }, { status: 400 })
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
