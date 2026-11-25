import {
  carregarConfiguracoes,
  configuracaoEmCache,
  salvarConfiguracoes,
} from '@/lib/configuracoes-client'

export type FormaFunrural = 'folha' | 'comercializacao'
export type PerfilFunrural = 'empregador' | 'segurado'

export type FunruralConfig = {
  forma: FormaFunrural
  perfil: PerfilFunrural
}

const PADRAO: FunruralConfig = { forma: 'comercializacao', perfil: 'segurado' }

/** Converte alíquota persistida em forma/perfil da UI. */
export function configDeAliquota(aliquota: number): FunruralConfig {
  if (!Number.isFinite(aliquota) || aliquota <= 0) return { forma: 'folha', perfil: 'empregador' }
  // Empregador: 1,32 + 0,11 (+ Senar 0,20 → 1,63) ou só previdência+RAT 1,43
  if (Math.abs(aliquota - 1.43) < 0.05 || Math.abs(aliquota - 1.63) < 0.05 || Math.abs(aliquota - 1.32) < 0.05) {
    return { forma: 'comercializacao', perfil: 'empregador' }
  }
  // Default schema 1.5 ≈ segurado (1,20+0,10+0,20)
  return { forma: 'comercializacao', perfil: 'segurado' }
}

export function aliquotaDeConfig(config: FunruralConfig): number {
  if (config.forma === 'folha') return 0
  const a = aliquotasFunrural(config)
  return Number((a.previdencia + a.rat + a.senar).toFixed(2))
}

export function lerFunrural(): FunruralConfig {
  return configDeAliquota(configuracaoEmCache().aliquotaFunrural)
}

export async function carregarFunrural(): Promise<FunruralConfig> {
  const config = await carregarConfiguracoes()
  return configDeAliquota(config.aliquotaFunrural)
}

export async function gravarFunrural(config: FunruralConfig): Promise<void> {
  await salvarConfiguracoes({ aliquotaFunrural: aliquotaDeConfig(config) })
}

export function aliquotasFunrural(config: FunruralConfig = lerFunrural()) {
  if (config.forma === 'folha') return { previdencia: 0, rat: 0, senar: 0.2 }
  if (config.perfil === 'segurado') return { previdencia: 1.2, rat: 0.1, senar: 0.2 }
  return { previdencia: 1.32, rat: 0.11, senar: 0.2 }
}

export function textoFunrural(total: number, config: FunruralConfig = lerFunrural()): string {
  const aliquotas = aliquotasFunrural(config)
  const senar = moeda(total * (aliquotas.senar / 100))
  if (config.forma === 'folha') {
    return `Funrural recolhido pela folha de pagamento conforme art. 14 da lei Nº 13.606 - Senar de 0,20% calculado no valor de ${senar} conforme Anexo IV da IN Nº 2110/22. Comprador é responsável pelo recolhimento.`
  }
  const funrural = moeda(total * ((aliquotas.previdencia + aliquotas.rat) / 100))
  return `Funrural retido pelo adquirente: Previdência ${percentual(aliquotas.previdencia)} e RAT ${percentual(aliquotas.rat)}, no valor de ${funrural}. Senar de 0,20% calculado no valor de ${senar} conforme Anexo IV da IN Nº 2110/22. Comprador é responsável pelo recolhimento.`
}

function percentual(valor: number): string {
  return `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

function moeda(valor: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor)
}

export { PADRAO as FUNRURAL_PADRAO }
