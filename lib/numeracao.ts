import { CAD_PRODUTORES_KEY, loadCadastro, produtoresIniciais, type NotaFiscalEmitida, type ProdutorCadastro } from '@/components/nota-fiscal/types'
import {
  carregarConfiguracoes,
  configuracaoEmCache,
  reservarNumeroMdfeApi,
  reservarNumeroNfeApi,
  salvarConfiguracoes,
} from '@/lib/configuracoes-client'
import { dadosLocaisProntos, lerNotasCache } from '@/lib/dados-locais'
import { manifestoInconsistente } from '@/lib/mdfe/duplicidade'
import { gravarItem, lerItem } from '@/lib/sessao'

export type NumeracaoFiscal = {
  documento: string
  serie: number
  serieMdfe: number
  /** Último número NF-e configurado (último usado). */
  ultimoNfe: number
  /** Último número MDF-e configurado. */
  ultimoMdfe: number
  /** Próximo NF-e sugerido (= max(ultimo, maxBanco) + 1). */
  proximoNfe: number
  /** Próximo MDF-e sugerido. */
  proximoMdfe: number
}

const INUT = 'numeracao_inutilizada'
const LIMITE = 999_999_999

export type FaixaInutilizada = {
  documento: string
  serie: number
  inicio: number
  fim: number
  protocolo?: string
  em: number
}

export function faixaSerie(documento: string): { min: number; max: number } {
  return documento.replace(/\D/g, '').length === 14 ? { min: 1, max: 889 } : { min: 920, max: 969 }
}

export function serieAceita(documento: string, serie: number): boolean {
  const faixa = faixaSerie(documento)
  return Number.isInteger(serie) && serie >= faixa.min && serie <= faixa.max
}

/** Snapshot da numeração NF-e + MDF-e a partir de ConfiguracaoEmissor (Prisma). */
export function numeracaoDo(documento: string): NumeracaoFiscal {
  const digitos = documento.replace(/\D/g, '')
  const faixa = faixaSerie(digitos)
  const cfg = configuracaoEmCache()
  const serie = serieAceita(digitos, cfg.serieNfe || cfg.serieAtual)
    ? cfg.serieNfe || cfg.serieAtual
    : faixa.min
  const serieMdfe = serieAceita(digitos, cfg.serieMdfe) ? cfg.serieMdfe : faixa.min
  const ultimoNfe = Math.max(0, cfg.ultimoNumeroNfe || 0)
  const ultimoMdfe = Math.max(0, cfg.ultimoNumeroMdfe || 0)
  const maxNfe = maiorNumeroUsado(digitos, serie, 'nfe')
  const maxMdfe = maiorNumeroUsado(digitos, serieMdfe, 'mdfe')
  return {
    documento: digitos,
    serie,
    serieMdfe,
    ultimoNfe,
    ultimoMdfe,
    proximoNfe: limitar(Math.max(ultimoNfe, maxNfe) + 1),
    proximoMdfe: limitar(Math.max(ultimoMdfe, maxMdfe) + 1),
  }
}

export async function carregarNumeracaoDo(documento: string): Promise<NumeracaoFiscal> {
  await carregarConfiguracoes()
  return numeracaoDo(documento)
}

export async function gravarNumeracao(item: NumeracaoFiscal) {
  const documento = item.documento.replace(/\D/g, '')
  const faixa = faixaSerie(documento)
  const serie = serieAceita(documento, item.serie) ? item.serie : faixa.min
  const serieMdfe = serieAceita(documento, item.serieMdfe) ? item.serieMdfe : faixa.min
  await salvarConfiguracoes({
    serieAtual: serie,
    serieNfe: serie,
    ultimoNumeroNfe: Math.max(0, Math.floor(item.ultimoNfe)),
    serieMdfe,
    ultimoNumeroMdfe: Math.max(0, Math.floor(item.ultimoMdfe)),
  })
}

export function proximoLivre(documento: string, serie: number, tipo: 'nfe' | 'mdfe', inicio: number): number {
  let numero = limitar(inicio)
  const usados = numerosUsados(documento, serie, tipo)
  while (usados.has(numero) && numero < LIMITE) numero += 1
  return numero
}

export function maiorNumeroUsado(documento: string, serie: number, tipo: 'nfe' | 'mdfe'): number {
  let maior = 0
  for (const numero of numerosUsados(documento, serie, tipo)) if (numero > maior) maior = numero
  return maior
}

/** Reserva NF-e via `/api/configuracoes` (max(ultimo, banco) + 1). */
export async function reservarNumeroNfe(
  _documento: string,
  seriePreferida?: number,
): Promise<{ serie: number; numero: number }> {
  return reservarNumeroNfeApi(seriePreferida)
}

/** Reserva MDF-e via `/api/configuracoes` (max(ultimo, banco) + 1). */
export async function reservarNumeroMdfe(
  _documento: string,
  seriePreferida?: number,
): Promise<{ serie: number; numero: number }> {
  return reservarNumeroMdfeApi(seriePreferida)
}

export async function gravarInutilizacao(faixa: FaixaInutilizada) {
  const lista = lerInutilizacoes().filter(
    (item) =>
      !(
        item.documento === faixa.documento &&
        item.serie === faixa.serie &&
        item.inicio === faixa.inicio &&
        item.fim === faixa.fim
      ),
  )
  lista.push(faixa)
  gravarItem(INUT, JSON.stringify(lista))
  const cfg = await carregarConfiguracoes()
  if (cfg.serieNfe === faixa.serie && cfg.ultimoNumeroNfe < faixa.fim) {
    await salvarConfiguracoes({ ultimoNumeroNfe: Math.min(LIMITE, faixa.fim) })
  }
}

export function lerInutilizacoes(): FaixaInutilizada[] {
  try {
    const lista = JSON.parse(lerItem(INUT) || '[]') as FaixaInutilizada[]
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

function numerosUsados(documento: string, serie: number, tipo: 'nfe' | 'mdfe'): Set<number> {
  const digitos = documento.replace(/\D/g, '')
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const ids = new Set(produtores.filter((item) => item.documento.replace(/\D/g, '') === digitos).map((item) => item.id))
  const notas = lerNotas().filter((nota) => ids.has(nota.produtorId))
  if (tipo === 'mdfe') {
    return new Set(
      notas.flatMap((nota) => {
        const m = nota.manifesto
        if (!m || m.serie !== serie || !(m.numero >= 1)) return []
        if (m.status !== 'AUTORIZADO' && m.status !== 'ENCERRADO' && m.status !== 'CANCELADO') return []
        if (manifestoInconsistente(m)) return []
        return [m.numero]
      }),
    )
  }
  const usados = new Set(notas.filter((nota) => nota.serie === serie).map((nota) => nota.numeroNota))
  for (const faixa of lerInutilizacoes()) {
    if (faixa.documento !== digitos || faixa.serie !== serie) continue
    for (let n = faixa.inicio; n <= faixa.fim; n += 1) usados.add(n)
  }
  return usados
}

function lerNotas(): NotaFiscalEmitida[] {
  if (dadosLocaisProntos()) return lerNotasCache()
  try {
    const bruto = lerItem('notas_fiscais')
    const lista = bruto ? (JSON.parse(bruto) as NotaFiscalEmitida[]) : []
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

function limitar(valor: number): number {
  if (!Number.isFinite(valor) || valor < 1) return 1
  return Math.min(LIMITE, Math.floor(valor))
}
