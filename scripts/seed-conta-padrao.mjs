import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

await prisma.conta.upsert({
  where: { id: 'default' },
  create: { id: 'default', nome: 'Conta principal' },
  update: {},
})

console.log('Conta default ok')
await prisma.$disconnect()
