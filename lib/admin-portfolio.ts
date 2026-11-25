import type { ProdutorCadastro } from '@/components/nota-fiscal/types'
import { avaliarCertificadosConta, type StatusCertConta } from '@/lib/certificado-status'
import { STATUS_PROC } from '@/lib/compras-nfe-recebida'
import { prisma } from '@/lib/db'
import { listarPreventivas } from '@/lib/persistencia-transportes'
import type { AlertaPreventivaResumoDto } from '@/lib/transportes'

export type PortfolioCertStatus = StatusCertConta['pior']

export type PortfolioFazenda = {
  contaId: string
  nome: string
  produtores: Array<{ id: string; nome: string; documento: string }>
  certificado: {
    status: PortfolioCertStatus
    validadeFim: string | null
    diasRestantes: number | null
    mensagem: string | null
    produtoresAlerta: number
  }
  compras: {
    aguardandoXml: number
    prontoTriagem: number
    ultimaSyncSefaz: string | null
  }
  notasMes: {
    mes: string
    autorizadas: number
    rascunhos: number
    rejeitadas: number
  }
  transportes: {
    alertasPreventivas: number
    alertasLista: AlertaPreventivaResumoDto[]
  }
}

export type PortfolioKpis = {
  certificadosAlerta: number
  comprasParaTriar: number
  notasErroOuRascunho: number
  alertasPreventivas: number
  fazendas: number
}

export type PortfolioResposta = {
  ok: true
  geradoEm: string
  mes: string
  kpis: PortfolioKpis
  fazendas: PortfolioFazenda[]
}

