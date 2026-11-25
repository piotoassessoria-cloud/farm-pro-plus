import { PrismaClient } from '@prisma/client'
import { writeFileSync } from 'node:fs'
import { sincronizarChaveAcesso, digitoChave } from '../lib/nfe/chave.ts'
import { montarNfe } from '../lib/nfe/xml.ts'
import { assinarNfe } from '../lib/nfe/assinar.ts'
import { abrirCertificado } from '../lib/nfe/certificado.ts'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ where: { numeroNota: 1 }, orderBy: { updatedAt: 'desc' } })
const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
const prop = n.propriedadeId ? await p.propriedade.findUnique({ where: { id: n.propriedadeId } }) : null
const cli = await p.cliente.findUnique({ where: { id: n.clienteId } })

function local(valor) {
  const partes = String(valor || '').split(/[/|-]/).map((s) => s.trim()).filter(Boolean)
  if (partes.length >= 2) return { municipio: partes.slice(0, -1).join(' - '), uf: partes.at(-1) }
  return { municipio: valor || '', uf: '' }
}

if (!prod?.certificadoPfx || !prod.certificadoSenha) {
  console.log('Sem certificado A1 no produtor')
  await p.$disconnect()
  process.exit(0)
}

const localEmit = local(prop?.municipioUf || prod.endereco)
const uf = prod.uf || localEmit.uf || 'PA'
const chave = sincronizarChaveAcesso({
  chaveAtual: String(n.chaveAcesso),
  uf,
  data: n.dataEmissao,
  documento: prod.documento,
  serie: n.serie,
  numero: n.numeroNota,
  tpEmis: '1',
})

const produtos = typeof n.produtos === 'string' ? JSON.parse(n.produtos) : n.produtos
const pedido = {
  chave,
  natureza: 'Venda de producao do estabelecimento',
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
    municipio: cli?.municipio || local(cli?.municipioUf).municipio || 'Belem',
    uf: cli?.uf || local(cli?.municipioUf).uf || 'PA',
    cep: cli?.cep || '66010000',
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

const xml = montarNfe(pedido)
const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const assinado = assinarNfe(xml, cert.chavePem, cert.certificadoPem)

const ids = [...assinado.matchAll(/Id="NFe(\d{44})"/g)].map((m) => m[1])
const cdvs = [...assinado.matchAll(/<cDV>(\d)<\/cDV>/g)].map((m) => m[1])
const uri = (assinado.match(/URI="#NFe(\d{44})"/) || [])[1]

console.log({
  ids,
  cdvs,
  uri,
  uriMatchId: uri === ids[0],
  dvOk: ids[0] && ids[0].slice(43) === String(digitoChave(ids[0].slice(0, 43))),
  infNFeOpen: (assinado.match(/<infNFe[^>]*>/) || [])[0],
  hasSignature: assinado.includes('<Signature'),
})

writeFileSync('scripts/nfe-assinada-debug.xml', assinado, 'utf8')
console.log('XML salvo em scripts/nfe-assinada-debug.xml')
await p.$disconnect()
