import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()

async function main() {
  const veiculos = await p.veiculo.findMany({ select: { contaId: true, placa: true, id: true } })
  const mot = await p.motorista.findMany({ select: { contaId: true, cpf: true, id: true, nome: true } })
  const fun = await p.funcionario.findMany({ select: { contaId: true, cpf: true, id: true, nome: true } })

  function dups<T extends Record<string, string>>(
    rows: T[],
    keyFn: (r: T) => string,
  ) {
    const map = new Map<string, T[]>()
    for (const r of rows) {
      const k = keyFn(r)
      const arr = map.get(k) || []
      arr.push(r)
      map.set(k, arr)
    }
    return [...map.entries()].filter(([, v]) => v.length > 1)
  }

  console.log('VEICULO_DUPES', dups(veiculos, (r) => `${r.contaId}|${r.placa}`))
  console.log('MOTORISTA_DUPES', dups(mot, (r) => `${r.contaId}|${r.cpf}`))
  console.log('FUNC_DUPES', dups(fun, (r) => `${r.contaId}|${r.cpf}`))
}

main().finally(async () => {
  await p.$disconnect()
})
