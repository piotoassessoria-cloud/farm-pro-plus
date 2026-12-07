import {
  OBSERVACAO_TRANSFERENCIA_ATIVO,
  chaveObservacaoComplementar,
} from '@/lib/acervo-agricola'

export type DadosObsComplementar = {
  tipoNota?: string | null
  cfop?: string | null
  cst?: string | null
  ufOrigem?: string | null
  ufDestino?: string | null
  totalNota?: number | null
  frete?: string | null
  placa?: string | null
  ufPlaca?: string | null
  volumes?: string | null
  especie?: string | null
  pesoBruto?: string | null
  pesoLiquido?: string | null
  /** Se true, inclui Funrural no texto. Default false — o modal já tem botão próprio. */
  incluirFunrural?: boolean
  textoFunrural?: string | null
}

const CACHE_SERVIDOR = new Map<string, string>()

function ehTransferencia(tipoNota?: string | null, cfop?: string | null) {
  const digitos = String(cfop || '').replace(/\D/g, '')
  return (
    tipoNota === 'transferencia' ||
    ['1552', '5552', '5152', '6152', '5408', '6408'].includes(digitos)
  )
}

function ehInterestadual(ufOrigem?: string | null, ufDestino?: string | null) {
  const o = String(ufOrigem || '').trim().toUpperCase()
  const d = String(ufDestino || '').trim().toUpperCase()
  return Boolean(o && d && o !== d)
}

function temTransporte(dados: DadosObsComplementar) {
  const frete = String(dados.frete || '').trim()
  if (frete === '9' || !frete) return false
  return Boolean(String(dados.placa || '').trim() || String(dados.volumes || '').trim())
}

/** Chave normalizada para cache (mesmos dados → mesma frase). */
export function chaveCacheObsComplementar(dados: DadosObsComplementar): string {
  const base = chaveObservacaoComplementar({
    tipoNota: dados.tipoNota,
    cfop: dados.cfop,
    totalNota: Number(dados.totalNota) || 0,
  })
  return [
    base,
    String(dados.cst || '').replace(/\D/g, ''),
    String(dados.ufOrigem || '').trim().toUpperCase(),
    String(dados.ufDestino || '').trim().toUpperCase(),
    String(dados.frete || '').trim(),
    String(dados.placa || '').replace(/\s/g, '').toUpperCase(),
    String(dados.ufPlaca || '').trim().toUpperCase(),
    String(dados.volumes || '').trim(),
    String(dados.especie || '').trim().toUpperCase(),
    String(dados.pesoBruto || '').trim(),
    String(dados.pesoLiquido || '').trim(),
    dados.incluirFunrural ? '1' : '0',
    String(dados.textoFunrural || '').trim(),
  ].join('|')
}

/**
 * Monta a frase padrão rígida das Inf. Complementares.
 * Não parafraseia: só escolhe blocos fixos conforme os dados preenchidos.
 * Por padrão NÃO inclui Funrural (evita duplicar com o botão Funrural/Senar).
 */
export function montarObsComplementarPadrao(dados: DadosObsComplementar): string {
  const partes: string[] = []

  if (ehTransferencia(dados.tipoNota, dados.cfop)) {
    partes.push(OBSERVACAO_TRANSFERENCIA_ATIVO)
  } else {
    partes.push('Produto de produção própria do estabelecimento rural.')
    partes.push(
      'Mercadoria destinada à comercialização, saída de produção do estabelecimento do produtor rural.',
    )
  }

  const cst = String(dados.cst || '').replace(/\D/g, '')
  if (['40', '41', '50', '51'].includes(cst) || !ehTransferencia(dados.tipoNota, dados.cfop)) {
    if (!ehTransferencia(dados.tipoNota, dados.cfop)) {
      partes.push('ICMS diferido conforme a legislação do estado de origem da mercadoria.')
    }
  }

  if (ehInterestadual(dados.ufOrigem, dados.ufDestino)) {
    partes.push(
      `Operação interestadual de ${String(dados.ufOrigem).toUpperCase()} para ${String(dados.ufDestino).toUpperCase()}.`,
    )
  } else if (String(dados.ufOrigem || '').trim()) {
    partes.push(`Operação interna no estado de ${String(dados.ufOrigem).toUpperCase()}.`)
  }

  if (temTransporte(dados)) {
    const bits: string[] = []
    const placa = String(dados.placa || '').replace(/\s/g, '').toUpperCase()
    const ufPlaca = String(dados.ufPlaca || '').trim().toUpperCase()
    if (placa) bits.push(ufPlaca ? `veículo placa ${placa}/${ufPlaca}` : `veículo placa ${placa}`)
    const volumes = String(dados.volumes || '').trim()
    const especie = String(dados.especie || '').trim()
    if (volumes) bits.push(especie ? `${volumes} volume(s) (${especie})` : `${volumes} volume(s)`)
    const pb = String(dados.pesoBruto || '').trim()
    const pl = String(dados.pesoLiquido || '').trim()
    if (pb) bits.push(`peso bruto ${pb} kg`)
    if (pl) bits.push(`peso líquido ${pl} kg`)
    if (bits.length) partes.push(`Transporte: ${bits.join('; ')}.`)
  }

  if (dados.incluirFunrural) {
    const funrural = String(dados.textoFunrural || '').trim()
    if (funrural) partes.push(funrural)
  }

  return partes.join('\n\n').trim()
}

export function obterObsComplementarCacheada(dados: DadosObsComplementar): string {
  const chave = chaveCacheObsComplementar(dados)
  const cached = CACHE_SERVIDOR.get(chave)
  if (cached) return cached
  const frase = montarObsComplementarPadrao(dados)
  CACHE_SERVIDOR.set(chave, frase)
  return frase
}

/** Prompt rígido caso o fluxo ainda chame o modelo (não deve parafrasear). */
export function promptObsComplementarRigido(dados: DadosObsComplementar, frasePadrao: string): string {
  return [
    'TAREFA: devolver EXATAMENTE o texto padrão abaixo em JSON, sem alterar uma vírgula.',
    'PROIBIDO: parafrasear, mudar sinônimos, reordenar frases ou inventar texto.',
    'Responda só: {"observacoes":"<texto>","explicacao":"frase padrão determinística"}',
    '',
    'TEXTO PADRÃO OBRIGATÓRIO:',
    frasePadrao,
    '',
    'DADOS DA NOTA (somente referência):',
    JSON.stringify(dados),
  ].join('\n')
}
