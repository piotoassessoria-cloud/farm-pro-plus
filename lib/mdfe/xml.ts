import { ambienteDe, tpAmbDe, type Ambiente } from '@/lib/ambiente'
import { buscarMunicipio } from '@/lib/nfe/municipios'
import type { ParteNfe } from '@/lib/nfe/tipos'

export type PedidoManifesto = {
  emitente: ParteNfe
  chaveNfe: string
  valorCarga: number
  pesoKg: number
  ufIni: string
  ufFim: string
  municipioCarrega: string
  municipioDescarga: string
  placa: string
  ufVeiculo: string
  taraKg: number
  tpRod?: string
  tpCar?: string
  proprietario?: ProprietarioVeiculo
  condutorNome: string
  condutorCpf: string
  serie: number
  numero: number
  /** cMDF de 8 dígitos; se informado, a chave não muda na retransmissão. */
  cMDFe?: string
  chavesNfe?: string[]
  /** Chaves de CT-e (modelo 57) vinculados à carga. */
  chavesCte?: string[]
  reboques?: ReboqueManifesto[]
  placaReboque?: string
  ufReboque?: string
  taraReboqueKg?: number
  capReboqueKg?: number
  tpCarReboque?: string
  proprietarioReboque?: ProprietarioVeiculo
  seguradoraCnpj?: string
  apolice?: string
  /** UFs intermediárias do percurso (sem UFIni/UFFim). */
  ufsPercurso?: string[]
  ambiente?: Ambiente
}

export type ReboqueManifesto = {
  placa: string
  uf: string
  taraKg: number
  capKg: number
  tpCar?: string
  proprietario?: ProprietarioVeiculo
}

export type ProprietarioVeiculo = {
  documento: string
  nome: string
  rntrc?: string
  tpProp?: string
  uf?: string
  ie?: string
}

const UF_CODIGO: Record<string, string> = {
  AC: '12', AL: '27', AM: '13', AP: '16', BA: '29', CE: '23', DF: '53', ES: '32', GO: '52',
  MA: '21', MG: '31', MS: '50', MT: '51', PA: '15', PB: '25', PE: '26', PI: '22', PR: '41',
  RJ: '33', RN: '24', RO: '11', RR: '14', RS: '43', SC: '42', SE: '28', SP: '35', TO: '17',
}

