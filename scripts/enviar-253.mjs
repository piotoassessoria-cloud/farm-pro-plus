import { PrismaClient } from '@prisma/client'
import { digitoChave, sincronizarChaveAcesso } from '../lib/nfe/chave.ts'
import { montarNfe } from '../lib/nfe/xml.ts'
import { assinarNfe } from '../lib/nfe/assinar.ts'
import { abrirCertificado } from '../lib/nfe/certificado.ts'
import { enviarLote } from '../lib/nfe/sefaz.ts'
import { writeFileSync } from 'node:fs'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
if (!n) throw new Error('Nota 1 não encontrada')
const payload = JSON.parse(n.payload || '{}')
const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
const prop = n.propriedadeId ? await p.propriedade.findUnique({ where: { id: n.propriedadeId } }) : null
const cli = await p.cliente.findUnique({ where: { id: n.clienteId } })

function local(valor) {
  const partes = String(valor || '').split(/[/|-]/).map((s) => s.trim()).filter(Boolean)
  if (partes.length >= 2) return { municipio: partes.slice(0, -1).join(' - '), uf: partes.at(-1) }
  return { municipio: valor || '', uf: '' }
}

const localEmit = local(prop?.municipioUf || prod.endereco)
const localDest = local(cli?.municipioUf)
const uf = (prod.uf || localEmit.uf || 'PA').toUpperCase().slice(0, 2)
const produtos = Array.isArray(payload.produtos) ? payload.produtos : []
const chave = sincronizarChaveAcesso({
  chaveAtual: String(n.chaveAcesso || payload.chaveAcesso),
  uf,
  data: n.dataEmissao || payload.dataEmissao,
  documento: prod.documento,
  serie: n.serie,
  numero: n.numeroNota,
  tpEmis: '1',
})

const pedido = {
  chave,
  natureza: 'Venda de producao do estabelecimento',
  tipo: 'saida',
  dhEmi: n.dataEmissao || payload.dataEmissao,
  informacoes: payload.observacoes || 'TESTE',
  desconto: payload.desconto || 0,
  frete: payload.frete || '9',
  pagamento: payload.pagamento || '99',
  ambiente: 'homologacao',
  emitente: {
    nome: prod.nome,
    documento: prod.documento,
    inscricaoEstadual: payload.ieEmitente || prod.inscricaoEstadual,
    logradouro: prod.endereco || 'ZONA RURAL',
    numero: prod.numero || 'SN',
    bairro: prod.bairro || 'ZONA RURAL',
    municipio: prod.municipio || localEmit.municipio,
    uf,
    cep: prod.cep || '68380000',
    telefone: prod.telefone || '',
  },
  destinatario: {
    nome: cli?.nome || 'DEST',
    documento: cli?.documento || '00000000000191',
    inscricaoEstadual: cli?.inscricaoEstadual || '',
    logradouro: cli?.endereco || 'RUA TESTE',
    numero: cli?.numero || 'SN',
    bairro: cli?.bairro || 'CENTRO',
    municipio: cli?.municipio || localDest.municipio || 'Belem',
    uf: (cli?.uf || localDest.uf || 'PA').toUpperCase().slice(0, 2),
    cep: cli?.cep || '66010000',
    telefone: cli?.telefone || '',
  },
  produtos: produtos.map((item, i) => ({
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
    classificacaoIbs: item.ibsCbs || '410014',
    icmsDesonerado: item.icmsDesonerado,
  })),
}

const xml = montarNfe(pedido)
const id = (xml.match(/Id="NFe(\d{44})"/) || [])[1]
const cUF = (xml.match(/<cUF>(\d+)<\/cUF>/) || [])[1]
const cNF = (xml.match(/<cNF>(\d+)<\/cNF>/) || [])[1]
const serie = (xml.match(/<serie>(\d+)<\/serie>/) || [])[1]
const nNF = (xml.match(/<nNF>(\d+)<\/nNF>/) || [])[1]
const tpEmis = (xml.match(/<tpEmis>(\d)<\/tpEmis>/) || [])[1]
const cDV = (xml.match(/<cDV>(\d)<\/cDV>/) || [])[1]
const dhEmi = (xml.match(/<dhEmi>([^<]+)<\/dhEmi>/) || [])[1]
const cpf = (xml.match(/<emit>[\s\S]*?<CPF>(\d+)<\/CPF>/) || [])[1]
const cnpj = (xml.match(/<emit>[\s\S]*?<CNPJ>(\d+)<\/CNPJ>/) || [])[1]
const doc = (cnpj || cpf || '').padStart(14, '0')
const aamm = `${dhEmi.slice(2, 4)}${dhEmi.slice(5, 7)}`
const base = `${cUF}${aamm}${doc}55${serie.padStart(3, '0')}${nNF.padStart(9, '0')}${tpEmis}${cNF.padStart(8, '0')}`
const dvCalc = digitoChave(base)
const dets = (xml.match(/<det /g) || []).length

console.log({
  chave,
  id,
  dets,
  dhEmi,
  aamm,
  doc,
  base,
  cDV,
  dvCalc,
  idMatch: id === `${base}${dvCalc}`,
  cDvMatch: String(cDV) === String(dvCalc),
  totalSnippet: (xml.match(/<total>[\s\S]*?<\/total>/) || [])[0],
  ibsItem: (xml.match(/<IBSCBS>[\s\S]*?<\/IBSCBS>/) || [])[0],
})

const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const assinado = assinarNfe(xml, cert.chavePem, cert.certificadoPem)
writeFileSync('scripts/nfe-assinada-debug.xml', assinado)
const retorno = await enviarLote(assinado, cert.chavePem, cert.cadeiaPem)
console.log(retorno)
await p.$disconnect()
