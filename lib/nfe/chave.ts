const UF_CODIGO: Record<string, string> = {
  AC: '12', AL: '27', AM: '13', AP: '16', BA: '29', CE: '23', DF: '53', ES: '32',
  GO: '52', MA: '21', MG: '31', MS: '50', MT: '51', PA: '15', PB: '25', PE: '26',
  PI: '22', PR: '41', RJ: '33', RN: '24', RO: '11', RR: '14', RS: '43', SC: '42',
  SE: '28', SP: '35', TO: '17',
}

/** Módulo 11 da NF-e (pesos 2–9 da direita para a esquerda; resto 0 ou 1 → DV 0). */
export function digitoChave(base: string): number {
  const limpa = base.replace(/\D/g, '')
  let soma = 0
  let peso = 2
  for (let i = limpa.length - 1; i >= 0; i -= 1) {
    soma += Number(limpa[i]) * peso
    peso = peso === 9 ? 2 : peso + 1
  }
  const digito = 11 - (soma % 11)
  return digito >= 10 ? 0 : digito
}

export function codigoUf(uf: string): string {
  const sigla = uf.trim().toUpperCase()
  if (/^\d{2}$/.test(sigla)) return sigla
  return UF_CODIGO[sigla] ?? ''
}

export function documentoChave(documento: string): string {
  return documento.replace(/\D/g, '').padStart(14, '0').slice(-14)
}

/** CPF (11) ou CNPJ (14) limpo; string vazia se incompleto. */
export function documentoFiscalValido(documento: string | null | undefined): string {
  const digitos = (documento || '').replace(/\D/g, '')
  if (digitos.length === 11 || digitos.length === 14) return digitos
  return ''
}

/** Recupera CPF/CNPJ embutido na chave (posições 7–20). */
export function documentoDaChaveAcesso(chave: string | null | undefined): string {
  const digitos = (chave || '').replace(/\D/g, '')
  if (digitos.length < 20) return ''
  const bloco = digitos.slice(6, 20)
  if (/^0{3}\d{11}$/.test(bloco)) return bloco.slice(3)
  if (/^\d{14}$/.test(bloco) && !/^0+$/.test(bloco)) return bloco
  return ''
}

/** Série da NF-e: CPF (produtor) usa faixa 920–969 (NT 2018.001); CNPJ usa 1–889. */
export function serieDoEmitente(documento: string, serieInformada?: number): number {
  const doc = documento.replace(/\D/g, '')
  const pedida = Math.trunc(Math.abs(Number(serieInformada) || 0))
  if (doc.length === 11) {
    if (pedida >= 920 && pedida <= 969) return pedida
    return 920
  }
  if (pedida >= 1 && pedida <= 889) return pedida
  return pedida >= 1 ? Math.min(pedida, 889) : 1
}

export function aammBelem(data: Date | string): string {
  const valor = data instanceof Date ? data : new Date(data)
  if (Number.isNaN(valor.getTime())) {
    const agora = new Date()
    return aammBelem(agora)
  }
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Belem',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(valor)
  const ano = partes.find((p) => p.type === 'year')?.value?.slice(2) ?? '00'
  const mes = partes.find((p) => p.type === 'month')?.value ?? '01'
  return `${ano}${mes}`
}

export function montarChaveAcesso(input: {
  uf: string
  data: Date | string
  documento: string
  serie: number
  numero: number
  codigo: string
  tpEmis?: '1' | '6'
}): string {
  const cUF = codigoUf(input.uf)
  if (!cUF) throw new Error('UF do emitente inválida para montar a chave de acesso.')
  const rawDoc = input.documento.replace(/\D/g, '')
  if (rawDoc.length !== 11 && rawDoc.length !== 14) {
    throw new Error('CPF/CNPJ do emitente incompleto para montar a chave de acesso.')
  }
  const doc = documentoChave(rawDoc)
  const aamm = aammBelem(input.data)
  const serie = String(serieDoEmitente(rawDoc, input.serie)).padStart(3, '0').slice(-3)
  const numero = String(Math.trunc(Math.abs(Number(input.numero) || 0))).padStart(9, '0').slice(-9)
  const tpEmis = input.tpEmis === '6' ? '6' : '1'
  let codigo = String(input.codigo || '').replace(/\D/g, '').padStart(8, '0').slice(-8)
  if (!codigo || /^0+$/.test(codigo)) {
    codigo = String(Math.floor(Math.random() * 99_999_999) + 1).padStart(8, '0')
  }
  const base = `${cUF}${aamm}${doc}55${serie}${numero}${tpEmis}${codigo}`
  if (base.length !== 43) throw new Error('Falha ao montar a base da chave de acesso.')
  return `${base}${digitoChave(base)}`
}

/** Mantém o cNF da chave atual, mas realinha UF/AAMM/documento/série/número/tpEmis e recalcula o DV. */
export function sincronizarChaveAcesso(input: {
  chaveAtual?: string
  uf: string
  data: Date | string
  documento: string
  serie: number
  numero: number
  tpEmis?: '1' | '6'
}): string {
  const atual = (input.chaveAtual || '').replace(/\D/g, '')
  const codigo =
    atual.length >= 43
      ? atual.slice(35, 43)
      : String(Math.floor(Math.random() * 99_999_999) + 1).padStart(8, '0')
  return montarChaveAcesso({
    uf: input.uf,
    data: input.data,
    documento: input.documento,
    serie: input.serie,
    numero: input.numero,
    codigo,
    tpEmis: input.tpEmis,
  })
}

export function aplicarTpEmisNaChave(chave: string, tpEmis: '1' | '6'): string {
  const digitos = chave.replace(/\D/g, '')
  if (digitos.length !== 44) return chave.replace(/\D/g, '')
  const base = `${digitos.slice(0, 34)}${tpEmis}${digitos.slice(35, 43)}`
  return `${base}${digitoChave(base)}`
}

export function validarChaveAcesso(chave: string, documento?: string): string {
  const digitos = chave.replace(/\D/g, '')
  if (digitos.length !== 44) throw new Error('A chave de acesso da nota está incompleta.')
  const recalculada = `${digitos.slice(0, 43)}${digitoChave(digitos.slice(0, 43))}`
  if (recalculada !== digitos) throw new Error('O dígito da chave de acesso não confere.')
  if (documento) {
    const doc = documentoChave(documento)
    if (digitos.slice(6, 20) !== doc) {
      throw new Error('A chave de acesso não confere com o CPF/CNPJ do produtor. Salve a nota novamente.')
    }
  }
  return digitos
}
