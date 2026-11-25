import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()

const [
  produtores,
  props,
  nfe,
  notas,
  safras,
  ops,
  lanc,
  estoque,
  veiculos,
] = await Promise.all([
  p.produtor.findMany({ select: { id: true, nome: true, documento: true, contaId: true } }),
  p.propriedade.findMany({ select: { id: true, nome: true, contaId: true } }),
  p.nfeRecebida.count(),
  p.notaFiscal.count(),
  p.safra.findMany({ select: { id: true, nome: true, contaId: true } }),
  p.registroOperacao.count(),
  p.lancamentoFinanceiro.count(),
  p.itemEstoque.count(),
  p.veiculo.count(),
])

console.log(JSON.stringify({
  produtores,
  props,
  nfe,
  notas,
  safras,
  ops,
  lanc,
  estoque,
  veiculos,
  julio: await p.usuario.findUnique({ where: { email: 'julioflavio@gmail.com' } }),
}, null, 2))

await p.$disconnect()
