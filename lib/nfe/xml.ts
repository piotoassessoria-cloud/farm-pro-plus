import { ambienteDe, tpAmbDe } from '@/lib/ambiente'
import { MEIOS_PAGAMENTO } from '@/lib/acervo-agricola'
import { valoresComerciais as valoresComerciaisBase } from '@/lib/nfe/valores-comerciais'
import { sincronizarChaveAcesso, validarChaveAcesso } from './chave'
import { calcularIcms } from './icms'
import { buscarMunicipio } from './municipios'
import { ncmFiscal } from './ncm'
import {
  completarTransporte,
  numeroPesoXml,
  placaNfeValida,
} from './transporte'
import type { ItemNfe, ParteNfe, PedidoAutorizacao } from './tipos'

const NOME_HOMOLOGACAO = 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'

export function montarNfe(pedido: PedidoAutorizacao): string {
  const chaveBruta = pedido.chave.replace(/\D/g, '')
  const tpEmisInformado = (chaveBruta.slice(34, 35) === '6' ? '6' : '1') as '1' | '6'
  const serie = Number(chaveBruta.slice(22, 25)) || 0
  const numero = Number(chaveBruta.slice(25, 34)) || 0
  const chave = sincronizarChaveAcesso({
    chaveAtual: chaveBruta,
    uf: pedido.emitente.uf,
    data: pedido.dhEmi,
    documento: pedido.emitente.documento,
    serie,
    numero,
    tpEmis: tpEmisInformado,
  })
  validarChaveAcesso(chave, pedido.emitente.documento)
  const emitente = endereco(pedido.emitente, 'emitente')
  const destinatario = endereco(pedido.destinatario, 'destinatário')
  const idDest = emitente.uf === destinatario.uf ? '1' : '2'
  const cfopEsperado = pedido.tipo === 'entrada' ? (idDest === '1' ? '1' : '2') : (idDest === '1' ? '5' : '6')
  const chaveRef = (pedido.chaveReferenciada || '').replace(/\D/g, '')
  const finNFe = pedido.finalidade === 'devolucao' ? '4' : pedido.finalidade === 'complementar' ? '2' : '1'
  if (finNFe !== '1' && chaveRef.length !== 44) throw new Error(finNFe === '4' ? 'A devolução precisa da chave da nota original autorizada.' : 'A nota complementar precisa da chave da nota original autorizada.')
  if (chaveRef.length === 44 && chaveRef === chave) throw new Error(finNFe === '4' ? 'A devolução não pode referenciar a própria chave.' : 'A nota não pode referenciar a própria chave.')
  const nfRef = chaveRef.length === 44 ? `<NFref><refNFe>${chaveRef}</refNFe></NFref>` : ''
  const tpEmis = chave.slice(34, 35)
  const justCont = (pedido.contingencia?.xJust || '').replace(/\s+/g, ' ').trim()
  if (tpEmis !== '1') {
    if (justCont.length < 15) throw new Error('Na contingência, a justificativa precisa ter pelo menos 15 caracteres.')
    if (!pedido.contingencia?.dhCont) throw new Error('Informe a data/hora de entrada em contingência.')
  }
  const contigXml =
    tpEmis !== '1'
      ? `<dhCont>${pedido.contingencia!.dhCont}</dhCont><xJust>${texto(justCont, 256)}</xJust>`
      : ''
  const itens = pedido.produtos.map((item, index) => normalizarItem(item, index, cfopEsperado))
  const bruto = itens.reduce((acc, item) => acc + item.totalCentavos, 0)
  const desconto = Math.min(Math.round(pedido.desconto * 100), bruto)
  if (desconto > 0 && itens[0]) itens[0].descontoCentavos = desconto
  const impostos = itens.map((item) => calcularIcms({
    cst: item.cst,
    totalCentavos: item.totalCentavos,
    descontoCentavos: item.descontoCentavos,
    aliquota: item.aliquotaIcms,
    reducao: item.reducaoIcms,
    diferimento: item.diferimentoIcms,
    desonerado: item.icmsDesonerado,
    aliquotaFcp: item.aliquotaFcp,
    baseStRetido: item.baseStRetido,
    aliquotaSt: item.aliquotaSt,
    icmsStRetido: item.icmsStRetido,
    icmsSubstituto: item.icmsSubstituto,
  }))
  const baseIcms = impostos.reduce((acc, item) => acc + item.baseCentavos, 0)
  const valorIcms = impostos.reduce((acc, item) => acc + item.icmsCentavos, 0)
  const valorDesonerado = impostos.reduce((acc, item) => acc + item.desoneradoCentavos, 0)
  const valorFcp = impostos.reduce((acc, item) => acc + item.fcpCentavos, 0)
  const liquido = bruto - desconto
  const dhEmi = dataHoraEmissao(chave, pedido.dhEmi)
  const documentoEmit = pedido.emitente.documento.replace(/\D/g, '')
  const documentoDest = pedido.destinatario.documento.replace(/\D/g, '')
  if (documentoEmit.length !== 11 && documentoEmit.length !== 14) throw new Error('O CPF/CNPJ do produtor está incompleto.')
  if (documentoDest.length !== 11 && documentoDest.length !== 14) throw new Error('O CPF/CNPJ do destinatário está incompleto.')
  if (!pedido.emitente.inscricaoEstadual.replace(/\D/g, '')) throw new Error('O produtor precisa de inscrição estadual para transmitir.')
  const ieDest = pedido.destinatario.inscricaoEstadual.replace(/\D/g, '')
  const indIEDest = ieDest.length >= 2 ? '1' : documentoDest.length === 11 ? '9' : '2'

  const produtos = itens
    .map((item, index) => {
      const descontoTag = item.descontoCentavos > 0 ? `<vDesc>${centavos(item.descontoCentavos)}</vDesc>` : ''
      // Ordem XSD (PL_010): prod → imposto → impostoDevol? → infAdProd? → obsItem? → vItem? → DFeReferenciado?
      const infAdCpl = item.infAdProd ? textoTString(item.infAdProd, 500) : ''
      const infAd = infAdCpl ? `<infAdProd>${infAdCpl}</infAdProd>` : ''
      return `<det nItem="${index + 1}"><prod><cProd>${texto(item.codigo, 60)}</cProd><cEAN>SEM GTIN</cEAN><xProd>${texto(item.descricao, 120)}</xProd><NCM>${item.ncm}</NCM><CFOP>${item.cfop}</CFOP><uCom>${texto(item.unidade, 6)}</uCom><qCom>${item.quantidade}</qCom><vUnCom>${item.valorUnitario}</vUnCom><vProd>${centavos(item.totalCentavos)}</vProd><cEANTrib>SEM GTIN</cEANTrib><uTrib>${texto(item.unidade, 6)}</uTrib><qTrib>${item.quantidade}</qTrib><vUnTrib>${item.valorUnitario}</vUnTrib>${descontoTag}<indTot>1</indTot></prod><imposto><ICMS>${impostos[index]?.xml || ''}</ICMS><PIS><PISNT><CST>07</CST></PISNT></PIS><COFINS><COFINSNT><CST>07</CST></COFINSNT></COFINS>${grupoIbsCbs(item.classificacao)}</imposto>${infAd}${vItemTag(item.totalCentavos, item.descontoCentavos)}</det>`
    })
    .join('')

  const foneEmit = fone(pedido.emitente.telefone)
  const foneDest = fone(pedido.destinatario.telefone)
  const ambiente = ambienteDe(pedido.ambiente)
  const nomeDestinatario = ambiente === 'producao' ? texto(pedido.destinatario.nome, 60) : NOME_HOMOLOGACAO
  const infAdic = blocoInfAdic(pedido.informacoes, ambiente !== 'producao')
  const transpXml = blocoTransporte(pedido, emitente, destinatario)
  const codigoPag = (pedido.pagamento || '99').replace(/\D/g, '')
  const tPag = MEIOS_PAGAMENTO.some((item) => item.codigo === codigoPag) ? codigoPag : '99'
  const xPag = tPag === '99' ? '<xPag>Outros</xPag>' : ''

  return `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00" Id="NFe${chave}"><ide><cUF>${chave.slice(0, 2)}</cUF><cNF>${chave.slice(35, 43)}</cNF><natOp>${texto(pedido.natureza, 60)}</natOp><mod>55</mod><serie>${Number(chave.slice(22, 25))}</serie><nNF>${Number(chave.slice(25, 34))}</nNF><dhEmi>${dhEmi}</dhEmi><tpNF>${pedido.tipo === 'entrada' ? '0' : '1'}</tpNF><idDest>${idDest}</idDest><cMunFG>${emitente.codigo}</cMunFG><tpImp>1</tpImp><tpEmis>${chave.slice(34, 35)}</tpEmis><cDV>${chave.slice(43)}</cDV><tpAmb>${tpAmbDe(ambiente)}</tpAmb><finNFe>${finNFe}</finNFe><indFinal>${indIEDest === '1' ? '0' : '1'}</indFinal><indPres>1</indPres><procEmi>0</procEmi><verProc>FarmPro+ 0.1</verProc>${nfRef}${contigXml}</ide><emit>${documentoEmit.length === 14 ? `<CNPJ>${documentoEmit}</CNPJ>` : `<CPF>${documentoEmit}</CPF>`}<xNome>${texto(pedido.emitente.nome, 60)}</xNome><enderEmit><xLgr>${texto(emitente.logradouro, 60)}</xLgr><nro>${texto(pedido.emitente.numero || 'SN', 60)}</nro><xBairro>${texto(emitente.bairro, 60)}</xBairro><cMun>${emitente.codigo}</cMun><xMun>${texto(emitente.nome, 60)}</xMun><UF>${emitente.uf}</UF><CEP>${emitente.cep}</CEP><cPais>1058</cPais><xPais>BRASIL</xPais>${foneEmit}</enderEmit><IE>${pedido.emitente.inscricaoEstadual.replace(/\D/g, '')}</IE><CRT>3</CRT></emit><dest>${documentoDest.length === 14 ? `<CNPJ>${documentoDest}</CNPJ>` : `<CPF>${documentoDest}</CPF>`}<xNome>${nomeDestinatario}</xNome><enderDest><xLgr>${texto(destinatario.logradouro, 60)}</xLgr><nro>${texto(pedido.destinatario.numero || 'SN', 60)}</nro><xBairro>${texto(destinatario.bairro, 60)}</xBairro><cMun>${destinatario.codigo}</cMun><xMun>${texto(destinatario.nome, 60)}</xMun><UF>${destinatario.uf}</UF><CEP>${destinatario.cep}</CEP><cPais>1058</cPais><xPais>BRASIL</xPais>${foneDest}</enderDest><indIEDest>${indIEDest}</indIEDest>${indIEDest === '1' ? `<IE>${ieDest}</IE>` : ''}</dest>${produtos}<total><ICMSTot><vBC>${centavos(baseIcms)}</vBC><vICMS>${centavos(valorIcms)}</vICMS><vICMSDeson>${centavos(valorDesonerado)}</vICMSDeson><vFCP>${centavos(valorFcp)}</vFCP><vBCST>0.00</vBCST><vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet><vProd>${centavos(bruto)}</vProd><vFrete>0.00</vFrete><vSeg>0.00</vSeg><vDesc>${centavos(desconto)}</vDesc><vII>0.00</vII><vIPI>0.00</vIPI><vIPIDevol>0.00</vIPIDevol><vPIS>0.00</vPIS><vCOFINS>0.00</vCOFINS><vOutro>0.00</vOutro><vNF>${centavos(liquido)}</vNF></ICMSTot>${totaisIbsCbs(liquido)}</total>${transpXml}<pag><detPag><indPag>0</indPag><tPag>${tPag}</tPag>${xPag}<vPag>${centavos(tPag === '90' ? 0 : liquido)}</vPag></detPag></pag>${infAdic}</infNFe></NFe>`
}

