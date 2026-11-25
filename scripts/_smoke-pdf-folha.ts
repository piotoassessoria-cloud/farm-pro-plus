import { gerarReciboFolhaMotoristaPdf } from '../lib/recibo-folha-motorista-pdf'
import { gerarRelatorioFolhaMotoristaPdf } from '../lib/relatorio-folha-motorista-pdf'
import { textoPdf, formatBRLPdf, valorPorExtenso } from '../lib/pdf-texto'
import type { ItemFolhaDto } from '../lib/rh'
import { writeFileSync } from 'fs'

const itens: ItemFolhaDto[] = [
  {
    id: '1',
    funcionarioId: 'f1',
    motoristaId: 'm1',
    tipo: 'SALARIO_CLT',
    descricao: 'Salário CLT · PAGAMENTO',
    data: '2026-11-22T15:00:00.000Z',
    valor: 10430,
    natureza: 'CREDITO',
    status: 'PAGO',
    competencia: '2026-11',
    freteId: null,
    veiculoPlaca: 'MEV4I87',
    despesaId: null,
    clienteRota: 'Goiânia — Anápolis',
    funcionarioNome: 'Geraldo',
    motoristaNome: 'Geraldo',
  },
  {
    id: '2',
    funcionarioId: 'f1',
    motoristaId: 'm1',
    tipo: 'COMISSAO_FRETE',
    descricao: 'Comissão Frete #A11 · BAN7G66',
    data: '2026-11-20T15:00:00.000Z',
    valor: 350.5,
    natureza: 'CREDITO',
    status: 'PAGO',
    competencia: '2026-11',
    freteId: 'x',
    veiculoPlaca: 'BAN7G66',
    despesaId: null,
    clienteRota: 'Rota · teste',
    funcionarioNome: 'Geraldo',
    motoristaNome: 'Geraldo',
  },
  {
    id: '3',
    funcionarioId: 'f1',
    motoristaId: 'm1',
    tipo: 'ADIANTAMENTO_VALE',
    descricao: 'Adiantamento/Vale · vale viagem',
    data: '2026-11-18T15:00:00.000Z',
    valor: 200,
    natureza: 'DESCONTO',
    status: 'PENDENTE',
    competencia: '2026-11',
    freteId: null,
    veiculoPlaca: null,
    despesaId: 'd',
    clienteRota: null,
    funcionarioNome: 'Geraldo',
    motoristaNome: 'Geraldo',
  },
]

const resumo = {
  totalSalario: 10430,
  totalComissoes: 350.5,
  qtdFretesComissao: 1,
  totalDiarias: 0,
  totalAdiantamentos: 200,
  liquido: 10580.5,
}

async function main() {
  const brl = (10430).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  console.log('raw BRL codes', [...brl].map((c) => c.charCodeAt(0)))
  console.log('safe BRL', formatBRLPdf(10430))
  console.log('safe dash', textoPdf('Goiânia — Anápolis · teste'))
  console.log('extenso', valorPorExtenso(10580.5))
  if (formatBRLPdf(10430).includes('?') || textoPdf('ação · —').includes('?')) {
    throw new Error('sanitizer ainda gera ?')
  }

  const recibo = await gerarReciboFolhaMotoristaPdf({
    nome: 'Geraldo da Silva',
    cpf: '00000000087',
    cargo: 'Motorista',
    competencia: '2026-11',
    periodoLabel: 'novembro de 2026',
    pagadorNome: 'Júlio Flávio Gervasi',
    pagadorDocumento: '12345678901',
    municipio: 'Goiânia / GO',
    itens,
    resumo,
  })
  const rel = await gerarRelatorioFolhaMotoristaPdf({
    empresaNome: 'Júlio Flávio Gervasi',
    empresaDocumento: '123.456.789-01',
    motoristaLabel: 'Geraldo',
    periodoLabel: 'novembro de 2026',
    statusLabel: 'Todos',
    itens,
    resumo,
  })
  writeFileSync('tmp-recibo-folha.pdf', recibo)
  writeFileSync('tmp-relatorio-folha.pdf', rel)
  console.log('ok bytes', recibo.length, rel.length)
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
