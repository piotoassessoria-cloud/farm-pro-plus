import { PrismaClient } from '@prisma/client'
import { digitoChave, sincronizarChaveAcesso } from '../lib/nfe/chave.ts'
import { montarNfe } from '../lib/nfe/xml.ts'
import { assinarNfe } from '../lib/nfe/assinar.ts'
import { abrirCertificado } from '../lib/nfe/certificado.ts'
import { enviarLote } from '../lib/nfe/sefaz.ts'
import { writeFileSync } from 'node:fs'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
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
const uf = 'PA'
const produtos = Array.isArray(payload.produtos) ? payload.produtos : []
const chave = sincronizarChaveAcesso({
  chaveAtual: '',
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
  informacoes: 'DUMP LEFT',
  desconto: 0,
  frete: '9',
  pagamento: '99',
  ambiente: 'homologacao',
  emitente: {
    nome: prod.nome,
    documento: prod.documento.replace(/\D/g, ''),
    inscricaoEstadual: payload.ieEmitente || prod.inscricaoEstadual,
    logradouro: 'FAZENDA VALE VERDE',
    numero: 'SN',
    bairro: 'ZONA RURAL',
    municipio: prod.municipio || localEmit.municipio || 'Sao Felix do Xingu',
    uf: 'PA',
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
    diferimentoIcms: item.diferimentoIcms,
    classificacaoIbs: '410014',
  })),
}

let xml = montarNfe(pedido)
xml = xml
  .replace(/<IBSCBS>[\s\S]*?<\/IBSCBS>/g, '')
  .replace(/<IBSCBSTot>[\s\S]*?<\/IBSCBSTot>/g, '')
  .replace(/<vNFTot>[\s\S]*?<\/vNFTot>/g, '')
  .replace(/<vItem>[\s\S]*?<\/vItem>/g, '')

const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const assinado = assinarNfe(xml, cert.chavePem, cert.certificadoPem)
writeFileSync('scripts/nfe-left-dump.xml', assinado)

function tag(name) {
  return (assinado.match(new RegExp(`<${name}>([^<]*)</${name}>`)) || [])[1]
}
const id = assinado.match(/Id="NFe(\d{44})"/)[1]
const emit = assinado.match(/<emit>[\s\S]*?<\/emit>/)[0]
const cpf = emit.match(/<CPF>(\d+)<\/CPF>/)[1]
const parts = {
  id,
  cUF: tag('cUF'),
  cNF: tag('cNF'),
  serie: tag('serie'),
  nNF: tag('nNF'),
  dhEmi: tag('dhEmi'),
  tpEmis: tag('tpEmis'),
  cDV: tag('cDV'),
  mod: tag('mod'),
  cpf,
}
const aamm = `${parts.dhEmi.slice(2, 4)}${parts.dhEmi.slice(5, 7)}`
const composed = `${parts.cUF}${aamm}${cpf.padStart(14, '0')}${parts.mod}${parts.serie.padStart(3, '0')}${parts.nNF.padStart(9, '0')}${parts.tpEmis}${parts.cNF.padStart(8, '0')}`
const dv = digitoChave(composed)

// ASCII-48 explicit
let soma = 0
let peso = 2
for (let i = composed.length - 1; i >= 0; i -= 1) {
  const valor = composed.charCodeAt(i) - 48
  soma += valor * peso
  peso = peso === 9 ? 2 : peso + 1
}
const resto = soma % 11
const dvAscii = resto === 0 || resto === 1 ? 0 : 11 - resto

console.log({
  parts,
  aamm,
  composed,
  id43: id.slice(0, 43),
  idMatchComposed: id.slice(0, 43) === composed,
  dv,
  dvAscii,
  cDV: parts.cDV,
  id44: id.slice(43),
  sefazWould502: id !== composed + String(dv),
  sefazWould253: String(dv) !== parts.cDV,
})

const retorno = await enviarLote(assinado, cert.chavePem, cert.cadeiaPem)
console.log(retorno)
await p.$disconnect()
