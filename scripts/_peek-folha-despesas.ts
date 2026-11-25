import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
async function main() {
  const d = await p.despesaTransporte.findMany({
    where: { categoria: { in: ['FOLHA', 'COMISSOES', 'ADIANTAMENTO_VALE', 'DIARIA_VIAGEM'] } },
    select: {
      id: true,
      categoria: true,
      detalheDespesa: true,
      valor: true,
      motoristaId: true,
      motoristaNome: true,
      veiculoPlaca: true,
      contaId: true,
      fechado: true,
      data: true,
    },
    take: 25,
    orderBy: { data: 'desc' },
  })
  console.log(JSON.stringify(d, null, 2))
  const c = await p.itemFolhaMotorista.count()
  console.log('itens folha', c)
  const m = await p.motorista.findMany({
    select: { id: true, nome: true, cpf: true, funcionarioId: true, contaId: true },
    take: 20,
  })
  console.log('motoristas', JSON.stringify(m, null, 2))
}
main()
  .catch(console.error)
  .finally(() => p.$disconnect())
