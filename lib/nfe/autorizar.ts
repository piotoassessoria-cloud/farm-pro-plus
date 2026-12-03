import { confirmarNumeroAutorizado } from '@/lib/configuracoes-emissor'
import { assinarNfe } from './assinar'
import { abrirCertificado, certificadoConfere, traduzirErroCertificado } from './certificado'
import { enviarLote } from './sefaz'
import type { PedidoAutorizacao, RetornoSefaz } from './tipos'
import { montarNfe } from './xml'

export async function autorizarNota(
  pedido: PedidoAutorizacao,
  contaId?: string | null,
): Promise<RetornoSefaz> {
  const nomeProdutor = pedido.emitente?.nome || pedido.emitente?.documento
  try {
    if (!pedido.certificadoPfx || !pedido.certificadoSenha) {
      return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor antes de emitir.' }
    }
    if (!pedido.produtos?.length) {
      return { autorizado: false, cStat: '', xMotivo: 'A nota precisa ter ao menos um produto.' }
    }
    const certificado = abrirCertificado(pedido.certificadoPfx, pedido.certificadoSenha)
    if (!certificadoConfere(certificado.certificadoPem, pedido.emitente.documento)) {
      return { autorizado: false, cStat: '', xMotivo: 'O certificado A1 não é do CPF/CNPJ do produtor emitente.' }
    }
    const xml = montarNfe(pedido)
    const assinado = assinarNfe(xml, certificado.chavePem, certificado.certificadoPem)
    const retorno = await enviarLote(assinado, certificado.chavePem, certificado.cadeiaPem)
    if (retorno.autorizado && (retorno.cStat === '100' || retorno.cStat === '150')) {
      const chave = (pedido.chave || '').replace(/\D/g, '')
      const serie = chave.length === 44 ? Number(chave.slice(22, 25)) || 0 : 0
      const numero = chave.length === 44 ? Number(chave.slice(25, 34)) || 0 : 0
      if (serie >= 1 && numero >= 1) {
        await confirmarNumeroAutorizado('nfe', serie, numero, contaId).catch(() => null)
      }
    }
    return retorno
  } catch (error) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: traduzirErroCertificado(error, { nomeProdutor }),
    }
  }
}
