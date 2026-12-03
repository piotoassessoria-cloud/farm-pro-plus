export type IcmsCalculado = {
  baseCentavos: number
  icmsCentavos: number
  desoneradoCentavos: number
  fcpCentavos: number
  aliquota: number
  xml: string
}

/** Motivo padrão rural / produtor agropecuário (NT 2015/003). */
const MOTIVO_DESONERACAO_RURAL = '3'

export function calcularIcms(entrada: {
  cst: string
  totalCentavos: number
  descontoCentavos: number
  aliquota?: number
  reducao?: number
  diferimento?: number
  desonerado?: boolean
  aliquotaFcp?: number
  baseStRetido?: number
  aliquotaSt?: number
  icmsStRetido?: number
  icmsSubstituto?: number
}): IcmsCalculado {
  const cst = entrada.cst.replace(/\D/g, '').slice(-2)
  const liquido = Math.max(0, Math.round(entrada.totalCentavos) - Math.round(entrada.descontoCentavos))

  if (cst === '00' || cst === '20') {
    const aliquota = entrada.aliquota ?? 0
    if (!(aliquota > 0) || aliquota > 100) {
      throw new Error('Informe a alíquota de ICMS, maior que zero e até 100.')
    }
    const reducao = cst === '20' ? (entrada.reducao ?? 0) : 0
    if (cst === '20' && (!(reducao > 0) || reducao >= 100)) {
      throw new Error('Informe a redução da base de ICMS, maior que zero e menor que 100.')
    }
    const base = cst === '20' ? Math.round((liquido * (100 - reducao)) / 100) : liquido
    const icms = Math.round((base * aliquota) / 100)
    const fcp = grupoFcp(base, entrada.aliquotaFcp)
    const pRed = cst === '20' ? `<pRedBC>${reducao.toFixed(2)}</pRedBC>` : ''
    const tag = cst === '00' ? 'ICMS00' : 'ICMS20'
    return {
      baseCentavos: base,
      icmsCentavos: icms,
      desoneradoCentavos: 0,
      fcpCentavos: fcp.centavos,
      aliquota,
      xml: `<${tag}><orig>0</orig><CST>${cst}</CST><modBC>3</modBC>${pRed}<vBC>${centavos(base)}</vBC><pICMS>${aliquota.toFixed(2)}</pICMS><vICMS>${centavos(icms)}</vICMS>${fcp.xml}</${tag}>`,
    }
  }

  if (cst === '51') {
    const aliquota = entrada.aliquota ?? 0
    if (!(aliquota > 0) || aliquota > 100) {
      throw new Error('Informe a alíquota de ICMS para o diferimento, maior que zero e até 100.')
    }
    const pDif = entrada.diferimento ?? 100
    if (!(pDif >= 0) || pDif > 100) {
      throw new Error('Informe o percentual de diferimento entre 0 e 100.')
    }
    const base = liquido
    const vIcmsOp = Math.round((base * aliquota) / 100)
    const vIcmsDif = Math.round((vIcmsOp * pDif) / 100)
    const vIcms = Math.max(0, vIcmsOp - vIcmsDif)
    const fcp = grupoFcp(base, entrada.aliquotaFcp)
    return {
      baseCentavos: base,
      icmsCentavos: vIcms,
      desoneradoCentavos: 0,
      fcpCentavos: fcp.centavos,
      aliquota,
      xml: `<ICMS51><orig>0</orig><CST>51</CST><modBC>3</modBC><vBC>${centavos(base)}</vBC><pICMS>${aliquota.toFixed(2)}</pICMS><vICMSOp>${centavos(vIcmsOp)}</vICMSOp><pDif>${pDif.toFixed(2)}</pDif><vICMSDif>${centavos(vIcmsDif)}</vICMSDif><vICMS>${centavos(vIcms)}</vICMS>${fcp.xml}</ICMS51>`,
    }
  }

  if (cst === '60') {
    const baseSt = Math.round((entrada.baseStRetido ?? 0) * 100)
    const aliquotaSt = entrada.aliquotaSt ?? 0
    const icmsSt = Math.round((entrada.icmsStRetido ?? 0) * 100)
    const substituto = Math.round((entrada.icmsSubstituto ?? entrada.icmsStRetido ?? 0) * 100)
    if (baseSt < 0 || aliquotaSt < 0 || aliquotaSt > 100 || icmsSt < 0 || substituto < 0) {
      throw new Error('Informe os valores de ICMS ST retido corretamente.')
    }
    return {
      baseCentavos: 0,
      icmsCentavos: 0,
      desoneradoCentavos: 0,
      fcpCentavos: 0,
      aliquota: 0,
      xml: `<ICMS60><orig>0</orig><CST>60</CST><vBCSTRet>${centavos(baseSt)}</vBCSTRet><pST>${aliquotaSt.toFixed(2)}</pST><vICMSSubstituto>${centavos(substituto)}</vICMSSubstituto><vICMSSTRet>${centavos(icmsSt)}</vICMSSTRet></ICMS60>`,
    }
  }

  // CST 90 — Outras (ex.: transferência de ativo imobilizado). Sem alíquota = sem ICMS próprio.
  if (cst === '90') {
    const aliquota = entrada.aliquota ?? 0
    if (aliquota > 0) {
      if (aliquota > 100) {
        throw new Error('Informe a alíquota de ICMS até 100 para o CST 90.')
      }
      const base = liquido
      const icms = Math.round((base * aliquota) / 100)
      const fcp = grupoFcp(base, entrada.aliquotaFcp)
      return {
        baseCentavos: base,
        icmsCentavos: icms,
        desoneradoCentavos: 0,
        fcpCentavos: fcp.centavos,
        aliquota,
        xml: `<ICMS90><orig>0</orig><CST>90</CST><modBC>3</modBC><vBC>${centavos(base)}</vBC><pICMS>${aliquota.toFixed(2)}</pICMS><vICMS>${centavos(icms)}</vICMS>${fcp.xml}</ICMS90>`,
      }
    }
    return {
      baseCentavos: 0,
      icmsCentavos: 0,
      desoneradoCentavos: 0,
      fcpCentavos: 0,
      aliquota: 0,
      xml: `<ICMS90><orig>0</orig><CST>90</CST></ICMS90>`,
    }
  }

  if (!['40', '41', '50'].includes(cst)) {
    throw new Error(`O CST ${cst || 'vazio'} ainda não entra na transmissão. Use 00, 20, 40, 41, 50, 51, 60 ou 90.`)
  }

  if (entrada.desonerado) {
    const aliquota = entrada.aliquota ?? 0
    if (!(aliquota > 0) || aliquota > 100) {
      throw new Error('Informe a alíquota usada no cálculo do ICMS desonerado.')
    }
    const desonerado = Math.round((liquido * aliquota) / 100)
    return {
      baseCentavos: 0,
      icmsCentavos: 0,
      desoneradoCentavos: desonerado,
      fcpCentavos: 0,
      aliquota,
      xml: `<ICMS40><orig>0</orig><CST>${cst}</CST><vICMSDeson>${centavos(desonerado)}</vICMSDeson><motDesICMS>${MOTIVO_DESONERACAO_RURAL}</motDesICMS></ICMS40>`,
    }
  }

  return {
    baseCentavos: 0,
    icmsCentavos: 0,
    desoneradoCentavos: 0,
    fcpCentavos: 0,
    aliquota: 0,
    xml: `<ICMS40><orig>0</orig><CST>${cst}</CST></ICMS40>`,
  }
}

function grupoFcp(baseCentavos: number, aliquotaFcp?: number): { centavos: number; xml: string } {
  const aliquota = aliquotaFcp ?? 0
  if (!(aliquota > 0)) return { centavos: 0, xml: '' }
  if (aliquota > 100) throw new Error('A alíquota de FCP precisa ser até 100.')
  const valor = Math.round((baseCentavos * aliquota) / 100)
  return {
    centavos: valor,
    xml: `<vBCFCP>${centavos(baseCentavos)}</vBCFCP><pFCP>${aliquota.toFixed(2)}</pFCP><vFCP>${centavos(valor)}</vFCP>`,
  }
}

function centavos(valor: number): string {
  return (valor / 100).toFixed(2)
}
