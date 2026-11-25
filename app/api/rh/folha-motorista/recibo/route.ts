import { exigirSessao } from '@/lib/auth'
import { dadosEmpresaConta } from '@/lib/empresa-conta'
import { listarExtratoFolhaMotorista } from '@/lib/rh-folha-motorista'
import { gerarReciboFolhaMotoristaPdf } from '@/lib/recibo-folha-motorista-pdf'
import { prisma } from '@/lib/db'
import { rotuloCargo } from '@/lib/rh'

export async function GET(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response
  const url = new URL(request.url)
  const funcionarioId = url.searchParams.get('funcionarioId')
  const competencia = url.searchParams.get('competencia')
  const de = url.searchParams.get('de')
  const ate = url.searchParams.get('ate')
  const status = url.searchParams.get('status')
  if (!funcionarioId) {
    return Response.json({ ok: false, erro: 'Informe funcionarioId.' }, { status: 400 })
  }

  const [funcionario, empresa] = await Promise.all([
    prisma.funcionario.findFirst({
      where: { id: funcionarioId, contaId: gate.contaId },
    }),
    dadosEmpresaConta(gate.contaId),
  ])
  if (!funcionario) {
    return Response.json({ ok: false, erro: 'Funcionário não encontrado.' }, { status: 404 })
  }

  const extrato = await listarExtratoFolhaMotorista({
    contaId: gate.contaId,
    funcionarioId,
    competencia,
    de,
    ate,
    status,
  })

  const m = competencia ? /^(\d{4})-(\d{2})$/.exec(competencia) : null
  const periodoLabel = m
    ? new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('pt-BR', {
        month: 'long',
        year: 'numeric',
      })
    : [de, ate].filter(Boolean).join(' a ') || 'Período selecionado'

  const pdf = await gerarReciboFolhaMotoristaPdf({
    nome: funcionario.nome,
    cpf: funcionario.cpf,
    cargo: rotuloCargo(funcionario.cargo),
    competencia: competencia || '',
    periodoLabel,
    pagadorNome: empresa.nome,
    pagadorDocumento: empresa.documento,
    municipio: empresa.municipio,
    itens: extrato.itens,
    resumo: extrato.resumo,
  })

  const nomeArquivo = `recibo-folha-${funcionario.nome.replace(/\s+/g, '-').slice(0, 40)}-${competencia || 'periodo'}.pdf`
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nomeArquivo}"`,
    },
  })
}
