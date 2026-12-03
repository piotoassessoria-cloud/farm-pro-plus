'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Download, Loader2 } from 'lucide-react'
import { RelatorioTransportesPainel } from '@/components/relatorio-transportes-painel'
import { formatBRL } from '@/lib/invoices'
import {
  anoDaNota,
  anoDoLancamentoFinanceiro,
  apurarAtividadeRuralComFinanceiro,
  mesDaNota,
} from '@/lib/atividade-rural'
import type { NotaFiscalEmitida, PropriedadeCadastro } from '@/components/nota-fiscal/types'
import type { LancamentoDto } from '@/lib/financeiro'
import { formatDataBr, hojeInputDate } from '@/lib/plantio'
import { rotuloTipoFolha, type ItemFolhaDto } from '@/lib/rh'
import { mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

type DashboardTransportes = {
  receitaTotal?: number
  despesaTotal?: number
  resultadoLiquido?: number
  kmTotal?: number
  litrosDiesel?: number
  mediaFielKmL?: number | null
  abastecimento?: {
    kmPercorrido?: number
    custoDieselPorKm?: number | null
    custoTotalPorKm?: number | null
    custoPorKm?: number | null
    totalLitros?: number
  }
}

type MotoristaRel = {
  id: string
  nome: string
  funcionarioId: string | null
}

export function RelatoriosPainel() {
  const [notas, setNotas] = useState<NotaFiscalEmitida[]>([])
  const [lancamentos, setLancamentos] = useState<LancamentoDto[]>([])
  const [propriedades, setPropriedades] = useState<PropriedadeCadastro[]>([])
  const [frota, setFrota] = useState<DashboardTransportes | null>(null)
  const [ano, setAno] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [motoristas, setMotoristas] = useState<MotoristaRel[]>([])
  const [folhaItens, setFolhaItens] = useState<ItemFolhaDto[]>([])
  const [folhaResumo, setFolhaResumo] = useState({
    totalSalario: 0,
    totalComissoes: 0,
    qtdFretesComissao: 0,
    totalDiarias: 0,
    totalAdiantamentos: 0,
    liquido: 0,
  })
  const [folhaMotoristaId, setFolhaMotoristaId] = useState('')
  const [folhaCompetencia, setFolhaCompetencia] = useState(() => hojeInputDate().slice(0, 7))
  const [folhaStatus, setFolhaStatus] = useState('Todos')
  const [carregandoFolha, setCarregandoFolha] = useState(false)

  useEffect(() => {
    let cancel = false
    async function carregar() {
      setCarregando(true)
      setErro('')
      try {
        const anoAtual = new Date().getFullYear()
        const de = `${anoAtual}-01-01`
        const ate = hojeInputDate()
        const [resNotas, resFin, resProp, resFrota] = await Promise.all([
          fetch('/api/notas', { cache: 'no-store' }),
          fetch('/api/financeiro', { cache: 'no-store' }),
          fetch('/api/cadastros/propriedades', { cache: 'no-store' }),
          fetch(
            `/api/transportes/dashboard?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`,
            { cache: 'no-store' },
          ),
        ])
        if (!resNotas.ok) throw new Error('Falha ao carregar notas.')
        if (!resFin.ok) throw new Error('Falha ao carregar financeiro.')
        const listaNotas = (await resNotas.json()) as NotaFiscalEmitida[]
        const finJson = (await resFin.json()) as { lancamentos?: LancamentoDto[] }
        const propsJson = (await resProp.json()) as
          | PropriedadeCadastro[]
          | { itens?: PropriedadeCadastro[] }
        const frotaJson = (await resFrota.json()) as {
          ok?: boolean
          resumo?: DashboardTransportes
        }
        if (cancel) return
        setNotas(Array.isArray(listaNotas) ? listaNotas : [])
        setLancamentos(Array.isArray(finJson.lancamentos) ? finJson.lancamentos : [])
        setPropriedades(Array.isArray(propsJson) ? propsJson : propsJson.itens || [])
        setFrota(frotaJson.resumo || null)
        setAno(String(anoAtual))
      } catch (error) {
        if (!cancel) {
          setErro(error instanceof Error ? error.message : 'Falha ao carregar relatórios.')
          setAno(String(new Date().getFullYear()))
        }
      } finally {
        if (!cancel) setCarregando(false)
      }
    }
    void carregar()
    return () => {
      cancel = true
    }
  }, [])

  useEffect(() => {
    if (!ano) return
    let cancel = false
    async function atualizarFrota() {
      try {
        const de = `${ano}-01-01`
        const ate = `${ano}-12-31`
        const res = await fetch(
          `/api/transportes/dashboard?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`,
          { cache: 'no-store' },
        )
        const json = (await res.json()) as { ok?: boolean; resumo?: DashboardTransportes }
        if (!cancel) setFrota(json.resumo || null)
      } catch {
        if (!cancel) setFrota(null)
      }
    }
    void atualizarFrota()
    return () => {
      cancel = true
    }
  }, [ano])

  const carregarFolha = useCallback(async () => {
    setCarregandoFolha(true)
    try {
      const qs = new URLSearchParams()
      if (folhaMotoristaId) qs.set('motoristaId', folhaMotoristaId)
      if (folhaCompetencia) qs.set('competencia', folhaCompetencia)
      if (folhaStatus) qs.set('status', folhaStatus)
      const res = await fetch(`/api/rh/folha-motorista?${qs.toString()}`, { cache: 'no-store' })
      if (!res.ok) throw new Error(await mensagemErroResposta(res, 'Falha ao carregar folha de motoristas.'))
      const json = (await res.json()) as {
        itens?: ItemFolhaDto[]
        resumo?: typeof folhaResumo
        motoristas?: MotoristaRel[]
      }
      setFolhaItens(json.itens || [])
      if (json.resumo) setFolhaResumo(json.resumo)
      if (json.motoristas) setMotoristas(json.motoristas)
    } catch (error) {
      setErro(mensagemErroCatch(error, 'Falha na folha.'))
    } finally {
      setCarregandoFolha(false)
    }
  }, [folhaCompetencia, folhaMotoristaId, folhaStatus])

  useEffect(() => {
    void carregarFolha()
  }, [carregarFolha])

  function exportarRelatorioFolhaPdf() {
    const qs = new URLSearchParams()
    if (folhaMotoristaId) qs.set('motoristaId', folhaMotoristaId)
    if (folhaCompetencia) qs.set('competencia', folhaCompetencia)
    if (folhaStatus) qs.set('status', folhaStatus)
    window.open(`/api/rh/folha-motorista/relatorio-pdf?${qs.toString()}`, '_blank')
  }

  const anos = useMemo(() => {
    const lista = new Set<number>()
    for (const nota of notas) {
      const a = anoDaNota(nota)
      if (a) lista.add(a)
    }
    for (const item of lancamentos) {
      const a = anoDoLancamentoFinanceiro(item)
      if (a) lista.add(a)
    }
    if (ano) lista.add(Number(ano))
    return [...lista].sort((a, b) => b - a)
  }, [notas, lancamentos, ano])

  if (carregando || !ano) {
    return (
      <section className="flex items-center gap-2 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Carregando indicadores do SQLite…
      </section>
    )
  }

  const anoNumero = Number(ano)
  const doAno = notas.filter((nota) => anoDaNota(nota) === anoNumero)
  const apuracao = apurarAtividadeRuralComFinanceiro(notas, lancamentos, anoNumero)
  const nomePropriedade = (id: string) =>
    propriedades.find((item) => item.id === id)?.nome || 'Sem propriedade'

  const porPropriedade = agrupar(apuracao.lancamentos, (item) =>
    item.origem === 'financeiro' ? 'Financeiro / outros' : nomePropriedade(item.propriedadeId),
  )
  const porMes = MESES.map((nome, index) => {
    const chave = `${anoNumero}-${String(index + 1).padStart(2, '0')}`
    const lista = doAno.filter((nota) => mesDaNota(nota) === chave)
    const finDoMes = lancamentos.filter((item) => {
      if (item.status === 'CANCELADO') return false
      const data = item.dataPagamento || item.dataVencimento || ''
      return String(data).slice(0, 7) === chave
    })
    const movimento = apurarAtividadeRuralComFinanceiro(lista, finDoMes, anoNumero)
    return {
      nome,
      autorizadas: lista.filter((nota) => nota.status === 'AUTORIZADA').length,
      canceladas: lista.filter((nota) => nota.status === 'CANCELADA').length,
      receita: movimento.receita,
      despesa: movimento.despesa,
    }
  }).filter((item) => item.autorizadas > 0 || item.canceladas > 0 || item.receita > 0 || item.despesa > 0)

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      {erro ? <p className="text-sm text-destructive">{erro}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Indicadores a partir das APIs de Notas, Financeiro e Transportes (SQLite local).
        </p>
        <label className="relative">
          <span className="sr-only">Ano</span>
          <select
            value={ano}
            onChange={(event) => setAno(event.target.value)}
            className="h-11 appearance-none rounded-lg border border-input bg-card pr-10 pl-3 text-sm outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/20"
          >
            {anos.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <CalendarDays
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        </label>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Cartao
          titulo="Receitas"
          valor={formatBRL(apuracao.receita)}
          detalhe={`${apuracao.lancamentos.filter((item) => item.papel === 'receita' && item.valor > 0).length} lançamentos`}
        />
        <Cartao
          titulo="Despesas"
          valor={formatBRL(apuracao.despesa)}
          detalhe={`${apuracao.lancamentos.filter((item) => item.papel === 'despesa' && item.valor > 0).length} lançamentos`}
        />
        <Cartao
          titulo="Resultado"
          valor={formatBRL(apuracao.resultadoLivro)}
          detalhe="Receitas menos despesas"
        />
        <Cartao
          titulo="Canceladas"
          valor={String(doAno.filter((nota) => nota.status === 'CANCELADA').length)}
          detalhe={`${doAno.filter((nota) => nota.status === 'RASCUNHO').length} rascunhos no ano`}
        />
      </dl>

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Cartao
          titulo="Frota · Receita"
          valor={formatBRL(frota?.receitaTotal || 0)}
          detalhe="Fretes no ano (atalho)"
        />
        <Cartao
          titulo="Frota · Despesa"
          valor={formatBRL(frota?.despesaTotal || 0)}
          detalhe="Custos operacionais no ano"
        />
        <Cartao
          titulo="Frota · Resultado"
          valor={formatBRL(frota?.resultadoLiquido || 0)}
          detalhe={
            frota?.mediaFielKmL != null
              ? `Média ${frota.mediaFielKmL.toFixed(2)} km/L`
              : 'Sem média km/L'
          }
        />
        <Cartao
          titulo="Frota · km"
          valor={String(Math.round(frota?.kmTotal || frota?.abastecimento?.kmPercorrido || 0))}
          detalhe={
            frota?.abastecimento?.custoDieselPorKm != null || frota?.abastecimento?.custoPorKm != null
              ? `Diesel ${formatBRL(frota.abastecimento.custoDieselPorKm ?? frota.abastecimento.custoPorKm!)}/km` +
                (frota.abastecimento.custoTotalPorKm != null
                  ? ` · Total ${formatBRL(frota.abastecimento.custoTotalPorKm)}/km`
                  : '')
              : `${Math.round(frota?.litrosDiesel || 0)} L diesel`
          }
        />
      </dl>

      <RelatorioTransportesPainel />

      <Tabela
        titulo="Por propriedade"
        vazio="Nenhuma nota autorizada neste ano."
        linhas={porPropriedade.map((item) => [
          item.chave,
          formatBRL(item.receita),
          formatBRL(item.despesa),
          formatBRL(item.receita - item.despesa),
        ])}
        colunas={['Propriedade', 'Receitas', 'Despesas', 'Resultado']}
      />
      <Tabela
        titulo="Por mês"
        vazio="Nenhuma movimentação neste ano."
        linhas={porMes.map((item) => [
          item.nome,
          String(item.autorizadas),
          String(item.canceladas),
          formatBRL(item.receita),
          formatBRL(item.despesa),
        ])}
        colunas={['Mês', 'Autorizadas', 'Canceladas', 'Receitas', 'Despesas']}
      />

      <div className="mt-2 border-t border-border pt-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold">Relatório de Folha & Pagamentos (Motoristas / Equipe)</h2>
            <p className="text-xs text-muted-foreground">
              Lista consolidada para exportação — use o RH para gerar o recibo oficial de quitação.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportarRelatorioFolhaPdf()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 text-sm font-semibold text-amber-900 hover:bg-amber-50"
          >
            <Download className="size-4" /> Exportar Relatório PDF
          </button>
        </div>
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-semibold text-muted-foreground">Motorista</span>
            <select
              value={folhaMotoristaId}
              onChange={(e) => setFolhaMotoristaId(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="">Todos</option>
              {motoristas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-muted-foreground">Competência</span>
            <input
              type="month"
              value={folhaCompetencia}
              onChange={(e) => setFolhaCompetencia(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-muted-foreground">Status</span>
            <select
              value={folhaStatus}
              onChange={(e) => setFolhaStatus(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
            >
              <option value="Todos">Todos</option>
              <option value="Pago">Pago</option>
              <option value="A Pagar">A Pagar</option>
            </select>
          </label>
        </div>
        <dl className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Cartao titulo="Salário fixo" valor={formatBRL(folhaResumo.totalSalario)} detalhe="CLT / salário" />
          <Cartao
            titulo="Comissões"
            valor={formatBRL(folhaResumo.totalComissoes)}
            detalhe={`${folhaResumo.qtdFretesComissao} frete(s)`}
          />
          <Cartao titulo="Diárias" valor={formatBRL(folhaResumo.totalDiarias)} detalhe="Viagem" />
          <Cartao
            titulo="Vales / descontos"
            valor={formatBRL(folhaResumo.totalAdiantamentos)}
            detalhe="Adiantamentos"
          />
          <Cartao titulo="Líquido" valor={formatBRL(folhaResumo.liquido)} detalhe="Período filtrado" />
        </dl>
        {carregandoFolha ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando folha…
          </p>
        ) : (
          <Tabela
            titulo="Movimentações"
            vazio="Nenhum lançamento de folha/motorista no filtro."
            colunas={['Data', 'Motorista', 'Origem', 'Valor', 'Status']}
            linhas={folhaItens.map((item) => [
              formatDataBr(item.data),
              item.motoristaNome || item.funcionarioNome || '—',
              `${rotuloTipoFolha(item.tipo)}${item.descricao ? ` · ${item.descricao}` : ''}`,
              `${item.natureza === 'DESCONTO' ? '−' : '+'}${formatBRL(item.valor)}`,
              item.status === 'PAGO' ? 'Pago' : item.status === 'PENDENTE' ? 'A pagar' : item.status,
            ])}
          />
        )}
      </div>
    </section>
  )
}

function agrupar(
  lancamentos: {
    propriedadeId: string
    papel: 'receita' | 'despesa'
    valor: number
    origem?: 'nota' | 'financeiro'
  }[],
  nome: (item: {
    propriedadeId: string
    origem?: 'nota' | 'financeiro'
  }) => string,
) {
  const mapa = new Map<string, { receita: number; despesa: number }>()
  for (const item of lancamentos) {
    const chave = nome(item)
    const atual = mapa.get(chave) || { receita: 0, despesa: 0 }
    atual[item.papel] += item.valor
    mapa.set(chave, atual)
  }
  return [...mapa.entries()].map(([chave, valor]) => ({ chave, ...valor }))
}

function Cartao({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {titulo}
      </dt>
      <dd className="mt-1 text-xl font-black text-[#0F2537]">{valor}</dd>
      <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>
    </div>
  )
}

function Tabela({
  titulo,
  colunas,
  linhas,
  vazio,
}: {
  titulo: string
  colunas: string[]
  linhas: string[][]
  vazio: string
}) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-bold">{titulo}</h2>
      {linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">{vazio}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
                {colunas.map((coluna) => (
                  <th key={coluna} className="px-2 py-2 font-semibold">
                    {coluna}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((linha, linhaIdx) => (
                <tr key={`${linhaIdx}-${linha.join('|')}`} className="border-b border-border/70">
                  {linha.map((celula, index) => (
                    <td
                      key={`${index}-${celula}`}
                      className={`px-2 py-2 ${index === 0 ? 'font-semibold' : ''}`}
                    >
                      {celula}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
