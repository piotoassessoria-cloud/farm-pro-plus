/**
 * Migra o funcionário órfão em contaId=default para a conta ativa com mais
 * movimento de frota/financeiro (ANDRE), se ainda estiver em default.
 */
import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
const CONTA_ANDRE = '74c58ba5-7f5b-4d5e-89fd-67ee9678161c'

async function main() {
  const orfaos = await p.funcionario.findMany({ where: { contaId: 'default' } })
  console.log('orfãos default:', orfaos.length)
  for (const f of orfaos) {
    // Evita conflito de unique (contaId, cpf) — CPF vazio: só 1 por conta
    const conflito = await p.funcionario.findFirst({
      where: { contaId: CONTA_ANDRE, cpf: f.cpf || '' },
      select: { id: true, nome: true },
    })
    if (conflito && conflito.id !== f.id) {
      console.log(`SKIP ${f.nome}: CPF já existe em ANDRE (${conflito.nome})`)
      continue
    }
    await p.funcionario.update({
      where: { id: f.id },
      data: { contaId: CONTA_ANDRE },
    })
    console.log(`OK migrado ${f.nome} (${f.id}) → ANDRE`)
  }
  const rest = await p.funcionario.count({ where: { contaId: 'default' } })
  console.log('default restantes:', rest)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await p.$disconnect()
  })
