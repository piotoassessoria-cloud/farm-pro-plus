import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
async function main() {
  const d = await p.despesaTransporte.findMany({
    where: {
      OR: [
        { detalheDespesa: { contains: 'LUIS' } },
        { detalheDespesa: { contains: 'HONOR' } },
        { detalheDespesa: { contains: 'GESTAO' } },
        { detalheDespesa: { contains: 'SISTEMA' } },
      ],
    },
    select: {
      id: true,
      categoria: true,
      detalheDespesa: true,
      valor: true,
      motoristaId: true,
      motoristaNome: true,
      contaId: true,
    },
  })
  console.log('despesas', JSON.stringify(d, null, 2))
  const i = await p.itemFolhaMotorista.findMany({
    where: {
      OR: [
        { descricao: { contains: 'LUIS' } },
        { descricao: { contains: 'HONOR' } },
        { descricao: { contains: 'GESTAO' } },
        { descricao: { contains: 'SISTEMA' } },
      ],
    },
  })
  console.log('itens', JSON.stringify(i, null, 2))
}
main()
  .catch(console.error)
  .finally(() => p.$disconnect())