function normalizarItem(item: ItemNfe, index: number, cfopEsperado: string) {
  const ncm = ncmFiscal(item.descricao, item.ncm)
  const cfop = item.cfop.replace(/\D/g, '')
  if (ncm.length !== 8) throw new Error(`O NCM de "${item.descricao}" precisa ter 8 dígitos.`)
  if (cfop.length !== 4) throw new Error(`O CFOP de "${item.descricao}" está incompleto.`)
  if (cfop[0] !== cfopEsperado) {
    throw new Error(`O CFOP ${cfop} não combina com esta operação. Use um CFOP iniciado em ${cfopEsperado}.`)
  }
  const cst = item.cst.replace(/\D/g, '').slice(-2)
  if (!['00', '20', '40', '41', '50', '51', '60', '90'].includes(cst)) {
    throw new Error(`O CST ${item.cst || 'vazio'} ainda não entra na transmissão. Use 00, 20, 40, 41, 50, 51, 60 ou 90.`)
  }
  if (!(item.quantidade > 0) || !(item.valorUnitario > 0)) {
    throw new Error(`Informe quantidade e valor do item "${item.descricao}".`)
  }
  const comercial = valoresComerciais(item.quantidade, item.valorUnitario)
  return {
    codigo: item.codigo || String(index + 1),
    descricao: item.descricao,
    ncm,
    cfop,
    unidade: item.unidade || 'UN',
    quantidade: comercial.qCom,
    valorUnitario: comercial.vUnCom,
    cst,
    aliquotaIcms: item.aliquotaIcms,
    reducaoIcms: item.reducaoIcms,
    diferimentoIcms: item.diferimentoIcms,
    icmsDesonerado: item.icmsDesonerado,
    aliquotaFcp: item.aliquotaFcp,
    baseStRetido: item.baseStRetido,
    aliquotaSt: item.aliquotaSt,
    icmsStRetido: item.icmsStRetido,
    icmsSubstituto: item.icmsSubstituto,
    classificacao: item.classificacaoIbs,
    infAdProd: String(item.infAdProd || '').trim() || undefined,
    totalCentavos: comercial.totalCentavos,
    descontoCentavos: 0,
  }
}

