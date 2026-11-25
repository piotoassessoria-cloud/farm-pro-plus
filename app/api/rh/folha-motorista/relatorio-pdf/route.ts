import { exigirSessao } from '@/lib/auth'
import { dadosEmpresaConta } from '@/lib/empresa-conta'
import { listarExtratoFolhaMotorista } from '@/lib/rh-folha-motorista'
import { gerarRelatorioFolhaMotoristaPdf } from '@/lib/relatorio-folha-motorista-pdf'
import { prisma } from '@/lib/db'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const funcionarioId = url.searchParams.get('funcionarioId')
  const motoristaId = url.searchParams.get('motoristaId')
  const competencia = url.searchParams.get('competencia')
  const de = url.searchParams.get('de')
  const ate = url.searchParams.get('ate')
  const status = url.searchParams.get('status') || 'Todos'

  const [extrato, empresa, motorista] = await Promise.all([
    listarExtratoFolhaMotorista({
      contaId: gate.contaId,
      funcionarioId,
      motoristaId,
      competencia,
      de,
      ate,
      status,
    }),
    dadosEmpresaConta(gate.contaId),
    motoristaId
      ? prisma.motorista.findFirst({
          where: { id: motoristaId, contaId: gate.contaId },
          select: { nome: true },
        })
      : Promise.resolve(null),
  ])

  const m = competencia ? /^(\d{4})-(\d{2})$/.exec(competencia) : null
  const periodoLabel = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('pt-BR', {
        month: 'long',
        year: 'numeric',
      })
    : [de, ate].filter(Boolean).join(' a ') || 'Período selecionado'

  const pdf = await gerarRelatorioFolhaMotoristaPdf({
    empresaNome: empresa.nome,
    empresaDocumento: empresa.documento,
    motoristaLabel: motorista?.nome || (funcionarioId ? 'Colaborador filtrado' : 'Todos'),
    periodoLabel,
    statusLabel: status || 'Todos',
    itens: extrato.itens,
    resumo: extrato.resumo,
  })

  const nomeArquivo = `relatorio-folha-${competencia || 'periodo'}.pdf`
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nomeArquivo}"`,
    },
  })
}