export function montarMdfe(pedido: PedidoManifesto): { xml: string; chave: string; serie: number } {
  const emitente = local(pedido.emitente, pedido.municipioCarrega, pedido.ufIni, 'emitente')
  const carga = local(pedido.emitente, pedido.municipioCarrega, pedido.ufIni, 'carregamento')
  const descarga = local(pedido.emitente, pedido.municipioDescarga, pedido.ufFim, 'descarga')
  const chavesNfe = [...new Set((pedido.chavesNfe?.length ? pedido.chavesNfe : pedido.chaveNfe ? [pedido.chaveNfe] : []).map((chave) => chave.replace(/\D/g, '')))]
  const chavesCte = [...new Set((pedido.chavesCte || []).map((chave) => chave.replace(/\D/g, '')).filter((chave) => chave.length === 44))]
  if (chavesNfe.length === 0 && chavesCte.length === 0) {
    throw new Error('Informe ao menos uma NF-e ou CT-e no manifesto.')
  }
  if (chavesNfe.some((chave) => chave.length !== 44)) throw new Error('Cada NF-e do manifesto precisa ter a chave de acesso com 44 dígitos.')
  if ((pedido.chavesCte || []).some((chave) => chave.replace(/\D/g, '').length > 0 && chave.replace(/\D/g, '').length !== 44)) {
    throw new Error('Cada CT-e do manifesto precisa ter a chave de acesso com 44 dígitos.')
  }
  const documento = pedido.emitente.documento.replace(/\D/g, '')
  if (documento.length !== 11 && documento.length !== 14) throw new Error('O CPF/CNPJ do produtor está incompleto.')
  const ie = pedido.emitente.inscricaoEstadual.replace(/\D/g, '')
  if (ie.length < 2) throw new Error('O produtor precisa de inscrição estadual para o manifesto.')
  const cpfCondutor = pedido.condutorCpf.replace(/\D/g, '')
  if (cpfCondutor.length !== 11) throw new Error('Informe o CPF do condutor com 11 dígitos.')
  const placa = pedido.placa.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
  if (placa.length !== 7) throw new Error('A placa do veículo precisa ter 7 caracteres.')
  if (!(pedido.taraKg > 0)) throw new Error('Informe a tara do veículo em quilos.')
  if (!(pedido.valorCarga >= 0)) throw new Error('O valor da carga está inválido.')
  if (!(pedido.pesoKg > 0)) throw new Error('Informe o peso da carga em quilos.')

  const agora = dataBelem()
  const cUF = UF_CODIGO[pedido.ufIni.toUpperCase()]
  if (!cUF) throw new Error('A UF de início do percurso não é válida.')
  const serieNumero = serieMdfe(documento, pedido.serie)
  const nMDF = Math.floor(Number(pedido.numero))
  if (!(nMDF >= 1 && nMDF <= 999_999_999)) {
    throw new Error('O número do MDF-e precisa ser de 1 a 999.999.999.')
  }
  const serie = String(serieNumero).padStart(3, '0')
  const numero = String(nMDF).padStart(9, '0').slice(-9)
  const informado = (pedido.cMDFe || '').replace(/\D/g, '').padStart(8, '0').slice(-8)
  const codigo = informado && informado !== '00000000'
    ? informado
    : String(Math.floor(Math.random() * 100_000_000)).padStart(8, '0')
  const base = `${cUF}${agora.aamm}${documento.padStart(14, '0').slice(-14)}58${serie}${numero}1${codigo}`
  const chave = `${base}${digito(base)}`
  const seguro = grupoSeguro(pedido)
  const prop = grupoProprietario(pedido.proprietario, documento)
  const reboque = grupoReboques(pedido, documento)
  const tpRod = codigoLista(pedido.tpRod, ['01', '02', '03', '04', '05', '06'], '06')
  const tpCar = codigoLista(pedido.tpCar, ['00', '01', '02', '03', '04', '05'], '00')
  const notasXml = chavesNfe.map((ch) => `<infNFe><chNFe>${ch}</chNFe></infNFe>`).join('')
  const ctesXml = chavesCte.map((ch) => `<infCTe><chCTe>${ch}</chCTe></infCTe>`).join('')
  const totDocs =
    (chavesNfe.length ? `<qNFe>${chavesNfe.length}</qNFe>` : '') +
    (chavesCte.length ? `<qCTe>${chavesCte.length}</qCTe>` : '')
  const fone = pedido.emitente.telefone.replace(/\D/g, '')
  const ambiente = ambienteDe(pedido.ambiente)
  const infAdic =
    ambiente === 'producao'
      ? ''
      : `<infAdic><infCpl>${texto('MDF-E EMITIDO EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL', 2000)}</infCpl></infAdic>`
  const ufIni = pedido.ufIni.toUpperCase()
  const ufFim = pedido.ufFim.toUpperCase()
  const percurso = [...new Set((pedido.ufsPercurso || []).map((uf) => uf.toUpperCase()).filter((uf) => uf && uf !== ufIni && uf !== ufFim))]
    .map((uf) => `<infPercurso><UFPer>${uf}</UFPer></infPercurso>`)
    .join('')

  const xml = `<MDFe xmlns="http://www.portalfiscal.inf.br/mdfe"><infMDFe Id="MDFe${chave}" versao="3.00"><ide><cUF>${cUF}</cUF><tpAmb>${tpAmbDe(ambiente)}</tpAmb><tpEmit>2</tpEmit><mod>58</mod><serie>${Number(serie)}</serie><nMDF>${nMDF}</nMDF><cMDF>${codigo}</cMDF><cDV>${chave.slice(43)}</cDV><modal>1</modal><dhEmi>${agora.iso}</dhEmi><tpEmis>1</tpEmis><procEmi>0</procEmi><verProc>FarmPro+ 0.1</verProc><UFIni>${ufIni}</UFIni><UFFim>${ufFim}</UFFim><infMunCarrega><cMunCarrega>${carga.codigo}</cMunCarrega><xMunCarrega>${texto(carga.nome, 60)}</xMunCarrega></infMunCarrega>${percurso}</ide><emit>${documento.length === 14 ? `<CNPJ>${documento}</CNPJ>` : `<CPF>${documento}</CPF>`}<IE>${ie}</IE><xNome>${texto(pedido.emitente.nome, 60)}</xNome><enderEmit><xLgr>${texto(emitente.logradouro, 60)}</xLgr><nro>${texto(pedido.emitente.numero || 'SN', 60)}</nro><xBairro>${texto(emitente.bairro, 60)}</xBairro><cMun>${emitente.codigo}</cMun><xMun>${texto(emitente.nome, 60)}</xMun><CEP>${emitente.cep}</CEP><UF>${emitente.uf}</UF>${fone.length >= 6 ? `<fone>${fone.slice(0, 12)}</fone>` : ''}</enderEmit></emit><infModal versaoModal="3.00"><rodo><veicTracao><placa>${placa}</placa><tara>${Math.round(pedido.taraKg)}</tara>${prop}<condutor><xNome>${texto(pedido.condutorNome, 60)}</xNome><CPF>${cpfCondutor}</CPF></condutor><tpRod>${tpRod}</tpRod><tpCar>${tpCar}</tpCar><UF>${pedido.ufVeiculo.toUpperCase()}</UF></veicTracao>${reboque}</rodo></infModal><infDoc><infMunDescarga><cMunDescarga>${descarga.codigo}</cMunDescarga><xMunDescarga>${texto(descarga.nome, 60)}</xMunDescarga>${notasXml}${ctesXml}</infMunDescarga></infDoc>${seguro}<tot>${totDocs}<vCarga>${pedido.valorCarga.toFixed(2)}</vCarga><cUnid>01</cUnid><qCarga>${pedido.pesoKg.toFixed(4)}</qCarga></tot>${infAdic}</infMDFe></MDFe>`

  return { xml, chave, serie: serieNumero }
}

