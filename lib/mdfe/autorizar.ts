import { abrirCertificado, certificadoConfere } from '@/lib/nfe/certificado'
import { confirmarNumeroAutorizado } from '@/lib/configuracoes-emissor'
import { ehDuplicidadeMdfe, mensagemDuplicidadeMdfe } from './duplicidade'
import { enviarMdfe } from './enviar'
import { assinarMdfe } from './assinar'
import { montarMdfe, type PedidoManifesto } from './xml'
import type { RetornoSefaz } from '@/lib/nfe/tipos'

export type PedidoManifestoCompleto = PedidoManifesto & {
  certificadoPfx: string
  certificadoSenha: string
}

export async function autorizarManifesto(
  pedido: PedidoManifestoCompleto,
  contaId?: string | null,
): Promise<RetornoSefaz & { chave?: string; numero?: number; serie?: number; duplicidade?: boolean }> {
  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return {
        autorizado: false,
        cStat: '',
        xMotivo: 'Cadastre o certificado A1 e a senha do produtor antes de emitir o manifesto.',
      }
    }
    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, pedido.emitente.documento)) {
      return {
        autorizado: false,
        cStat: '',
        xMotivo: 'O certificado A1 não é do CPF/CNPJ do produtor emitente.',
      }
    }
    const { xml, chave, serie } = montarMdfe(pedido)
    const assinado = assinarMdfe(xml, certificado.chavePem, certificado.certificadoPem)
    const retorno = await enviarMdfe(assinado, certificado.chavePem, certificado.cadeiaPem, chave)

    if (ehDuplicidadeMdfe(retorno.cStat)) {
      return {
        autorizado: false,
        duplicidade: true,
        cStat: retorno.cStat,
        xMotivo: mensagemDuplicidadeMdfe(serie, pedido.numero, retorno.xMotivo),
        chave,
        numero: pedido.numero,
        serie,
      }
    }

    // Nunca autorize sem cStat 100 + chave do infProt igual à enviada
    if (!retorno.autorizado || retorno.cStat !== '100') {
      return { ...retorno, autorizado: false, chave, numero: pedido.numero, serie }
    }

    await confirmarNumeroAutorizado('mdfe', serie, pedido.numero, contaId).catch(() => null)
    return { ...retorno, autorizado: true, chave, numero: pedido.numero, serie }
  } catch (error) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: error instanceof Error ? error.message : 'Falha ao montar o MDF-e.',
    }
  }
}
