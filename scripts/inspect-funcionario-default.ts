import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()

async function main() {
  const rows = await p.funcionario.findMany()
  console.log(JSON.stringify(rows, null, 2))
}

main()
  .finally(async () => {
    await p.$disconnect()
  })
