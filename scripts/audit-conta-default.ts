import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()

async function main() {
  const contas = await p.conta.findMany({ select: { id: true, nome: true } })
  console.log('CONTAS', JSON.stringify(contas, null, 2))

  const tables = [
    'lancamentoFinanceiro',
    'despesaTransporte',
    'veiculo',
    'motorista',
    'funcionario',
    'itemEstoque',
    'safra',
    'viagemFrete',
    'notaFiscal',
  ] as const

  for (const t of tables) {
    const n = await (p as any)[t].count({ where: { contaId: 'default' } })
    const total = await (p as any)[t].count()
    console.log(`${t}: default=${n} total=${total}`)
  }

  const fin = await p.lancamentoFinanceiro.findMany({
    where: { contaId: 'default' },
    select: { id: true, descricao: true, origemTipo: true, categoria: true, valor: true },
    take: 20,
    orderBy: { updatedAt: 'desc' },
  })
  console.log('FIN_SAMPLE', JSON.stringify(fin, null, 2))

  // Conta principal candidata: a que mais tem notas/veículos fora de default
  const porConta = await p.lancamentoFinanceiro.groupBy({
    by: ['contaId'],
    _count: { _all: true },
  })
  console.log('FIN_BY_CONTA', JSON.stringify(porConta, null, 2))
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await p.$disconnect()
  })