export function serieMdfe(documento: string, serie?: number) {
  const digitos = documento.replace(/\D/g, '')
  const informada = serie && serie > 0 ? serie : 0
  if (digitos.length === 11) {
    if (informada >= 920 && informada <= 969) return informada
    return 920
  }
  if (informada >= 1 && informada <= 889) return informada
  return 1
}

function grupoReboques(pedido: PedidoManifesto, documentoEmitente: string) {
  const lista = pedido.reboques?.length
    ? pedido.reboques
    : pedido.placaReboque
      ? [{ placa: pedido.placaReboque, uf: pedido.ufReboque || '', taraKg: pedido.taraReboqueKg || 0, capKg: pedido.capReboqueKg || 0, tpCar: pedido.tpCarReboque, proprietario: pedido.proprietarioReboque }]
      : []
  if (lista.length > 3) throw new Error('O manifesto aceita até 3 reboques.')
  return lista.map((item) => grupoReboque(item, documentoEmitente)).join('')
}

function grupoReboque(reboque: ReboqueManifesto, documentoEmitente: string) {
  const placa = reboque.placa.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
  if (placa.length !== 7) throw new Error('A placa do reboque precisa ter 7 caracteres.')
  if (!(reboque.taraKg > 0)) throw new Error('Informe o peso bruto do reboque em quilos.')
  const capKg = Math.round(reboque.capKg || 0)
  if (!(capKg > 0) || capKg > 999_999) throw new Error(`Informe a capacidade de carga do reboque ${placa} em quilos, até 999.999.`)
  const uf = reboque.uf.trim().toUpperCase()
  if (!UF_CODIGO[uf]) throw new Error('Informe a UF do reboque.')
  const prop = grupoProprietario(reboque.proprietario, documentoEmitente)
  const tpCar = codigoLista(reboque.tpCar, ['00', '01', '02', '03', '04', '05'], '00')
  return `<veicReboque><placa>${placa}</placa><tara>${Math.round(reboque.taraKg)}</tara><capKG>${capKg}</capKG>${prop}<tpCar>${tpCar}</tpCar><UF>${uf}</UF></veicReboque>`
}

