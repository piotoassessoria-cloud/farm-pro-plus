import { ACERVO_CFOPS } from '@/lib/acervo-agricola'
import type { DanfeDados, DanfeParte, DanfeProduto } from '@/lib/danfe-pdf'
import { descricaoComSerieParaDanfe } from '@/lib/nfe/inf-ad-prod'
import type { Produto } from '@/components/nota-fiscal/types'

export type DadosXmlNfe = {
  chave: string
  serie: number
  numero: number
  dhEmi: string
  natureza: string
  tipo: 'entrada' | 'saida'
  emitente: DanfeParte
  destinatario: DanfeParte
  produtos: DanfeProduto[]
  produtosCadastro: Produto[]
  desconto: number
  totalProdutos: number
  totalNota: number
  baseIcms: number
  valorIcms: number
  protocolo?: string
  frete: string
  placa: string
  ufPlaca: string
  volumes: string
  especie: string
  pesoBruto: string
  pesoLiquido: string
  informacoes: string
}

/** procNFe / NFe completa — não confundir com resNFe (resumo DistDFe). */
export function xmlNfeCompleto(payload: string | null | undefined) {
  const xml = String(payload || '')
  if (!xml.trim()) return false
  return /<(?:\w+:)?nfeProc\b/i.test(xml) || /<(?:\w+:)?NFe\b/i.test(xml)
}

export function lerDadosXmlNfe(xml: string): DadosXmlNfe | null {
  if (!xml.trim()) return null
  const ide = bloco(xml, 'ide')
  const emit = bloco(xml, 'emit')
  const dest = bloco(xml, 'dest')
  const total = bloco(xml, 'ICMSTot')
  const transp = bloco(xml, 'transp')
  const chave = (xml.match(/\bId="NFe(\d{44})"/) || [])[1] || texto(xml, 'chNFe').replace(/\D/g, '')
  if (chave.length !== 44) return null

  const produtosXml = [...xml.matchAll(/<(?:\w+:)?det\b[^>]*>([\s\S]*?)<\/(?:\w+:)?det>/g)].map((item) => item[1] || '')
  const produtos: DanfeProduto[] = []
  const produtosCadastro: Produto[] = []
  produtosXml.forEach((det, indice) => {
    const prod = bloco(det, 'prod')
    const imposto = bloco(det, 'imposto')
    const quantidade = Number(texto(prod, 'qCom')) || 0
    const valorUnitario = Number(texto(prod, 'vUnCom')) || 0
    const valorTotal = Number(texto(prod, 'vProd')) || quantidade * valorUnitario
    const cfop = texto(prod, 'CFOP')
    const cst = texto(imposto, 'CST') || texto(imposto, 'CSOSN') || ''
    const xProd = texto(prod, 'xProd') || 'Produto'
    const infAdProd = texto(det, 'infAdProd')
    const item: DanfeProduto = {
      codigo: texto(prod, 'cProd') || String(indice + 1),
      descricao: descricaoComSerieParaDanfe(xProd, null, infAdProd || null),
      ncm: texto(prod, 'NCM'),
      cst,
      cfop,
      unidade: texto(prod, 'uCom') || 'UN',
      quantidade,
      valorUnitario,
      valorTotal,
      baseIcms: Number(texto(imposto, 'vBC')) || 0,
      valorIcms: Number(texto(imposto, 'vICMS')) || 0,
      aliquotaIcms: Number(texto(imposto, 'pICMS')) || 0,
    }
    produtos.push(item)
    produtosCadastro.push({
      id: `xml-item-${indice + 1}`,
      descricao: item.descricao,
      ncm: item.ncm,
      unidade: item.unidade,
      quantidade: item.quantidade,
      valorUnitario: item.valorUnitario,
      cfop: item.cfop,
      cst: item.cst,
      aliquotaIcms: item.aliquotaIcms,
      ativo: true,
    })
  })

  const vol = bloco(transp, 'vol')
  const veiculo = bloco(transp, 'veicTransp')
  return {
    chave,
    serie: Number(texto(ide, 'serie')) || Number(chave.slice(22, 25)) || 1,
    numero: Number(texto(ide, 'nNF')) || Number(chave.slice(25, 34)) || 0,
    dhEmi: texto(ide, 'dhEmi'),
    natureza: texto(ide, 'natOp'),
    tipo: texto(ide, 'tpNF') === '0' ? 'entrada' : 'saida',
    emitente: parteXml(emit),
    destinatario: parteXml(dest),
    produtos,
    produtosCadastro,
    desconto: Number(texto(total, 'vDesc')) || 0,
    totalProdutos: Number(texto(total, 'vProd')) || produtos.reduce((soma, item) => soma + item.valorTotal, 0),
    totalNota: Number(texto(total, 'vNF')) || 0,
    baseIcms: Number(texto(total, 'vBC')) || 0,
    valorIcms: Number(texto(total, 'vICMS')) || 0,
    protocolo: texto(bloco(xml, 'infProt'), 'nProt') || undefined,
    frete: texto(transp, 'modFrete') || '9',
    placa: texto(veiculo, 'placa'),
    ufPlaca: texto(veiculo, 'UF'),
    volumes: texto(vol, 'qVol'),
    especie: texto(vol, 'esp'),
    pesoBruto: texto(vol, 'pesoB'),
    pesoLiquido: texto(vol, 'pesoL'),
    informacoes: texto(xml, 'infCpl'),
  }
}

