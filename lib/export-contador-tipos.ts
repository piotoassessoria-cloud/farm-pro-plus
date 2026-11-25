export type PastasExportContador = {
  emitidas: boolean
  eventos: boolean
  compras: boolean
  mdfe: boolean
  resumo: boolean
}

export const PASTAS_EXPORT_PADRAO: PastasExportContador = {
  emitidas: true,
  eventos: true,
  compras: true,
  mdfe: true,
  resumo: true,
}

export type ContagemExportContador = {
  emitidas: number
  canceladas: number
  cce: number
  comprasComXml: number
  comprasAguardandoXml: number
  mdfe: number
  linhasResumo: number
}

export type PreviewExportContador = {
  ok: true
  mes: string
  ano: number
  competencia: string
  contas: Array<{
    contaId: string
    nome: string
    contagem: ContagemExportContador
  }>
  totais: ContagemExportContador
  avisoAguardandoXml: boolean
}
