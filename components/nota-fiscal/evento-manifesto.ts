import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { ambienteDe, nomeAmbiente, type Ambiente } from '@/lib/ambiente'
import { gravarManifestoContra } from '@/lib/notas-contra'
import type { RetornoSefaz } from '@/lib/nfe/tipos'
import {
  CAD_PRODUTORES_KEY,
  loadCadastro,
  produtoresIniciais,
  type ManifestoEmitido,
  type NotaFiscalEmitida,
  type ProdutorCadastro,
} from './types'
import { lerNotasEmitidas, substituirNotasEmitidas } from './transmitir'

export function mensagemEventoManifesto(tipo: 'cancelar' | 'encerrar', retorno: RetornoSefaz, ambiente: Ambiente = 'homologacao'): string {
  const estado = estadoDoRetorno(tipo, retorno.cStat)
  const protocolo = protocoloReal(retorno)
  const complemento = protocolo ? ` Protocolo ${protocolo}.` : ''
  const lugar = nomeAmbiente(ambiente)
  if (retorno.cStat === '135' && tipo === 'cancelar') return `Manifesto cancelado em ${lugar}.${complemento}`
  if (retorno.cStat === '135' && tipo === 'encerrar') return `Manifesto encerrado em ${lugar}.${complemento}`
  if (estado === 'CANCELADO') return `O manifesto já estava cancelado na SEFAZ.${complemento}`
  if (estado === 'ENCERRADO') return `O manifesto já estava encerrado na SEFAZ.${complemento}`
  const codigo = retorno.cStat ? `${retorno.cStat} ` : ''
  return `SEFAZ não registrou o evento do manifesto: ${codigo}${retorno.xMotivo}`
}

export function eventoManifestoConcluido(tipo: 'cancelar' | 'encerrar', retorno: RetornoSefaz) {
  return estadoDoRetorno(tipo, retorno.cStat) !== null
}

export function aplicarEventoManifesto(manifesto: ManifestoEmitido, tipo: 'cancelar' | 'encerrar', retorno: RetornoSefaz): ManifestoEmitido {
  const estado = estadoDoRetorno(tipo, retorno.cStat)
  if (!estado) return { ...manifesto, motivo: retorno.xMotivo, cStat: retorno.cStat }
  const protocolo = protocoloReal(retorno)
  return {
    ...manifesto,
    status: estado,
    motivo: retorno.xMotivo,
    cStat: retorno.cStat,
    protocoloEvento: protocolo || manifesto.protocoloEvento,
    dhEvento: retorno.dhRecbto || manifesto.dhEvento,
    xmlEvento: retorno.xml || manifesto.xmlEvento,
  }
}

export function gravarManifestoNasNotas(origem: NotaFiscalEmitida, manifesto: ManifestoEmitido) {
  if (origem.id.startsWith('contra:')) {
    gravarManifestoContra(origem.id.slice('contra:'.length), manifesto)
    return
  }
  const notas = lerNotasEmitidas()
  const chave = origem.manifesto?.chave
  let achou = false
  const proximas = notas.map((item) => {
    const mesmaChave = Boolean(chave) && item.manifesto?.chave === chave
    if (!mesmaChave && item.id !== origem.id) return item
    achou = true
    return { ...item, manifesto }
  })
  if (!achou) proximas.unshift({ ...origem, manifesto })
  substituirNotasEmitidas(proximas)
}

export async function transmitirEventoManifesto(
  nota: NotaFiscalEmitida,
  tipo: 'cancelar' | 'encerrar',
  extra?: { municipio?: string; uf?: string; data?: string; justificativa?: string },
): Promise<RetornoSefaz> {
  const manifesto = nota.manifesto
  if (!manifesto || manifesto.status !== 'AUTORIZADO' || !manifesto.protocolo || manifesto.chave.replace(/\D/g, '').length !== 44) {
    return { autorizado: false, cStat: '', xMotivo: 'Só um manifesto autorizado pela SEFAZ pode receber esse evento.' }
  }
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
    return { autorizado: false, cStat: '', xMotivo: 'Cadastre o certificado A1 e a senha do produtor em Produtores antes de registrar o evento.' }
  }
  try {
    const resposta = await fetch('/api/mdfe/evento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tipo,
        certificadoPfx: produtor.certificadoPfx,
        certificadoSenha: produtor.certificadoSenha,
        documento: produtor.documento,
        chave: manifesto.chave,
        protocolo: manifesto.protocolo,
        justificativa: tipo === 'cancelar' ? extra?.justificativa : undefined,
        municipio: extra?.municipio,
        uf: extra?.uf,
        data: extra?.data,
        ambiente: ambienteDe(manifesto.ambiente || nota.ambiente),
      }),
    })
    let retorno: RetornoSefaz
    try {
      retorno = (await resposta.json()) as RetornoSefaz
    } catch {
      return {
        autorizado: false,
        cStat: '',
        xMotivo: await mensagemErroResposta(resposta, 'O evento do manifesto não devolveu uma resposta da SEFAZ.'),
      }
    }
    if (!resposta.ok) {
      const motivo =
        mensagemDePayload(retorno) ||
        (await mensagemErroResposta(resposta, 'Não foi possível registrar o evento do manifesto.'))
      return { autorizado: false, cStat: String(retorno?.cStat || ''), xMotivo: motivo }
    }
    if (!retorno || typeof retorno.xMotivo !== 'string') {
      const motivo = mensagemDePayload(retorno)
      return {
        autorizado: false,
        cStat: String((retorno as RetornoSefaz | undefined)?.cStat || ''),
        xMotivo: motivo || 'O evento do manifesto não devolveu uma resposta da SEFAZ.',
      }
    }
    return retorno
  } catch (erro) {
    return {
      autorizado: false,
      cStat: '',
      xMotivo: mensagemErroCatch(erro, 'Não foi possível falar com o serviço do manifesto.'),
    }
  }
}

function estadoDoRetorno(tipo: 'cancelar' | 'encerrar', cStat: string): 'CANCELADO' | 'ENCERRADO' | null {
  if (cStat === '135' || cStat === '631') return tipo === 'cancelar' ? 'CANCELADO' : 'ENCERRADO'
  if (cStat === '218') return 'CANCELADO'
  if (cStat === '609') return 'ENCERRADO'
  return null
}

function protocoloReal(retorno: RetornoSefaz) {
  const direto = retorno.protocolo?.replace(/\D/g, '') || ''
  if (direto.length === 15) return direto
  return retorno.xMotivo.match(/nProt:(\d{15})/)?.[1]
}
