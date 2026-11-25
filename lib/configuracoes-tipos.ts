export type ConfiguracaoEmissorDto = {
  id: string
  /** Série NF-e (persistido como serieAtual). */
  serieAtual: number
  /** Alias de serieAtual para a UI fiscal. */
  serieNfe: number
  ultimoNumeroNfe: number
  serieMdfe: number
  ultimoNumeroMdfe: number
  ambienteSefaz: number
  aliquotaFunrural: number
  contadorNome: string
  contadorCnpj: string
  contadorEmail: string
  createdAt?: string
  updatedAt?: string
}

export const CONFIG_EMISSOR_ID = 'default'

export const CONFIG_EMISSOR_PADRAO: ConfiguracaoEmissorDto = {
  id: CONFIG_EMISSOR_ID,
  serieAtual: 920,
  serieNfe: 920,
  ultimoNumeroNfe: 0,
  serieMdfe: 920,
  ultimoNumeroMdfe: 0,
  ambienteSefaz: 1,
  aliquotaFunrural: 1.5,
  contadorNome: '',
  contadorCnpj: '',
  contadorEmail: '',
}
