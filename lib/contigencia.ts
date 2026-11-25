import { gravarItem, lerItem } from '@/lib/sessao'

export type ModoEmissao = 'normal' | 'svc-an'

export type ContigenciaEmissao = {
  modo: ModoEmissao
  justificativa: string
}

const CHAVE = 'contigencia_emissao'

const VAZIO: ContigenciaEmissao = { modo: 'normal', justificativa: '' }

export function lerContigencia(): ContigenciaEmissao {
  try {
    const bruto = lerItem(CHAVE)
    if (!bruto) return VAZIO
    const dado = JSON.parse(bruto) as Partial<ContigenciaEmissao>
    return {
      modo: dado.modo === 'svc-an' ? 'svc-an' : 'normal',
      justificativa: typeof dado.justificativa === 'string' ? dado.justificativa : '',
    }
  } catch {
    return VAZIO
  }
}

export function gravarContigencia(dado: ContigenciaEmissao) {
  gravarItem(CHAVE, JSON.stringify({
    modo: dado.modo === 'svc-an' ? 'svc-an' : 'normal',
    justificativa: dado.justificativa.replace(/\s+/g, ' ').trim(),
  }))
}

export function tpEmisDoModo(modo: ModoEmissao): '1' | '6' {
  return modo === 'svc-an' ? '6' : '1'
}

export function contigenciaAtiva(dado = lerContigencia()): boolean {
  return dado.modo === 'svc-an'
}
