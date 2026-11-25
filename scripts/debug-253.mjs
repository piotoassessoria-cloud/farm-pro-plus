import { PrismaClient } from '@prisma/client'
import { digitoChave, sincronizarChaveAcesso, aammBelem, documentoChave, codigoUf } from '../lib/nfe/chave.ts'
import { montarNfe } from '../lib/nfe/xml.ts'
import { buscarMunicipio } from '../lib/nfe/municipios.ts'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
if (!n) throw new Error('nota 1 nao encontrada')
const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
const prop = n.propriedadeId ? await p.propriedade.findUnique({ where: { id: n.propriedadeId } }) : null
const cli = await p.cliente.findUnique({ where: { id: n.clienteId } })

function local(valor) {
  const partes = String(valor || '').split(/[/|-]/).map((s) => s.trim()).filter(Boolean)
  if (partes.length >= 2) return { municipio: partes.slice(0, -1).join(' - '), uf: partes.at(-1) }
  return { municipio: valor || '', uf: '' }
}

const localEmit = local(prop?.municipioUf || prod.endereco)
const uf = prod.uf || localEmit.uf || 'PA'
const chaveAntes = String(n.chaveAcesso).replace(/\D/g, '')
const chave = sincronizarChaveAcesso({
  chaveAtual: chaveAntes,
  uf,
  data: n.dataEmissao,
  documento: prod.documento,
  serie: n.serie,
  numero: n.numeroNota,
  tpEmis: '1',
})

console.log('--- chave ---')
console.log({
  chaveAntes,
  chave,
  mudou: chaveAntes !== chave,
  aammData: aammBelem(n.dataEmissao),
  aammChave: chave.slice(2, 6),
  cUF: chave.slice(0, 2),
  cUF_esperado: codigoUf(uf),
  docChave: chave.slice(6, 20),
  docEmit: documentoChave(prod.documento),
  serie: chave.slice(22, 25),
  nNF: chave.slice(25, 34),
  tpEmis: chave.slice(34, 35),
  cNF: chave.slice(35, 43),
  cDV: chave.slice(43),
  dvCalc: String(digitoChave(chave.slice(0, 43))),
})

const produtos = typeof n.produtos === 'string' ? JSON.parse(n.produtos) : n.produtos
const pedido = {
  chave,
  natureza: 'Venda de producao',
  tipo: 'saida',
  dhEmi: n.dataEmissao instanceof Date ? n.dataEmissao.toISOString() : String(n.dataEmissao),
  informacoes: n.observacoes || '',
  desconto: n.desconto || 0,
  frete: n.frete || '9',
  pagamento: n.pagamento || '99',
  ambiente: 'homologacao',
  emitente: {
    nome: prod.nome,
    documento: prod.documento,
    inscricaoEstadual: n.ieEmitente || prod.inscricaoEstadual,
    logradouro: prod.endereco || 'ZONA RURAL',
    numero: prod.numero || 'SN',
    bairro: prod.bairro || 'ZONA RURAL',
    municipio: prod.municipio || localEmit.municipio,
    uf,
    cep: prod.cep || '',
    telefone: prod.telefone || '',
  },
  destinatario: {
    nome: cli?.nome || 'DEST',
    documento: cli?.documento || '00000000000191',
    inscricaoEstadual: cli?.inscricaoEstadual || 'ISENTO',
    logradouro: cli?.endereco || 'RUA',
    numero: cli?.numero || 'SN',
    bairro: cli?.bairro || 'CENTRO',
    municipio: cli?.municipio || local(cli?.municipioUf).municipio || 'Belem',
    uf: cli?.uf || local(cli?.municipioUf).uf || 'PA',
    cep: cli?.cep || '66000000',
    telefone: cli?.telefone || '',
  },
  produtos: (Array.isArray(produtos) ? produtos : []).map((item, i) => ({
    codigo: String(i + 1),
    descricao: item.descricao,
    ncm: item.ncm,
    cfop: item.cfop || '5101',
    unidade: item.unidade || 'KG',
    quantidade: item.quantidade,
    valorUnitario: item.valorUnitario,
    cst: item.cst || '41',
    aliquotaIcms: item.aliquotaIcms,
    reducaoIcms: item.reducaoIcms,
    diferimentoIcms: item.diferimentoIcms,
    aliquotaFcp: item.aliquotaFcp,
    ibsCbs: item.ibsCbs,
    icmsDesonerado: item.icmsDesonerado,
  })),
}

let xml
try {
  xml = montarNfe(pedido)
} catch (e) {
  console.error('montarNfe falhou:', e.message)
  await p.$disconnect()
  process.exit(1)
}

const id = (xml.match(/Id="NFe(\d{44})"/) || [])[1]
const cDV = (xml.match(/<cDV>(\d)<\/cDV>/) || [])[1]
const cUF = (xml.match(/<cUF>(\d{2})<\/cUF>/) || [])[1]
const cNF = (xml.match(/<cNF>(\d+)<\/cNF>/) || [])[1]
const serie = (xml.match(/<serie>(\d+)<\/serie>/) || [])[1]
const nNF = (xml.match(/<nNF>(\d+)<\/nNF>/) || [])[1]
const tpEmis = (xml.match(/<tpEmis>(\d)<\/tpEmis>/) || [])[1]
const dhEmi = (xml.match(/<dhEmi>([^<]+)<\/dhEmi>/) || [])[1]
const cpf = (xml.match(/<emit>[\s\S]*?<CPF>(\d+)<\/CPF>/) || [])[1]
const cnpj = (xml.match(/<emit>[\s\S]*?<CNPJ>(\d+)<\/CNPJ>/) || [])[1]
const ufEmit = (xml.match(/<enderEmit>[\s\S]*?<UF>([A-Z]{2})<\/UF>/) || [])[1]
const doc = cpf || cnpj
const aamm = dhEmi ? dhEmi.slice(2, 4) + dhEmi.slice(5, 7) : ''

const baseComposta =
  cUF +
  aamm +
  String(doc).padStart(14, '0').slice(-14) +
  '55' +
  String(serie).padStart(3, '0') +
  String(nNF).padStart(9, '0') +
  tpEmis +
  String(cNF).padStart(8, '0')

const dvComposto = digitoChave(baseComposta)
const chaveComposta = baseComposta + dvComposto

console.log('--- xml vs composto SEFAZ ---')
console.log({
  id,
  cDV,
  dhEmi,
  aamm_dhEmi: aamm,
  ufEmit,
  cUF_xml: cUF,
  cUF_de_UF: codigoUf(ufEmit || ''),
  doc,
  serie,
  nNF,
  tpEmis,
  cNF,
  baseComposta,
  dvComposto: String(dvComposto),
  chaveComposta,
  idEqualsComposta: id === chaveComposta,
  cDVequals: cDV === String(dvComposto),
  mun: buscarMunicipio(pedido.emitente.municipio, pedido.emitente.uf),
})

await p.$disconnect()