function grupoProprietario(proprietario: ProprietarioVeiculo | undefined, documentoEmitente: string) {
  if (!proprietario) return ''
  const documento = proprietario.documento.replace(/\D/g, '')
  if (!documento || documento === documentoEmitente) return ''
  const rntrc = (proprietario.rntrc || '').replace(/\D/g, '')
  if (rntrc.length !== 8) throw new Error('Informe o RNTRC do proprietário do veículo com 8 dígitos.')
  if (proprietario.tpProp !== '0' && proprietario.tpProp !== '1' && proprietario.tpProp !== '2') throw new Error('Informe se o proprietário é TAC agregado, TAC independente ou outros.')
  const uf = (proprietario.uf || '').trim().toUpperCase()
  if (!UF_CODIGO[uf]) throw new Error('Informe a UF do proprietário do veículo.')
  const ie = (proprietario.ie || '').trim().toUpperCase()
  const ieXml = ie === 'ISENTO' ? '<IE>ISENTO</IE>' : ie.replace(/\D/g, '') ? `<IE>${ie.replace(/\D/g, '')}</IE>` : ''
  const tag = documento.length === 14 ? 'CNPJ' : 'CPF'
  if (documento.length !== 11 && documento.length !== 14) throw new Error('O CPF/CNPJ do proprietário do veículo está incompleto.')
  return `<prop><${tag}>${documento}</${tag}><RNTRC>${rntrc}</RNTRC><xNome>${texto(proprietario.nome, 60)}</xNome>${ieXml}<UF>${uf}</UF><tpProp>${proprietario.tpProp}</tpProp></prop>`
}

function codigoLista(valor: string | undefined, validos: string[], padrao: string) {
  const codigo = (valor || '').trim()
  if (!codigo) return padrao
  if (!validos.includes(codigo)) throw new Error('O tipo de rodado ou de carroceria do veículo não é válido.')
  return codigo
}

function grupoSeguro(pedido: PedidoManifesto) {
  const cnpj = (pedido.seguradoraCnpj || '').replace(/\D/g, '')
  const apolice = (pedido.apolice || '').trim()
  if (!cnpj && !apolice) return ''
  if (cnpj.length !== 14 || apolice.length < 1) throw new Error('Informe o CNPJ da seguradora e o número da apólice, ou deixe os dois em branco.')
  const documento = pedido.emitente.documento.replace(/\D/g, '')
  return `<seg><infResp><respSeg>1</respSeg>${documento.length === 14 ? `<CNPJ>${documento}</CNPJ>` : `<CPF>${documento}</CPF>`}</infResp><infSeg><xSeg>SEGURADORA</xSeg><CNPJ>${cnpj}</CNPJ></infSeg><nApol>${texto(apolice, 20)}</nApol></seg>`
}

function local(parte: ParteNfe, municipio: string, uf: string, papel: string) {
  const estado = uf.trim().toUpperCase()
  const cidade = buscarMunicipio(municipio, estado)
  if (!cidade) throw new Error(`O município de ${papel} não está na tabela. Use o nome completo, como São Félix do Xingu.`)
  return {
    codigo: cidade.codigo,
    nome: cidade.nome,
    uf: estado,
    cep: (parte.cep || cidade.cep).replace(/\D/g, ''),
    logradouro: parte.logradouro || 'ZONA RURAL',
    bairro: parte.bairro || 'ZONA RURAL',
  }
}

function dataBelem() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Belem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const pegar = (tipo: string) => partes.find((item) => item.type === tipo)?.value || '00'
  const ano = pegar('year')
  const mes = pegar('month')
  return {
    aamm: `${ano.slice(2)}${mes}`,
    iso: `${ano}-${mes}-${pegar('day')}T${pegar('hour')}:${pegar('minute')}:${pegar('second')}-03:00`,
  }
}

function digito(base: string) {
  let peso = 2
  let soma = 0
  for (let i = base.length - 1; i >= 0; i -= 1) {
    soma += Number(base[i]) * peso
    peso = peso === 9 ? 2 : peso + 1
  }
  const resto = soma % 11
  const resultado = 11 - resto
  return resultado >= 10 ? 0 : resultado
}

function texto(valor: string, maximo: number) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maximo)
}