/** qCom (4 casas) × vUnCom (4 casas) = vProd (2 casas), a regra da rejeição 629. */
function valoresComerciais(quantidade: number, valorUnitario: number) {
  const comercial = valoresComerciaisBase(quantidade, valorUnitario)
  if (!(comercial.totalCentavos > 0)) {
    throw new Error('Quantidade e valor unitário precisam ser maiores que zero.')
  }
  return {
    qCom: comercial.qCom,
    vUnCom: comercial.vUnCom,
    totalCentavos: comercial.totalCentavos,
  }
}

function blocoTransporte(
  pedido: PedidoAutorizacao,
  emitente: ReturnType<typeof endereco>,
  destinatario: ReturnType<typeof endereco>,
): string {
  const t = completarTransporte({
    frete: pedido.frete,
    placa: pedido.placa,
    ufPlaca: pedido.ufPlaca || emitente.uf,
    volumes: pedido.volumes,
    especie: pedido.especie,
    pesoBruto: pedido.pesoBruto,
    pesoLiquido: pedido.pesoLiquido,
    produtos: pedido.produtos,
  })
  const semOcorrencia = t.frete === '9'
  const ufPlaca = t.ufPlaca || emitente.uf
  const transporta = semOcorrencia
    ? ''
    : grupoTransporta(
        t.frete === '4' ? pedido.destinatario : pedido.emitente,
        t.frete === '4' ? destinatario : emitente,
      )
  const veic =
    !semOcorrencia && t.placa && placaNfeValida(t.placa) && ufPlaca.length === 2
      ? `<veicTransp><placa>${t.placa}</placa><UF>${ufPlaca}</UF></veicTransp>`
      : ''
  const esp = texto(t.especie, 60)
  const pesoL = numeroPesoXml(t.pesoLiquido)
  const pesoB = numeroPesoXml(t.pesoBruto)
  // Schema NF-e: se existir <vol>, qVol é obrigatório; ordem é qVol → esp → pesoL → pesoB
  // Volumes podem existir mesmo com modFrete 9 (sem transportador/veículo).
  const temVol = Boolean(esp || pesoL || pesoB || inteiroPositivo(t.volumes))
  const qVol = temVol ? inteiroPositivo(t.volumes) || '1' : ''
  const vol = temVol
    ? `<vol><qVol>${qVol}</qVol>${esp ? `<esp>${esp}</esp>` : ''}${pesoL ? `<pesoL>${pesoL}</pesoL>` : ''}${pesoB ? `<pesoB>${pesoB}</pesoB>` : ''}</vol>`
    : ''
  return `<transp><modFrete>${t.frete}</modFrete>${transporta}${veic}${vol}</transp>`
}

