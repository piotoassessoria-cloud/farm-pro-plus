/**
 * Atribui NfeRecebida legadas à conta do produtor vinculado;
 * órfãs e dados sem conta vão para `default` (conta do Julio/Luis).
 * Depois purga completamente o Andre para recriação do zero.
 */
import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
const CONTA_PADRAO = 'default'
const ANDRE_EMAILS = ['andre.pioto@outlook.com', 'andre.pioto@outlook.com.br']

async function limparConta(contaId) {
  const produtores = await p.produtor.findMany({ where: { contaId }, select: { id: true, documento: true } })
  const produtorIds = produtores.map((x) => x.id)
  const docs = produtores.map((x) => x.documento.replace(/\D/g, '')).filter(Boolean)

  await p.nfeRecebida.deleteMany({
    where: {
      OR: [{ contaId }, ...(produtorIds.length ? [{ produtorId: { in: produtorIds } }] : [])],
    },
  })

  const itens = await p.itemEstoque.findMany({ where: { contaId }, select: { id: true } })
  if (itens.length) {
    await p.movimentacaoEstoque.deleteMany({ where: { itemId: { in: itens.map((i) => i.id) } } })
  }

  const veiculos = await p.veiculo.findMany({ where: { contaId }, select: { id: true } })
  if (veiculos.length) {
    const vids = veiculos.map((v) => v.id)
    await p.abastecimento.deleteMany({ where: { veiculoId: { in: vids } } })
    await p.manutencaoVeiculo.deleteMany({ where: { veiculoId: { in: vids } } })
    await p.manutencaoPreventiva.deleteMany({ where: { veiculoId: { in: vids } } })
    await p.documentoFrota.deleteMany({ where: { veiculoId: { in: vids } } })
    await p.viagemOperacional.deleteMany({ where: { veiculoId: { in: vids } } })
  }

  const funcs = await p.funcionario.findMany({ where: { contaId }, select: { id: true } })
  if (funcs.length) {
    await p.apontamentoDiaria.deleteMany({ where: { funcionarioId: { in: funcs.map((f) => f.id) } } })
  }

  const safras = await p.safra.findMany({ where: { contaId }, select: { id: true } })
  if (safras.length) {
    const sids = safras.map((s) => s.id)
    await p.registroOperacao.deleteMany({ where: { safraId: { in: sids } } })
    await p.talhao.deleteMany({ where: { safraId: { in: sids } } })
  }

  for (const [nome, fn] of [
    ['notaFiscal', () => p.notaFiscal.deleteMany({ where: { contaId } })],
    ['lancamentoFinanceiro', () => p.lancamentoFinanceiro.deleteMany({ where: { contaId } })],
    ['itemEstoque', () => p.itemEstoque.deleteMany({ where: { contaId } })],
    ['documento', () => p.documento.deleteMany({ where: { contaId } })],
    ['safra', () => p.safra.deleteMany({ where: { contaId } })],
    ['funcionario', () => p.funcionario.deleteMany({ where: { contaId } })],
    ['viagemFrete', () => p.viagemFrete.deleteMany({ where: { contaId } })],
    ['despesaTransporte', () => p.despesaTransporte.deleteMany({ where: { contaId } })],
    ['motorista', () => p.motorista.deleteMany({ where: { contaId } })],
    ['veiculo', () => p.veiculo.deleteMany({ where: { contaId } })],
    ['naturezaOperacao', () => p.naturezaOperacao.deleteMany({ where: { contaId } })],
    ['cliente', () => p.cliente.deleteMany({ where: { contaId } })],
    ['produto', () => p.produto.deleteMany({ where: { contaId } })],
    ['propriedade', () => p.propriedade.deleteMany({ where: { contaId } })],
    ['produtor', () => p.produtor.deleteMany({ where: { contaId } })],
  ]) {
    const r = await fn()
    if (r.count) console.log('  ', nome, r.count)
  }

  if (docs.length) {
    await p.dfeNsuCursor.deleteMany({ where: { documento: { in: docs } } })
  }
}

// 1) Backfill NfeRecebida.contaId a partir do produtor
const rows = await p.nfeRecebida.findMany({ select: { id: true, produtorId: true, contaId: true } })
let nfeOk = 0
for (const row of rows) {
  let destino = CONTA_PADRAO
  if (row.produtorId) {
    const prod = await p.produtor.findUnique({
      where: { id: row.produtorId },
      select: { contaId: true },
    })
    if (prod?.contaId) destino = prod.contaId
  }
  if (row.contaId !== destino) {
    await p.nfeRecebida.update({ where: { id: row.id }, data: { contaId: destino } })
    nfeOk += 1
  }
}
console.log('NfeRecebida realinhadas:', nfeOk)

// 2) Purga Andre
const andres = await p.usuario.findMany({ where: { email: { in: ANDRE_EMAILS } } })
console.log('Andres a purgar:', andres.map((u) => u.email))
for (const u of andres) {
  console.log('Limpando', u.email, u.contaId)
  await limparConta(u.contaId)
  await p.usuario.delete({ where: { id: u.id } })
  if (u.contaId !== CONTA_PADRAO) {
    await p.configuracaoEmissor.deleteMany({ where: { id: u.contaId } }).catch(() => {})
    await p.conta.delete({ where: { id: u.contaId } }).catch(() => {})
  }
}

const nfeDefault = await p.nfeRecebida.count({ where: { contaId: CONTA_PADRAO } })
const nfeOutras = await p.nfeRecebida.count({ where: { NOT: { contaId: CONTA_PADRAO } } })
console.log({ nfeDefault, nfeOutras, usuarios: await p.usuario.findMany({ select: { email: true, contaId: true } }) })

await p.$disconnect()
