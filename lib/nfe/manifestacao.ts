import { ambienteDe, tpAmbDe } from '@/lib/ambiente'
import { assinarEvento } from './assinar-evento'
import { abrirCertificado, certificadoConfere, traduzirErroCertificado } from './certificado'
import { enviarEvento } from './sefaz'
import type { PedidoManifestacao, RetornoSefaz, TipoManifestacaoDestinatario } from './tipos'

const EVENTOS: Record<TipoManifestacaoDestinatario, { codigo: string; descricao: string }> = {
  ciencia: { codigo: '210210', descricao: 'Ciencia da Operacao' },
  confirmacao: { codigo: '210200', descricao: 'Confirmacao da Operacao' },
  desconhecimento: { codigo: '210220', descricao: 'Desconhecimento da Operacao' },
  nao_realizada: { codigo: '210240', descricao: 'Operacao nao Realizada' },
}

export { rotuloManifestacao } from './manifestacao-rotulos'

export async function registrarManifestacao(pedido: PedidoManifestacao): Promise<RetornoSefaz> {
  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor antes de manifestar.' }
    }
    const chave = pedido.chave.replace(/\D/g, '')
    if (chave.length !== 44) return { autorizado: false, cStat: '', xMotivo: 'A chave de acesso da nota está incompleta.' }
    const eventoTipo = EVENTOS[pedido.tipo]
    if (!eventoTipo) return { autorizado: false, cStat: '', xMotivo: 'Tipo de manifestação inválido.' }

    let justificativa = ''
    if (pedido.tipo === 'nao_realizada') {
      justificativa = limparTexto(pedido.justificativa || '')
      if (justificativa.length < 15) {
        return { autorizado: false, cStat: '', xMotivo: 'A justificativa da operação não realizada precisa ter pelo menos 15 caracteres.' }
      }
    }

    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, pedido.documento)) {
      return { autorizado: false, cStat: '', xMotivo: 'O certificado A1 não é do CPF/CNPJ do produtor destinatário.' }
    }

    const documento = pedido.documento.replace(/\D/g, '')
    const tagDocumento = documento.length === 14 ? `<CNPJ>${documento}</CNPJ>` : documento.length === 11 ? `<CPF>${documento}</CPF>` : ''
    if (!tagDocumento) return { autorizado: false, cStat: '', xMotivo: 'O CPF/CNPJ do produtor está incompleto.' }

    const id = `ID${eventoTipo.codigo}${chave}01`
    const tpAmb = tpAmbDe(ambienteDe(pedido.ambiente))
    const detalheJust = justificativa ? `<xJust>${escapar(justificativa)}</xJust>` : ''
    const evento = `<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><infEvento Id="${id}"><cOrgao>91</cOrgao><tpAmb>${tpAmb}</tpAmb>${tagDocumento}<chNFe>${chave}</chNFe><dhEvento>${dataHora()}</dhEvento><tpEvento>${eventoTipo.codigo}</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento><detEvento versao="1.00"><descEvento>${eventoTipo.descricao}</descEvento>${detalheJust}</detEvento></infEvento></evento>`
    const assinado = assinarEvento(evento, id, certificado.chavePem, certificado.certificadoPem)
    const idLote = String(Date.now()).slice(-15)
    const envEvento = `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${idLote}</idLote>${assinado}</envEvento>`
    const retorno = await enviarEvento(envEvento, assinado, certificado.chavePem, certificado.cadeiaPem, {
      ambienteNacional: true,
    })
    return { ...retorno, autorizado: retorno.cStat === '135' || retorno.cStat === '136' }
  } catch (error) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: traduzirErroCertificado(error, { nomeProdutor: pedido.documento }),
    }
  }
}

function limparTexto(valor: string): string {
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
