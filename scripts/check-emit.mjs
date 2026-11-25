import { PrismaClient } from '@prisma/client'
import { buscarMunicipio } from '../lib/nfe/municipios.ts'

const p = new PrismaClient()
const n = await p.notaFiscal.findFirst({ orderBy: { updatedAt: 'desc' } })
const prod = await p.produtor.findUnique({ where: { id: n.produtorId } })
const prop = n.propriedadeId ? await p.propriedade.findUnique({ where: { id: n.propriedadeId } }) : null
const mun = buscarMunicipio(prod.municipio || '', prod.uf || 'PA')
const munProp = prop ? (() => {
  const partes = String(prop.municipioUf || '').split(/[/|-]/).map((s) => s.trim()).filter(Boolean)
  const uf = partes.at(-1) || ''
  const nome = partes.length >= 2 ? partes.slice(0, -1).join(' - ') : prop.municipioUf
  return { raw: prop.municipioUf, mun: buscarMunicipio(nome, uf), uf, nome }
})() : null

console.log({
  produtor: {
    nome: prod.nome,
    doc: prod.documento,
    uf: prod.uf,
    municipio: prod.municipio,
    cep: prod.cep,
    endereco: prod.endereco,
    munIbge: mun,
  },
  propriedade: prop && {
    nome: prop.nome,
    municipioUf: prop.municipioUf,
    mun: munProp,
  },
  chave: n.chaveAcesso,
  cUF: String(n.chaveAcesso).replace(/\D/g, '').slice(0, 2),
  cMunUF: mun?.codigo?.slice(0, 2),
})
await p.$disconnect()
