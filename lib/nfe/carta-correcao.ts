import { ambienteDe, tpAmbDe } from '@/lib/ambiente'
import { assinarEvento } from './assinar-evento'
import { abrirCertificado, certificadoConfere } from './certificado'
import { enviarEvento } from './sefaz'
import type { PedidoCartaCorrecao, RetornoSefaz } from './tipos'

const CONDICAO_USO = 'A Carta de Correcao e disciplinada pelo paragrafo 1o-A do art. 7o do Convenio S/N, de 15 de dezembro de 1970 e pode ser utilizada para regularizacao de erro ocorrido na emissao de documento fiscal, desde que o erro nao esteja relacionado com: I - as variaveis que determinam o valor do imposto tais como: base de calculo, aliquota, diferenca de preco, quantidade, valor da operacao ou da prestacao; II - a correcao de dados cadastrais que implique mudanca do remetente ou do destinatario; III - a data de emissao ou de saida.'

export async function registrarCartaCorrecao(pedido: PedidoCartaCorrecao): Promise<RetornoSefaz> {
  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor antes de corrigir a nota.' }
    }
    const chave = pedido.chave.replace(/\D/g, '')
    const correcao = limparCorrecao(pedido.correcao)
    const sequencia = Math.trunc(pedido.sequencia)
    if (chave.length !== 44) return { autorizado: false, cStat: '', xMotivo: 'A chave de acesso da nota está incompleta.' }
    if (correcao.length < 15) return { autorizado: false, cStat: '', xMotivo: 'A correção precisa ter pelo menos 15 caracteres.' }
    if (correcao.length > 1000) return { autorizado: false, cStat: '', xMotivo: 'A correção pode ter no máximo 1000 caracteres.' }
    if (sequencia < 1 || sequencia > 20) return { autorizado: false, cStat: '', xMotivo: 'A nota aceita no máximo 20 cartas de correção.' }

    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, pedido.documento)) {
      return { autorizado: false, cStat: '', xMotivo: 'O certificado A1 não é do CPF/CNPJ do produtor emitente.' }
    }

    const documento = pedido.documento.replace(/\D/g, '')
    const tagDocumento = documento.length === 14 ? `<CNPJ>${documento}</CNPJ>` : documento.length === 11 ? `<CPF>${documento}</CPF>` : ''
    if (!tagDocumento) return { autorizado: false, cStat: '', xMotivo: 'O CPF/CNPJ do produtor está incompleto.' }

    const seq = String(sequencia).padStart(2, '0')
    const id = `ID110110${chave}${seq}`
    const tpAmb = tpAmbDe(ambienteDe(pedido.ambiente))
    const evento = `<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><infEvento Id="${id}"><cOrgao>${chave.slice(0, 2)}</cOrgao><tpAmb>${tpAmb}</tpAmb>${tagDocumento}<chNFe>${chave}</chNFe><dhEvento>${dataHora()}</dhEvento><tpEvento>110110</tpEvento><nSeqEvento>${sequencia}</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Carta de Correcao</descEvento><xCorrecao>${escapar(correcao)}</xCorrecao><xCondUso>${CONDICAO_USO}</xCondUso></detEvento></infEvento></evento>`
    const assinado = assinarEvento(evento, id, certificado.chavePem, certificado.certificadoPem)
    const idLote = String(Date.now()).slice(-15)
    const envEvento = `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${idLote}</idLote>${assinado}</envEvento>`
    const retorno = await enviarEvento(envEvento, assinado, certificado.chavePem, certificado.cadeiaPem)
    return { ...retorno, autorizado: retorno.cStat === '135' }
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: error instanceof Error ? error.message : 'Falha ao montar a carta de correção.' }
  }
}

function limparCorrecao(valor: string) {
  return valor
    .normalize('NFC')
    .replace(/[^\u0020-\u00FF]/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1000)
    .trim()
}

function escapar(valor: string) {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function dataHora() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Belem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const ler = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((parte) => parte.type === tipo)?.value ?? '00'
  return `${ler('year')}-${ler('month')}-${ler('day')}T${ler('hour')}:${ler('minute')}:${ler('second')}-03:00`
}
