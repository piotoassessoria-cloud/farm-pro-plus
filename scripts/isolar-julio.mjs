/**
 * Isola JULIO numa Conta própria e migra os dados da fazenda (default → nova conta).
 */
import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'crypto'

const p = new PrismaClient()
const CONTA_PADRAO = 'default'

const julio = await p.usuario.findUnique({ where: { email: 'julioflavio@gmail.com' } })
if (!julio) {
  console.error('Julio não encontrado')
  process.exit(1)
}
if (julio.contaId !== CONTA_PADRAO) {
  console.log('Julio já isolado em', julio.contaId)
  process.exit(0)
}

const novaContaId = randomUUID()
await p.conta.create({
  data: { id: novaContaId, nome: julio.nome },
})

const base = await p.configuracaoEmissor.findUnique({ where: { id: CONTA_PADRAO } })
await p.configuracaoEmissor.upsert({
  where: { id: novaContaId },
  create: {
    id: novaContaId,
    serieAtual: base?.serieAtual ?? 1,
    ultimoNumeroNfe: base?.ultimoNumeroNfe ?? 0,
    ambienteSefaz: base?.ambienteSefaz ?? 1,
    aliquotaFunrural: base?.aliquotaFunrural ?? 1.5,
    contadorNome: base?.contadorNome || '',
    contadorCnpj: base?.contadorCnpj || '',
    contadorEmail: base?.contadorEmail || '',
  },
  update: {},
})

await p.usuario.update({ where: { id: julio.id }, data: { contaId: novaContaId } })

const tabelas = [
  'nfeRecebida',
  'notaFiscal',
  'lancamentoFinanceiro',
  'itemEstoque',
  'documento',
  'safra',
  'funcionario',
  'veiculo',
  'motorista',
  'viagemFrete',
  'despesaTransporte',
  'naturezaOperacao',
  'cliente',
  'produto',
  'propriedade',
  'produtor',
]

const movidos = {}
for (const nome of tabelas) {
  const model = p[nome]
  if (!model?.updateMany) continue
  const r = await model.updateMany({
    where: { contaId: CONTA_PADRAO },
    data: { contaId: novaContaId },
  })
  if (r.count) movidos[nome] = r.count
}

console.log(JSON.stringify({
  julio: julio.email,
  novaContaId,
  movidos,
  usuarios: await p.usuario.findMany({ select: { nome: true, email: true, contaId: true, funcao: true } }),
}, null, 2))

await p.$disconnect()
