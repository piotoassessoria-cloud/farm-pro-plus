const { PrismaClient } = require('@prisma/client')
const fs = require('fs')
const path = require('path')

async function main() {
  const root = process.cwd()
  const dest = process.argv[2]
  if (!dest) throw new Error('destino ausente')
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  const alvo = dest.replace(/\\/g, '/').replace(/'/g, "''")
  const p = new PrismaClient()
  try {
    await p.$executeRawUnsafe(`VACUUM INTO '${alvo}'`)
  } finally {
    await p.$disconnect()
  }
  if (!fs.existsSync(dest)) throw new Error('snapshot nao criado')
  console.log('ok', dest)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
