import { Buffer } from 'node:buffer'
import { obterConfiguracaoEmissor } from '@/lib/configuracoes-emissor'
import { gerarDanfePdf } from '@/lib/danfe-pdf'
import { enviarEmail } from '@/lib/email/enviar'
import { danfeDeXmlNfe } from '@/lib/nfe/xml-nfe-leitura'

export type SmtpPedido = {
  host: string
  porta: number
  usuario: string
  senha: string
  remetente: string
}

export type PedidoEmailSefaz = {
  xml: string
  numeroNota: number
  serie: number
  chaveAcesso: string
  emitente?: string
  destinatarioNome?: string
  valorTotal?: number
  protocolo?: string
  destinatarios: string[]
  /** E-mails extras (ex.: transportador). */
  copias?: string[]
  smtp: SmtpPedido
  /** Conta ativa (contador e-mail isolado). */
  contaId?: string
}

function emailValido(valor: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim())
}

function unicos(emails: string[]) {
  const vistos = new Set<string>()
  const lista: string[] = []
  for (const bruto of emails) {
    const email = bruto.trim().toLowerCase()
    if (!emailValido(email) || vistos.has(email)) continue
    vistos.add(email)
    lista.push(email)
  }
  return lista
}

export async function enviarDanfeAutorizadoPorEmail(pedido: PedidoEmailSefaz) {
  const xml = pedido.xml.trim()
  if (!xml.includes('<')) throw new Error('Informe o XML autorizado da NF-e.')

  const config = await obterConfiguracaoEmissor(pedido.contaId)
  const destino = unicos([
    ...pedido.destinatarios,
    ...(pedido.copias || []),
    config.contadorEmail || '',
  ]).slice(0, 5)
  if (destino.length === 0) {
    throw new Error('Informe o e-mail do destinatário/comprador ou do transportador.')
  }

  const dados = danfeDeXmlNfe(xml)
  if (!dados) throw new Error('Não foi possível montar o DANFE a partir do XML autorizado.')
  const pdf = await gerarDanfePdf(dados)
  const numero = pedido.numeroNota
  const serie = pedido.serie
  const chave = pedido.chaveAcesso.replace(/\D/g, '')

  await enviarEmail({
    destinatarios: destino,
    assunto: `NF-e ${serie} / ${numero} autorizada`,
    texto: [
      `Segue a NF-e ${serie} / ${numero} autorizada pela SEFAZ.`,
      pedido.emitente ? `Emitente: ${pedido.emitente}.` : '',
      pedido.destinatarioNome ? `Destinatário: ${pedido.destinatarioNome}.` : '',
      typeof pedido.valorTotal === 'number' ? `Valor: R$ ${pedido.valorTotal.toFixed(2).replace('.', ',')}.` : '',
      chave ? `Chave: ${chave}.` : '',
      pedido.protocolo ? `Protocolo: ${pedido.protocolo}.` : '',
      'Ambiente de produção.',
      'Em anexo: XML de distribuição (-nfe.xml) e DANFE (-danfe.pdf).',
    ].filter(Boolean).join('\n'),
    anexos: [
      {
        nome: `${chave || `NFe-${numero}`}-nfe.xml`,
        tipo: 'application/xml',
        conteudo: Buffer.from(xml, 'utf8').toString('base64'),
      },
      {
        nome: `${chave || `NFe-${numero}`}-danfe.pdf`,
        tipo: 'application/pdf',
        conteudo: Buffer.from(pdf).toString('base64'),
      },
    ],
    smtp: pedido.smtp,
  })

  return { destinatarios: destino }
}
