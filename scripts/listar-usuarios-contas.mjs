import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()

const users = await p.usuario.findMany({
  select: { id: true, nome: true, email: true, funcao: true, contaId: true, ativo: true },
  orderBy: { nome: 'asc' },
})
const contas = await p.conta.findMany({ orderBy: { nome: 'asc' } })

const resumo = []
for (const c of contas) {
  const [produtores, propriedades, clientes, produtos, notas] = await Promise.all([
    p.produtor.count({ where: { contaId: c.id } }),
    p.propriedade.count({ where: { contaId: c.id } }),
    p.cliente.count({ where: { contaId: c.id } }),
    p.produto.count({ where: { contaId: c.id } }),
    p.notaFiscal.count({ where: { contaId: c.id } }),
  ])
  resumo.push({ contaId: c.id, nome: c.nome, produtores, propriedades, clientes, produtos, notas })
}

// default conta may have id "default"
const defaultCounts = {
  produtores: await p.produtor.count({ where: { contaId: 'default' } }),
  propriedades: await p.propriedade.count({ where: { contaId: 'default' } }),
  clientes: await p.cliente.count({ where: { contaId: 'default' } }),
  produtos: await p.produto.count({ where: { contaId: 'default' } }),
  notas: await p.notaFiscal.count({ where: { contaId: 'default' } }),
}

console.log(JSON.stringify({ users, contas, resumo, defaultCounts }, null, 2))
await p.$disconnect()
