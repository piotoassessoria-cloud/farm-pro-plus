/**
 * Limpa dados de negócio das contas do Andre e remove o cadastro duplicado antigo.
 * Mantém andre.pioto@outlook.com.br com conta vazia.
 */
import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()

const ANDRE_EMAILS = ['andre.pioto@outlook.com', 'andre.pioto@outlook.com.br']

/** Modelos Prisma (camelCase) que têm contaId. */
const MODELOS_CONTA = [
  'nfeRecebida',
  'notaFiscal',
  'lancamentoFinanceiro',
  'movimentacaoEstoque',
  'itemEstoque',
  'documento',
  'registroOperacao',
  'talhao',
  'safra',
  'apontamentoDiaria',
  'funcionario',
  'itemPedido',
  'pedidoCompra',
  'abastecimento',
  'manutencaoVeiculo',
  'manutencaoPreventiva',
  'documentoFrota',
  'viagemOperacional',
  'viagemFrete',
  'despesaTransporte',
  'motorista',
  'veiculo',
  'naturezaOperacao',
  'documentoSubcategoria',
  'cliente',
  'produto',
  'propriedade',
  'produtor',
]

async function limparConta(contaId) {
  const ops = []
  for (const nome of MODELOS_CONTA) {
    const model = p[nome]
    if (!model?.deleteMany) {
      ops.push({ nome, skipped: true })
      continue
    }
    try {
      const r = await model.deleteMany({ where: { contaId } })
      if (r.count) ops.push({ nome, count: r.count })
    } catch (e) {
      ops.push({ nome, erro: String(e.message || e) })
    }
  }

  try {
    await p.configuracaoEmissor.updateMany({
      where: { id: contaId },
      data: {
        ultimoNumeroNfe: 0,
        contadorNome: '',
        contadorCnpj: '',
        contadorEmail: '',
      },
    })
  } catch {
    // ignore
  }

  return ops
}

const andres = await p.usuario.findMany({
  where: { email: { in: ANDRE_EMAILS } },
  orderBy: { createdAt: 'desc' },
})

console.log('Andres encontrados:', andres.map((u) => ({ id: u.id, email: u.email, contaId: u.contaId })))

const manter =
  andres.find((u) => u.email === 'andre.pioto@outlook.com.br') || andres[0] || null

for (const u of andres) {
  console.log('\nLimpando conta', u.contaId, u.email)
  console.log(await limparConta(u.contaId))

  if (manter && u.id !== manter.id) {
    await p.usuario.delete({ where: { id: u.id } })
    const restantes = await p.usuario.count({ where: { contaId: u.contaId } })
    if (restantes === 0 && u.contaId !== 'default') {
      await p.configuracaoEmissor.deleteMany({ where: { id: u.contaId } }).catch(() => {})
      await p.conta.delete({ where: { id: u.contaId } }).catch(() => {})
      console.log('Conta órfã removida', u.contaId)
    }
  }
}

if (manter) {
  console.log('\nConta mantida limpa:', manter.email, manter.contaId, await limparConta(manter.contaId))
  console.log(
    'Produtores Andre:',
    await p.produtor.findMany({
      where: { contaId: manter.contaId },
      select: { id: true, nome: true, documento: true },
    }),
  )
}

await p.$disconnect()
