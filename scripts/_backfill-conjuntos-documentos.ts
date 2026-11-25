import { PrismaClient } from '@prisma/client'
import { sincronizarConjuntoComDocumentos } from '../lib/conjunto-documentos-sync'

const p = new PrismaClient()

async function main() {
  const conjuntos = await p.documentoFrota.findMany({
    orderBy: { cavaloPlaca: 'asc' },
  })
  console.log('conjuntos', conjuntos.length)

  let total = 0
  for (const c of conjuntos) {
    let contaId = c.contaId || 'default'
    if (contaId === 'default') {
      const veiculo = await p.veiculo.findFirst({
        where: { placa: c.cavaloPlaca },
        select: { contaId: true },
      })
      if (veiculo?.contaId) contaId = veiculo.contaId
      else if (c.motoristaId) {
        const mot = await p.motorista.findFirst({
          where: { id: c.motoristaId },
          select: { contaId: true },
        })
        if (mot?.contaId) contaId = mot.contaId
      }
      if (contaId !== c.contaId) {
        await p.documentoFrota.update({
          where: { id: c.id },
          data: { contaId },
        })
      }
    }

    const r = await sincronizarConjuntoComDocumentos(c.id, contaId)
    total += r.sincronizados
    console.log(c.cavaloPlaca, contaId, r)
  }

  const docs = await p.documento.findMany({
    where: {
      OR: [
        { origemConjuntoKey: { startsWith: 'conjunto_' } },
        { categoria: 'VEICULOS' },
      ],
    },
    select: {
      id: true,
      titulo: true,
      categoria: true,
      origemConjuntoKey: true,
      contaId: true,
      caminhoArquivo: true,
    },
    orderBy: { titulo: 'asc' },
  })
  console.log('docs espelhados', docs.length)
  for (const d of docs) {
    console.log(
      [d.categoria, d.titulo, d.origemConjuntoKey || '', d.contaId].join(' | '),
    )
  }
  console.log('total sincronizados', total)
}

main()
  .catch(console.error)
  .finally(() => p.$disconnect())