function grupoTransporta(parte: ParteNfe, enderecoParte: ReturnType<typeof endereco>): string {
  const documento = parte.documento.replace(/\D/g, '')
  if (documento.length !== 11 && documento.length !== 14) return ''
  const ie = parte.inscricaoEstadual.replace(/\D/g, '')
  const docTag = documento.length === 14 ? `<CNPJ>${documento}</CNPJ>` : `<CPF>${documento}</CPF>`
  return `<transporta>${docTag}<xNome>${texto(parte.nome, 60)}</xNome>${ie ? `<IE>${ie}</IE>` : ''}<xEnder>${texto(enderecoParte.logradouro, 60)}</xEnder><xMun>${texto(enderecoParte.nome, 60)}</xMun><UF>${enderecoParte.uf}</UF></transporta>`
}

function inteiroPositivo(valor: string): string {
  const n = Number(String(valor || '').replace(/\./g, '').replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0) return ''
  return String(Math.round(n))
}

function endereco(parte: ParteNfe, papel: string) {
  const uf = parte.uf.trim().toUpperCase()
  const municipio = buscarMunicipio(parte.municipio, uf)
  if (!municipio) {
    throw new Error(`Não há código do IBGE para ${parte.municipio || 'o município'} / ${uf || '?'} do ${papel}.`)
  }
  const cep = (parte.cep || municipio.cep).replace(/\D/g, '')
  if (cep.length !== 8) throw new Error(`O CEP de ${parte.municipio} está incompleto.`)
  return {
    uf,
    codigo: municipio.codigo,
    nome: municipio.nome,
    cep,
    logradouro: campoEndereco(parte.logradouro),
    bairro: campoEndereco(parte.bairro),
  }
}

