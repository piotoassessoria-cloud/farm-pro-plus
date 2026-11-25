import { ambienteDe, tpAmbDe } from '@/lib/ambiente'
import { assinarEvento } from './assinar-evento'
import { abrirCertificado, certificadoConfere } from './certificado'
import { enviarEvento } from './sefaz'
import type { PedidoCancelamento, RetornoSefaz } from './tipos'

export async function cancelarNotaFiscal(pedido: PedidoCancelamento): Promise<RetornoSefaz> {
  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor antes de cancelar.' }
    }
    const chave = pedido.chave.replace(/\D/g, '')
    const protocolo = pedido.protocolo.replace(/\D/g, '')
    const justificativa = limparJustificativa(pedido.justificativa)
    if (chave.length !== 44) return { autorizado: false, cStat: '', xMotivo: 'A chave de acesso da nota está incompleta.' }
    if (protocolo.length !== 15) return { autorizado: false, cStat: '', xMotivo: 'A nota não tem o protocolo de autorização da SEFAZ.' }
    if (justificativa.length < 15) return { autorizado: false, cStat: '', xMotivo: 'A justificativa do cancelamento precisa ter pelo menos 15 caracteres.' }

    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, pedido.documento)) {
      return { autorizado: false, cStat: '', xMotivo: 'O certificado A1 não é do CPF/CNPJ do produtor emitente.' }
    }

    const documento = pedido.documento.replace(/\D/g, '')
    const tagDocumento = documento.length === 14 ? `<CNPJ>${documento}</CNPJ>` : documento.length === 11 ? `<CPF>${documento}</CPF>` : ''
    if (!tagDocumento) return { autorizado: false, cStat: '', xMotivo: 'O CPF/CNPJ do produtor está incompleto.' }

    const id = `ID110111${chave}01`
    const tpAmb = tpAmbDe(ambienteDe(pedido.ambiente))
    const evento = `<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><infEvento Id="${id}"><cOrgao>${chave.slice(0, 2)}</cOrgao><tpAmb>${tpAmb}</tpAmb>${tagDocumento}<chNFe>${chave}</chNFe><dhEvento>${dataHora()}</dhEvento><tpEvento>110111</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>Cancelamento</descEvento><nProt>${protocolo}</nProt><xJust>${escapar(justificativa)}</xJust></detEvento></infEvento></evento>`
    const assinado = assinarEvento(evento, id, certificado.chavePem, certificado.certificadoPem)
    const idLote = String(Date.now()).slice(-15)
    const envEvento = `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${idLote}</idLote>${assinado}</envEvento>`
    return await enviarEvento(envEvento, assinado, certificado.chavePem, certificado.cadeiaPem)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: error instanceof Error ? error.message : 'Falha ao montar o cancelamento.' }
  }
}

function limparJustificativa(valor: string): string {
  return valor
    .normalize('NFC')
    .replace(/[^\u0020-\u00FF]/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 255)
    .trim()
}

function escapar(valor: string): string {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function dataHora(): string {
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
