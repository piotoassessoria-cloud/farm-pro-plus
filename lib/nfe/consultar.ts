import { ambienteDe, type Ambiente } from '@/lib/ambiente'
import { abrirCertificado, certificadoConfere } from './certificado'
import { enviarConsultaProtocolo } from './sefaz'
import type { RetornoConsultaProtocolo } from './tipos'

export type PedidoConsultaProtocolo = {
  certificadoPfx: string
  certificadoSenha: string
  documento: string
  chave: string
  ambiente?: Ambiente
}

export async function consultarProtocolo(pedido: PedidoConsultaProtocolo): Promise<RetornoConsultaProtocolo> {
  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor antes de consultar.' }
    }
    const chave = pedido.chave.replace(/\D/g, '')
    if (chave.length !== 44) return { autorizado: false, cStat: '', xMotivo: 'A chave de acesso da nota está incompleta.' }

    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, pedido.documento)) {
      return { autorizado: false, cStat: '', xMotivo: 'O certificado A1 não é do CPF/CNPJ do produtor.' }
    }

    const ambiente = ambienteDe(pedido.ambiente)
    const xml = `<consSitNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><tpAmb>${ambiente === 'producao' ? '1' : '2'}</tpAmb><xServ>CONSULTAR</xServ><chNFe>${chave}</chNFe></consSitNFe>`
    return await enviarConsultaProtocolo(xml, certificado.chavePem, certificado.cadeiaPem, ambiente)
  } catch (error) {
    return { autorizado: false, cStat: '', xMotivo: error instanceof Error ? error.message : 'Falha ao consultar a NF-e.' }
  }
}
