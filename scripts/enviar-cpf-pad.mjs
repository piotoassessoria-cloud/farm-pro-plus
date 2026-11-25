import { PrismaClient } from '@prisma/client'
import { digitoChave } from '../lib/nfe/chave.ts'
import { montarNfe } from '../lib/nfe/xml.ts'
import { assinarNfe } from '../lib/nfe/assinar.ts'
import { abrirCertificado } from '../lib/nfe/certificado.ts'
import { enviarLote } from '../lib/nfe/sefaz.ts'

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
const uf = '15'
const cpf = prod.documento.replace(/\D/g, '')
const aamm = '2611'
const serie = '001'
const nNF = String(n.numeroNota).padStart(9, '0')
const tpEmis = '1'
const cNF = String(Math.floor(Math.random() * 99_999_999) + 1).padStart(8, '0')
const modos = {
  left: cpf.padStart(14, '0'),
  right: (cpf + '000').slice(0, 14),
  ccc: '00001602575142',
}

const modo = process.argv[2] || 'right'
const doc = modos[modo] || modos.right
const base = `${uf}${aamm}${doc}55${serie}${nNF}${tpEmis}${cNF}`
const chave = `${base}${digitoChave(base)}`
console.log({ modo, doc, chave, dv: digitoChave(base) })

const produtos = Array.isArray(payload.produtos) ? payload.produtos : []
const pedido = {
  chave,
  natureza: 'Venda de producao do estabelecimento',
  tipo: 'saida',
  dhEmi: n.dataEmissao || payload.dataEmissao,
  informacoes: `TESTE PAD ${modo}`,
  desconto: 0,
  frete: '9',
  pagamento: '99',
  ambiente: 'homologacao',
  emitente: {
    nome: prod.nome,
    documento: prod.documento,
    inscricaoEstadual: payload.ieEmitente || prod.inscricaoEstadual,
    logradouro: prod.endereco || 'ZONA RURAL',
    numero: prod.numero || 'SN',
    bairro: prod.bairro || 'ZONA RURAL',
    municipio: prod.municipio || localEmit.municipio,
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
    classificacaoIbs: item.ibsCbs || '410014',
  })),
}

// montarNfe will RE-sync chave with left-pad — bypass by patching after
let xml = montarNfe(pedido)
// force Id/cDV/cNF from our experimental chave (montar may have left-padded)
xml = xml
  .replace(/Id="NFe\d{44}"/, `Id="NFe${chave}"`)
  .replace(/<cNF>\d+<\/cNF>/, `<cNF>${cNF}</cNF>`)
  .replace(/<cDV>\d<\/cDV>/, `<cDV>${chave.slice(43)}</cDV>`)
  .replace(/<IBSCBS>[\s\S]*?<\/IBSCBS>/g, '')
  .replace(/<IBSCBSTot>[\s\S]*?<\/IBSCBSTot>/g, '')
  .replace(/<vNFTot>[\s\S]*?<\/vNFTot>/g, '')
  .replace(/<vItem>[\s\S]*?<\/vItem>/g, '')

const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const assinado = assinarNfe(xml, cert.chavePem, cert.certificadoPem)
const retorno = await enviarLote(assinado, cert.chavePem, cert.cadeiaPem)
console.log(retorno)
await p.$disconnect()