function dataHoraEmissao(chave: string, iso: string): string {
  const ano = `20${chave.slice(2, 4)}`
  const mes = chave.slice(4, 6)
  const data = new Date(iso)
  if (!Number.isNaN(data.getTime())) {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Belem',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(data)
    const ler = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((parte) => parte.type === tipo)?.value ?? '00'
    if (ler('year') === ano && ler('month') === mes) {
      return `${ler('year')}-${ler('month')}-${ler('day')}T${ler('hour')}:${ler('minute')}:${ler('second')}-03:00`
    }
  }
  return `${ano}-${mes}-01T12:00:00-03:00`
}

function fone(valor: string): string {
  const digitos = valor.replace(/\D/g, '')
  return digitos.length >= 6 && digitos.length <= 14 ? `<fone>${digitos}</fone>` : ''
}

function grupoIbsCbs(codigo: string | undefined): string {
  const digitos = (codigo || '').replace(/\D/g, '')
  const classe = digitos.length === 6 && digitos.startsWith('410') ? digitos : '410014'
  return `<IBSCBS><CST>410</CST><cClassTrib>${classe}</cClassTrib></IBSCBS>`
}

function vItemTag(totalCentavos: number, descontoCentavos: number): string {
  return `<vItem>${centavos(Math.max(0, totalCentavos - descontoCentavos))}</vItem>`
}

function totaisIbsCbs(vNfCentavos: number): string {
  return `<IBSCBSTot><vBCIBSCBS>0.00</vBCIBSCBS><gIBS><gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>0.00</vIBSUF></gIBSUF><gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>0.00</vIBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gIBS><gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>0.00</vCBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gCBS></IBSCBSTot><vNFTot>${centavos(vNfCentavos)}</vNFTot>`
}

function campoEndereco(valor: string): string {
  const limpo = limparTexto(valor)
  return limpo.length >= 2 ? limpo : 'ZONA RURAL'
}

function limparTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function texto(valor: string, max: number): string {
  return escaparXml(limparTexto(valor).slice(0, max).trim())
}

/** TString da NF-e: Latin-1, 1–5000, começa e termina com caractere visível. */
function textoTString(valor: string, max: number): string {
  const limpo = valor
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/[^\u0020-\u00FF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim()
  return limpo ? escaparXml(limpo) : ''
}

function blocoInfAdic(informacoes: string, homologacao: boolean): string {
  const partes = [homologacao ? NOME_HOMOLOGACAO : '', informacoes]
  const infCpl = textoTString(partes.filter(Boolean).join(' '), 5000)
  if (!infCpl) return ''
  return `<infAdic><infCpl>${infCpl}</infCpl></infAdic>`
}

function escaparXml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function centavos(valor: number): string {
  return (valor / 100).toFixed(2)
}