const FRETE_XML: Record<string, string> = {
  '0': '0-Emitente',
  '1': '1-Destinatario',
  '2': '2-Terceiros',
  '3': '3-Proprio por conta do Rem',
  '4': '4-Proprio por conta do Dest',
  '9': '9-Sem frete',
}

export function danfeDeXmlNfe(xml: string): DanfeDados | null {
  const dados = lerDadosXmlNfe(xml)
  if (!dados) return null
  const transp = bloco(xml, 'transp')
  const transporta = bloco(transp, 'transporta')
  const total = bloco(xml, 'ICMSTot')
  const prot = bloco(xml, 'infProt')
  const dhRecbto = texto(prot, 'dhRecbto')
  const protocolo = dados.protocolo
    ? [dados.protocolo, dhRecbto ? formatarDh(dhRecbto) : ''].filter(Boolean).join(' - ')
    : undefined
  return {
    numero: dados.numero,
    serie: dados.serie,
    chave: dados.chave,
    dataEmissao: dados.dhEmi ? new Date(dados.dhEmi) : new Date(),
    tipo: dados.tipo,
    natureza: rotuloNatOp(dados.natureza),
    emitente: dados.emitente,
    destinatario: dados.destinatario,
    produtos: dados.produtos,
    desconto: dados.desconto,
    totalProdutos: dados.totalProdutos,
    totalNota: dados.totalNota,
    baseIcms: dados.baseIcms,
    valorIcms: dados.valorIcms,
    baseIcmsSt: Number(texto(total, 'vBCST')) || 0,
    valorIcmsSt: Number(texto(total, 'vST')) || 0,
    valorFrete: Number(texto(total, 'vFrete')) || 0,
    valorSeguro: Number(texto(total, 'vSeg')) || 0,
    outrasDespesas: Number(texto(total, 'vOutro')) || 0,
    valorIpi: Number(texto(total, 'vIPI')) || 0,
    transporte: FRETE_XML[dados.frete] || dados.frete,
    transportador: {
      nome: texto(transporta, 'xNome'),
      documento: texto(transporta, 'CNPJ') || texto(transporta, 'CPF'),
      endereco: texto(transporta, 'xEnder'),
      municipio: texto(transporta, 'xMun'),
      uf: texto(transporta, 'UF'),
      inscricaoEstadual: texto(transporta, 'IE'),
      placa: dados.placa,
      ufPlaca: dados.ufPlaca,
    },
    quantidadeVolumes: dados.volumes,
    especie: dados.especie,
    pesoBruto: formatarPesoXml(dados.pesoBruto),
    pesoLiquido: formatarPesoXml(dados.pesoLiquido),
    informacoes: dados.informacoes ? `Inf. Contribuinte: ${dados.informacoes}` : '',
    protocolo,
    homologacao: false,
  }
}

function formatarDh(iso: string): string {
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return iso
  const dia = data.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
  const hora = data.toLocaleTimeString('pt-BR', { timeZone: 'America/Belem', hour12: false })
  return `${dia} ${hora}`
}

function formatarPesoXml(valor: string): string {
  const limpo = String(valor || '').trim()
  if (!limpo) return ''
  const n = limpo.includes(',')
    ? Number(limpo.replace(/\./g, '').replace(',', '.'))
    : Number(limpo)
  if (!Number.isFinite(n)) return limpo
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
}

function parteXml(blocoXml: string): DanfeParte {
  const ender = bloco(blocoXml, 'enderEmit') || bloco(blocoXml, 'enderDest')
  return {
    nome: texto(blocoXml, 'xNome'),
    documento: texto(blocoXml, 'CNPJ') || texto(blocoXml, 'CPF'),
    inscricaoEstadual: texto(blocoXml, 'IE'),
    endereco: [texto(ender, 'xLgr'), texto(ender, 'nro')].filter(Boolean).join(', '),
    bairro: texto(ender, 'xBairro'),
    municipio: texto(ender, 'xMun'),
    uf: texto(ender, 'UF'),
    cep: texto(ender, 'CEP'),
    telefone: texto(ender, 'fone'),
  }
}

function rotuloNatOp(natureza: string | undefined) {
  const bruto = String(natureza || '').trim()
  if (!bruto) return 'Nota fiscal'
  const codigo = bruto.replace(/\D/g, '')
  if (codigo.length === 4 && bruto === codigo) {
    return ACERVO_CFOPS.find((item) => item.codigo === codigo)?.descricao || bruto
  }
  return bruto
}

function textos(xml: string, nome: string): string[] {
  return [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nome}[^>]*>([^<]*)</(?:\\w+:)?${nome}>`, 'g'))].map((item) =>
    item[1] ? decode(item[1].trim()) : '',
  )
}

function texto(xml: string, nome: string): string {
  return textos(xml, nome)[0] ?? ''
}

function bloco(xml: string, nome: string): string {
  return xml.match(new RegExp(`<(?:\\w+:)?${nome}\\b[\\s\\S]*?</(?:\\w+:)?${nome}>`))?.[0] ?? ''
}

function decode(valor: string): string {
  return valor
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}
