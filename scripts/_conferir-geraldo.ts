import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()

async function main() {
  const motoristas = await p.motorista.findMany({
    where: { nome: { contains: 'GERALDO' } },
    select: {
      id: true,
      nome: true,
      cpf: true,
      funcionarioId: true,
      contaId: true,
    },
  })
  console.log('motoristas', JSON.stringify(motoristas, null, 2))

  for (const m of motoristas) {
    const itens = await p.itemFolhaMotorista.findMany({
      where: {
        OR: [
          { motoristaId: m.id },
          ...(m.funcionarioId ? [{ funcionarioId: m.funcionarioId }] : []),
        ],
      },
      orderBy: [{ data: 'asc' }, { createdAt: 'asc' }],
    })
    console.log('\n===', m.nome, m.contaId, 'itens', itens.length, '===')
    let liquido = 0
    let sal = 0
    let com = 0
    let dia = 0
    let vale = 0
    for (const i of itens) {
      const sinal = i.natureza === 'DESCONTO' ? -1 : 1
      liquido += i.valor * sinal
      if (i.tipo === 'SALARIO_CLT' || i.tipo === 'OUTRO') sal += i.valor
      if (i.tipo === 'COMISSAO_FRETE' || i.tipo === 'COMISSAO_AVULSA') com += i.valor
      if (i.tipo === 'DIARIA') dia += i.valor
      if (i.tipo === 'ADIANTAMENTO_VALE') vale += i.valor
      console.log(
        [
          i.data.toISOString().slice(0, 10),
          i.tipo,
          i.natureza,
          i.status,
          i.valor.toFixed(2),
          i.competencia,
          i.veiculoPlaca || '',
          i.descricao,
        ].join(' | '),
      )
    }
    console.log('RESUMO', { sal, com, dia, vale, liquido, qtd: itens.length })

    const despesas = await p.despesaTransporte.findMany({
      where: {
        contaId: m.contaId,
        OR: [{ motoristaId: m.id }, { motoristaNome: { contains: 'GERALDO' } }],
        categoria: { in: ['FOLHA', 'COMISSOES', 'ADIANTAMENTO_VALE', 'DIARIA_VIAGEM'] },
      },
      orderBy: { data: 'asc' },
    })
    console.log('DESPESAS FOLHA', despesas.length)
    let totDesp = 0
    for (const d of despesas) {
      totDesp += d.valor
      console.log(
        [
          d.data.toISOString().slice(0, 10),
          d.categoria,
          d.valor.toFixed(2),
          d.veiculoPlaca,
          d.detalheDespesa,
          d.id,
        ].join(' | '),
      )
    }
    console.log('TOTAL DESPESAS', totDesp)
  }
}

main()
  .catch(console.error)
  .finally(() => p.$disconnect())
