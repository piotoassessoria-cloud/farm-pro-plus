import { PrismaClient } from '@prisma/client'
import { digitoChave, serieDoEmitente, sincronizarChaveAcesso } from '../lib/nfe/chave.ts'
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
const serie = serieDoEmitente(prod.documento, 920)
const produtos = Array.isArray(payload.produtos) ? payload.produtos : []
const chave = sincronizarChaveAcesso({
  chaveAtual: '',
  uf,
  data: n.dataEmissao || payload.dataEmissao,
  documento: prod.documento,
  serie,
  numero: n.numeroNota,
  tpEmis: '1',
})

console.log({ serie, chave, dv: chave.slice(43), ok: digitoChave(chave.slice(0, 43)) === Number(chave.slice(43)) })

const pedido = {
  chave,
  natureza: 'Venda de producao do estabelecimento',
  tipo: 'saida',
  dhEmi: n.dataEmissao || payload.dataEmissao,
  informacoes: 'TESTE SERIE 920',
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
    diferimentoIcms: item.diferimentoIcms,
    classificacaoIbs: item.ibsCbs || '410014',
    icmsDesonerado: item.icmsDesonerado,
  })),
}

const xml = montarNfe(pedido)
const serieXml = xml.match(/<serie>(\d+)<\/serie>/)[1]
const id = xml.match(/Id="NFe(\d{44})"/)[1]
console.log({ serieXml, id, idSerie: id.slice(22, 25) })

const cert = abrirCertificado(prod.certificadoPfx, prod.certificadoSenha)
const assinado = assinarNfe(xml, cert.chavePem, cert.certificadoPem)
writeFileSync('scripts/nfe-serie920.xml', assinado)
const retorno = await enviarLote(assinado, cert.chavePem, cert.cadeiaPem)
console.log(retorno)

if (retorno.autorizado || retorno.cStat !== '253') {
  payload.serie = serie
  payload.chaveAcesso = id
  payload.cStat = retorno.cStat
  payload.motivoSefaz = retorno.xMotivo
  if (retorno.autorizado) {
    payload.status = 'AUTORIZADA'
    payload.protocolo = retorno.protocolo
    payload.dhAutorizacao = retorno.dhRecbto
    payload.xmlAutorizado = retorno.xml
  }
  await p.notaFiscal.update({
    where: { id: n.id },
    data: {
      serie,
      chaveAcesso: id,
      status: payload.status || n.status,
      payload: JSON.stringify(payload),
    },
  })
}

await p.$disconnect()
