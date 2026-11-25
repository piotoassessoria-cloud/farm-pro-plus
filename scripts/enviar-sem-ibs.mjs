import { PrismaClient } from '@prisma/client'
import { sincronizarChaveAcesso, montarChaveAcesso, digitoChave } from '../lib/nfe/chave.ts'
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
const uf = (prod.uf || localEmit.uf || 'PA').toUpperCase().slice(0, 2)
const produtos = Array.isArray(payload.produtos) ? payload.produtos : []

// nova chave com cNF fresco
const chave = montarChaveAcesso({
  uf,
  data: n.dataEmissao || payload.dataEmissao,
  documento: prod.documento,
  serie: n.serie,
  numero: n.numeroNota,
  codigo: String(Math.floor(Math.random() * 99_999_999) + 1).padStart(8, '0'),
  tpEmis: '1',
})

const pedido = {
  chave,
  natureza: 'Venda de producao do estabelecimento',
  tipo: 'saida',
  dhEmi: n.dataEmissao || payload.dataEmissao,
  informacoes: 'TESTE SEM IBS',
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

let xml = montarNfe(pedido)
// remove IBS/CBS groups and vItem/vNFTot for isolation
xml = xml
  .replace(/<IBSCBS>[\s\S]*?<\/IBSCBS>/g, '')
  .replace(/<IBSCBSTot>[\s\S]*?<\/IBSCBSTot>/g, '')
  .replace(/<vNFTot>[\s\S]*?<\/vNFTot>/g, '')
  .replace(/<vItem>[\s\S]*?<\/vItem>/g, '')

const id = xml.match(/Id="NFe(\d{44})"/)[1]
const emitCpf = xml.match(/<emit>[\s\S]*?<CPF>(\d+)<\/CPF>/)[1]
const dhEmi = xml.match(/<dhEmi>([^<]+)<\/dhEmi>/)[1]
const cUF = xml.match(/<cUF>(\d+)<\/cUF>/)[1]
const cNF = xml.match(/<cNF>(\d+)<\/cNF>/)[1]
const serie = xml.match(/<serie>(\d+)<\/serie>/)[1]
const nNF = xml.match(/<nNF>(\d+)<\/nNF>/)[1]
const tpEmis = xml.match(/<tpEmis>(\d)<\/tpEmis>/)[1]
const cDV = xml.match(/<cDV>(\d)<\/cDV>/)[1]
const aamm = `${dhEmi.slice(2, 4)}${dhEmi.slice(5, 7)}`
const base = `${cUF}${aamm}${emitCpf.padStart(14, '0')}55${serie.padStart(3, '0')}${nNF.padStart(9, '0')}${tpEmis}${cNF.padStart(8, '0')}`
console.log({
  chave: id,
  emitCpf,
  dhEmi,
  aamm,
  base,
  dv: digitoChave(base),
  cDV,
  ok: id === base + digitoChave(base),
  hasIbs: xml.includes('IBSCBS'),
})

const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const assinado = assinarNfe(xml, cert.chavePem, cert.certificadoPem)
writeFileSync('scripts/nfe-sem-ibs.xml', assinado)
const retorno = await enviarLote(assinado, cert.chavePem, cert.cadeiaPem)
console.log(retorno)
await p.$disconnect()
