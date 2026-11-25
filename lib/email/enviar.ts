import nodemailer from 'nodemailer'

export type AnexoEmail = {
  nome: string
  tipo: string
  conteudo: string
}

export type PedidoEmail = {
  destinatarios: string[]
  assunto: string
  texto: string
  anexos: AnexoEmail[]
  smtp: {
    host: string
    porta: number
    usuario: string
    senha: string
    remetente: string
  }
}

const emailValido = (valor: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)

export async function enviarEmail(pedido: PedidoEmail) {
  const destinatarios = pedido.destinatarios.map((item) => item.trim()).filter(Boolean)
  if (destinatarios.length === 0 || destinatarios.length > 5 || destinatarios.some((item) => !emailValido(item))) {
    throw new Error('Informe até cinco e-mails válidos.')
  }
  const assunto = limpar(pedido.assunto).slice(0, 180)
  const texto = pedido.texto.replace(/\r/g, '').slice(0, 4000)
  if (!assunto || !texto.trim()) throw new Error('A mensagem do e-mail está incompleta.')
  const smtp = pedido.smtp
  const host = limpar(smtp?.host || '')
  const porta = Number(smtp?.porta)
  const usuario = limpar(smtp?.usuario || '')
  const senha = smtp?.senha || ''
  const remetente = limpar(smtp?.remetente || usuario)
  if (!host || !usuario || !senha || !remetente || !emailValido(remetente)) {
    throw new Error('Cadastre o servidor de e-mail em Dados do contador.')
  }
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
    throw new Error('A porta do servidor de e-mail precisa ser um número de 1 a 65535.')
  }
  const anexos = (pedido.anexos || []).slice(0, 6).map(normalizarAnexo)
  const transporte = nodemailer.createTransport({
    host,
    port: porta,
    secure: porta === 465,
    auth: { user: usuario, pass: senha },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  })
  await transporte.sendMail({
    from: remetente,
    to: destinatarios,
    subject: assunto,
    text: texto,
    attachments: anexos.map((anexo) => ({
      filename: anexo.nome,
      content: Buffer.from(anexo.conteudo, 'base64'),
      contentType: anexo.tipo,
    })),
  })
}

function normalizarAnexo(anexo: AnexoEmail): AnexoEmail {
  const nome = (anexo.nome || 'anexo.bin').replace(/[^A-Za-z0-9._-]/g, '')
  if (!nome || nome.length > 80) throw new Error('O anexo do e-mail tem um nome inválido.')
  if (!anexo.conteudo || anexo.conteudo.length > 8_000_000 || !/^[A-Za-z0-9+/=\s]+$/.test(anexo.conteudo)) {
    throw new Error('O anexo do e-mail está grande demais ou incompleto.')
  }
  const tipo = anexo.tipo === 'application/pdf' ? anexo.tipo : 'application/xml'
  return { nome, tipo, conteudo: anexo.conteudo.replace(/\s/g, '') }
}

function limpar(valor: string): string {
  return valor.replace(/[\r\n]/g, ' ').trim()
}