function mesAtualIso(agora = new Date()): string {
  const y = agora.getFullYear()
  const m = String(agora.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

function limitesMes(mes: string): { gte: string; lt: string } {
  const [ys, ms] = mes.split('-')
  const y = Number(ys)
  const m = Number(ms)
  const gte = `${ys}-${ms}-01`
  const proxMes = m === 12 ? 1 : m + 1
  const proxAno = m === 12 ? y + 1 : y
  const lt = `${proxAno}-${String(proxMes).padStart(2, '0')}-01`
  return { gte, lt }
}

function produtorParaCert(row: {
  id: string
  nome: string
  documento: string
  certificado: string | null
  certificadoPfx: string | null
  certificadoValidade: Date | null
  diasVencimento: number | null
  vencimento: string | null
  certificadoTitular: string | null
  certificadoDocDiverge: boolean
  ativo: boolean
}): ProdutorCadastro {
  return {
    id: row.id,
    nome: row.nome,
    documento: row.documento,
    inscricaoEstadual: '',
    telefone: '',
    endereco: '',
    ativo: row.ativo,
    certificado: (row.certificado as ProdutorCadastro['certificado']) || undefined,
    certificadoPfx: row.certificadoPfx || undefined,
    certificadoValidadeIso: row.certificadoValidade
      ? row.certificadoValidade.toISOString()
      : undefined,
    diasVencimento: row.diasVencimento ?? undefined,
    vencimento: row.vencimento || undefined,
    certificadoTitular: row.certificadoTitular || undefined,
    certificadoDocDiverge: row.certificadoDocDiverge,
  }
}

const FINAIS_COMPRAS = [
  STATUS_PROC.PROCESSADA_FAZENDA,
  STATUS_PROC.PROCESSADA_TRANSPORTE,
  STATUS_PROC.IGNORADA_PESSOAL,
] as const

/** Agrega indicadores de todas as contas para o cockpit ADMIN. */
export async function montarPortfolioAdmin(mes?: string): Promise<PortfolioResposta> {
  const mesRef = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : mesAtualIso()
  const { gte, lt } = limitesMes(mesRef)

  const [contasDb, produtores, aguardandoXml, prontoTriagem, notasMes, cursores] =
    await Promise.all([
      prisma.conta.findMany({
        orderBy: { nome: 'asc' },
        select: { id: true, nome: true },
      }),
      prisma.produtor.findMany({
        where: { ativo: true },
        select: {
          id: true,
          nome: true,
          documento: true,
          contaId: true,
          ativo: true,
          certificado: true,
          certificadoPfx: true,
          certificadoValidade: true,
          diasVencimento: true,
          vencimento: true,
          certificadoTitular: true,
          certificadoDocDiverge: true,
        },
        orderBy: { nome: 'asc' },
      }),
      prisma.nfeRecebida.groupBy({
        by: ['contaId'],
        where: {
          statusProcessamento: { notIn: [...FINAIS_COMPRAS] },
          OR: [{ statusProcessamento: STATUS_PROC.AGUARDANDO_XML }, { resumo: true }],
        },
        _count: { _all: true },
      }),
      prisma.nfeRecebida.groupBy({
        by: ['contaId'],
        where: {
          resumo: false,
          payloadXml: { not: '' },
          statusProcessamento: {
            in: [STATUS_PROC.XML_COMPLETO, STATUS_PROC.PENDENTE, STATUS_PROC.EM_REVISAO],
          },
        },
        _count: { _all: true },
      }),
      prisma.notaFiscal.groupBy({
        by: ['contaId', 'status'],
        where: {
          origemNota: 'EMITIDA',
          dataEmissao: { gte, lt },
        },
        _count: { _all: true },
      }),
      prisma.dfeNsuCursor.findMany({
        select: { contaId: true, consultadoEm: true },
        orderBy: { consultadoEm: 'desc' },
      }),
    ])

  const mapAguardando = new Map(aguardandoXml.map((r) => [r.contaId, r._count._all]))
  const mapPronto = new Map(prontoTriagem.map((r) => [r.contaId, r._count._all]))
  const mapUltimaSync = new Map<string, Date>()
  for (const c of cursores) {
    const atual = mapUltimaSync.get(c.contaId)
    if (!atual || c.consultadoEm > atual) mapUltimaSync.set(c.contaId, c.consultadoEm)
  }

  type NotasAgg = { autorizadas: number; rascunhos: number; rejeitadas: number }
  const mapNotas = new Map<string, NotasAgg>()
  for (const row of notasMes) {
    const atual = mapNotas.get(row.contaId) || { autorizadas: 0, rascunhos: 0, rejeitadas: 0 }
    const n = row._count._all
    if (row.status === 'AUTORIZADA') atual.autorizadas += n
    else if (row.status === 'RASCUNHO' || row.status === 'PROCESSANDO') atual.rascunhos += n
    else if (row.status === 'REJEITADA') atual.rejeitadas += n
    mapNotas.set(row.contaId, atual)
  }

  const produtoresPorConta = new Map<string, typeof produtores>()
  for (const p of produtores) {
    const lista = produtoresPorConta.get(p.contaId) || []
    lista.push(p)
    produtoresPorConta.set(p.contaId, lista)
  }

  // Contas sem registro em Conta mas com produtores (legado)
  const contas = [...contasDb]
  const contaIds = new Set(contas.map((c) => c.id))
  for (const p of produtores) {
    if (!contaIds.has(p.contaId)) {
      contas.push({ id: p.contaId, nome: p.contaId === 'default' ? 'Conta principal' : p.contaId })
      contaIds.add(p.contaId)
    }
  }
  contas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const alertasPorConta = await Promise.all(
    contas.map(async (conta) => {
      const alertas = await listarPreventivas({ contaId: conta.id, soAlertas: true })
      const lista: AlertaPreventivaResumoDto[] = alertas.slice(0, 5).map((p) => ({
        id: p.id,
        placa: p.placa,
        sistema: p.sistema,
        itemServico: p.itemServico,
        alerta: p.alerta === 'PROXIMO' ? 'PROXIMO' : 'VENCIDO',
        kmRestante: p.kmRestante ?? null,
        diasRestantes: p.diasRestantes ?? null,
        rotuloRestante: p.rotuloRestante || (p.alerta === 'VENCIDO' ? 'Vencido' : 'Próximo'),
        hodometroAtual: p.hodometroAtual ?? 0,
        kmTroca: p.kmTroca,
        validadeEm: p.validadeEm ? p.validadeEm.toISOString() : null,
      }))
      return { contaId: conta.id, total: alertas.length, lista }
    }),
  )
  const mapAlertas = new Map(alertasPorConta.map((a) => [a.contaId, a]))

  const fazendas: PortfolioFazenda[] = contas.map((conta) => {
    const prods = produtoresPorConta.get(conta.id) || []
    const cert = avaliarCertificadosConta(prods.map(produtorParaCert))
    const destaque =
      cert.produtores.find((p) => p.status === cert.pior) ||
      cert.produtores.find((p) => p.validadeFim) ||
      null
    const produtoresAlerta = cert.produtores.filter(
      (p) => p.status === 'vencido' || p.status === 'ausente' || p.status === 'a-vencer',
    ).length
    const notas = mapNotas.get(conta.id) || { autorizadas: 0, rascunhos: 0, rejeitadas: 0 }
    const sync = mapUltimaSync.get(conta.id)
    const alertas = mapAlertas.get(conta.id)

    return {
      contaId: conta.id,
      nome: conta.nome,
      produtores: prods.map((p) => ({ id: p.id, nome: p.nome, documento: p.documento })),
      certificado: {
        status: cert.pior,
        validadeFim: destaque?.validadeFim || null,
        diasRestantes: destaque?.diasRestantes ?? null,
        mensagem: cert.mensagem,
        produtoresAlerta,
      },
      compras: {
        aguardandoXml: mapAguardando.get(conta.id) || 0,
        prontoTriagem: mapPronto.get(conta.id) || 0,
        ultimaSyncSefaz: sync ? sync.toISOString() : null,
      },
      notasMes: {
        mes: mesRef,
        autorizadas: notas.autorizadas,
        rascunhos: notas.rascunhos,
        rejeitadas: notas.rejeitadas,
      },
      transportes: {
        alertasPreventivas: alertas?.total || 0,
        alertasLista: alertas?.lista || [],
      },
    }
  })

  const kpis: PortfolioKpis = {
    fazendas: fazendas.length,
    certificadosAlerta: fazendas.reduce((acc, f) => acc + f.certificado.produtoresAlerta, 0),
    comprasParaTriar: fazendas.reduce(
      (acc, f) => acc + f.compras.aguardandoXml + f.compras.prontoTriagem,
      0,
    ),
    notasErroOuRascunho: fazendas.reduce(
      (acc, f) => acc + f.notasMes.rascunhos + f.notasMes.rejeitadas,
      0,
    ),
    alertasPreventivas: fazendas.reduce((acc, f) => acc + f.transportes.alertasPreventivas, 0),
  }

  return {
    ok: true,
    geradoEm: new Date().toISOString(),
    mes: mesRef,
    kpis,
    fazendas,
  }
}
