'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { PageShell, PageTitle, Panel, Toast } from '@/components/cadastro-ui'
import { TransportesSubnav } from '@/components/transportes/transportes-subnav'
import { formatBRL } from '@/lib/plantio'
import {
  CATEGORIAS_DESPESA_TRANSPORTE,
  hrefManutencaoPreventiva,
  rotuloAlertaKm,
  rotuloCategoriaDespesa,
  type DashboardTransportesDto,
  type MotoristaDto,
  type VeiculoDto,
} from '@/lib/transportes'

const resumoVazio: DashboardTransportesDto = {
  receitaTotal: 0,
  atendimentoInternoTotal: 0,
  qtdAtendimentoInterno: 0,
  despesaTotal: 0,
  investimentoTotal: 0,
  resultadoLiquido: 0,
  mediaFielKmL: null,
  consumoArlaPct: null,
  litrosDiesel: 0,
  litrosArla: 0,
  kmTotal: 0,
  qtdReceitas: 0,
  qtdDespesas: 0,
  qtdInvestimentos: 0,
  porCategoria: {},
  categorias: [],
  abastecimento: {
    mediaPorKm: null,
    custoDieselPorKm: null,
    custoTotalPorKm: null,
    custoPorKm: null,
    totalAbastecido: 0,
    totalLitros: 0,
    mediaPorLitro: null,
    kmPercorrido: 0,
    litrosTrecho: 0,
    valorTrecho: 0,
  },
  valorArla: 0,
  alertasPreventivas: 0,
  alertasPreventivasLista: [],
  alertasAet: 0,
}

function fmtNum(valor: number | null | undefined, casas = 2) {
  if (valor == null || Number.isNaN(valor)) return '—'
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

export default function TransportesDashboardPage() {
  const [resumo, setResumo] = useState<DashboardTransportesDto>(resumoVazio)
  const [veiculos, setVeiculos] = useState<VeiculoDto[]>([])
  const [motoristas, setMotoristas] = useState<MotoristaDto[]>([])
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [veiculoPlaca, setVeiculoPlaca] = useState('')
  const [motoristaNome, setMotoristaNome] = useState('')
  const [categoria, setCategoria] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const params = new URLSearchParams()
      if (de) params.set('de', de)
      if (ate) params.set('ate', ate)
      if (veiculoPlaca) params.set('veiculoPlaca', veiculoPlaca)
      if (motoristaNome) params.set('motoristaNome', motoristaNome)
      if (categoria) params.set('categoria', categoria)
      const qs = params.toString()
      const [resDash, resVeic, resMot] = await Promise.all([
        fetch(`/api/transportes/dashboard${qs ? `?${qs}` : ''}`, { cache: 'no-store' }),
        fetch('/api/transportes/veiculos', { cache: 'no-store' }),
        fetch('/api/transportes/motoristas', { cache: 'no-store' }),
      ])
      if (!resDash.ok) throw new Error('Não foi possível carregar o dashboard.')
      const dado = (await resDash.json()) as { resumo: DashboardTransportesDto }
      setResumo({ ...resumoVazio, ...(dado.resumo || {}), abastecimento: { ...resumoVazio.abastecimento, ...(dado.resumo?.abastecimento || {}) } })
      if (resVeic.ok) {
        const v = (await resVeic.json()) as { veiculos: VeiculoDto[] }
        setVeiculos(v.veiculos || [])
      }
      if (resMot.ok) {
        const m = (await resMot.json()) as { motoristas: MotoristaDto[] }
        setMotoristas(m.motoristas || [])
      }
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    } finally {
      setCarregando(false)
    }
  }, [avisar, de, ate, veiculoPlaca, motoristaNome, categoria])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const ab = resumo.abastecimento
  const kpisFinanceiro = [
    {
      label: 'Receita comercial',
      valor: formatBRL(resumo.receitaTotal),
      tom: 'text-emerald-700',
      hint: `${resumo.qtdReceitas} frete(s) de terceiros`,
    },
    {
      label: 'Atendimento interno (fazenda)',
      valor: formatBRL(resumo.atendimentoInternoTotal || 0),
      tom: 'text-teal-700',
      hint: `${resumo.qtdAtendimentoInterno || 0} frete(s) próprio(s) · conta como receita`,
    },
    { label: 'Custos operacionais', valor: formatBRL(resumo.despesaTotal), tom: 'text-amber-700' },
    {
      label: 'Investimentos (CAPEX)',
      valor: formatBRL(resumo.investimentoTotal || 0),
      tom: 'text-sky-700',
    },
    {
      label: 'Resultado líquido',
      valor: formatBRL(resumo.resultadoLiquido),
      tom: resumo.resultadoLiquido >= 0 ? 'text-emerald-700' : 'text-red-700',
      hint: 'Receita comercial + atendimento interno − custos',
    },
  ]

  const kpisAbastecimento = [
    {
      label: 'Média (km/L)',
      valor: ab.mediaPorKm != null ? `${fmtNum(ab.mediaPorKm)} km/L` : '—',
      hint: 'Km do trecho ÷ litros do trecho (tanque cheio → tanque cheio)',
    },
    {
      label: 'Custo diesel por km rodado',
      valor: ab.custoDieselPorKm != null ? formatBRL(ab.custoDieselPorKm) : '—',
      hint: 'Valor diesel do trecho ÷ km do trecho',
    },
    {
      label: 'Custo total por km rodado',
      valor: ab.custoTotalPorKm != null ? formatBRL(ab.custoTotalPorKm) : '—',
      hint: 'Custos da frota ÷ km do trecho (sem CAPEX e sem compra de milho)',
    },
    {
      label: 'Km percorrido (trecho)',
      valor: fmtNum(ab.kmPercorrido),
      hint: 'Soma dos Δ hodômetro entre tanques cheios',
    },
    {
      label: 'Litros no trecho',
      valor: fmtNum(ab.litrosTrecho ?? 0),
      hint: 'Litros após o 1º cheio até o último cheio do trecho',
    },
    {
      label: 'Valor diesel no trecho',
      valor: formatBRL(ab.valorTrecho ?? 0),
      hint: 'Base do custo diesel por km',
    },
    {
      label: 'Média por litro (período)',
      valor: ab.mediaPorLitro != null ? formatBRL(ab.mediaPorLitro) : '—',
      hint: 'Total R$ diesel ÷ litros comprados no filtro',
    },
    {
      label: 'Total comprado (período)',
      valor: formatBRL(ab.totalAbastecido),
      hint: 'Diesel + ARLA no filtro (pode incluir fora do trecho)',
    },
    {
      label: 'Litros comprados (período)',
      valor: fmtNum(ab.totalLitros),
      hint: 'Todos os abastecimentos diesel do filtro',
    },
  ]

  const categorias = resumo.categorias?.length
    ? resumo.categorias
    : Object.entries(resumo.porCategoria).map(([cat, valor]) => ({
        categoria: cat,
        valor,
        qtd: 0,
        litros: 0,
        percentual: resumo.despesaTotal > 0 ? (valor / resumo.despesaTotal) * 100 : 0,
      }))

  return (
    <PageShell>
      <PageTitle>Dashboard de Transportes</PageTitle>
      <TransportesSubnav />

      <Panel>
        <p className="mb-3 text-sm text-muted-foreground">
          Filtre por período, veículo, motorista e categoria de custo. Média (km/L) e custo/km usam o
          método tanque cheio → tanque cheio; a tabela de categorias respeita o filtro de categoria.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block">
            <span className="text-sm font-semibold">De</span>
            <input
              type="date"
              value={de}
              onChange={(e) => setDe(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Até</span>
            <input
              type="date"
              value={ate}
              onChange={(e) => setAte(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Veículo</span>
            <select
              value={veiculoPlaca}
              onChange={(e) => setVeiculoPlaca(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
            >
              <option value="">Todos</option>
              {veiculos.map((v) => (
                <option key={v.id} value={v.placa}>
                  {v.placa} — {v.modelo}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Motorista</span>
            <select
              value={motoristaNome}
              onChange={(e) => setMotoristaNome(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
            >
              <option value="">Todos</option>
              {motoristas.map((m) => (
                <option key={m.id} value={m.nome}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Categoria de custo</span>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
            >
              <option value="">Todas</option>
              {CATEGORIAS_DESPESA_TRANSPORTE.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Panel>

      {carregando ? (
        <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Carregando…
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {kpisFinanceiro.map((card) => (
              <div key={card.label} className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{card.label}</p>
                <p className={`mt-2 text-2xl font-bold ${card.tom}`}>{card.valor}</p>
                {'hint' in card && card.hint ? (
                  <p className="mt-1 text-xs text-muted-foreground">{card.hint}</p>
                ) : null}
              </div>
            ))}
          </div>
          {resumo.qtdInvestimentos > 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Investimento não entra no resultado líquido ({resumo.qtdInvestimentos} lançamento
              {resumo.qtdInvestimentos === 1 ? '' : 's'} · CAPEX).
            </p>
          ) : null}

          <Panel className={resumo.alertasPreventivas > 0 ? 'border-amber-300/80 bg-amber-50/50' : undefined}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold uppercase tracking-wide">
                Alertas preventivos · {resumo.alertasPreventivas}
              </p>
              <Link
                href={hrefManutencaoPreventiva(veiculoPlaca || null, true)}
                className="text-sm font-semibold text-primary hover:underline"
              >
                Abrir manutenção
              </Link>
            </div>
            {(resumo.alertasPreventivasLista || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum alerta Vencido/Próximo na conta ativa.</p>
            ) : (
              <ul className="divide-y divide-border">
                {(resumo.alertasPreventivasLista || []).map((item) => (
                  <li key={item.id}>
                    <Link
                      href={hrefManutencaoPreventiva(item.placa, true)}
                      className="flex flex-col gap-1 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {item.placa} · {item.itemServico}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {rotuloAlertaKm(item.alerta)} · {item.rotuloRestante}
                        </p>
                      </div>
                      <span
                        className={`w-fit rounded px-2 py-0.5 text-xs font-bold ${
                          item.alerta === 'VENCIDO'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.rotuloRestante}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {resumo.alertasAet > 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">AET em alerta: {resumo.alertasAet}</p>
            ) : null}
          </Panel>

          <Panel>
            <p className="mb-3 text-sm font-bold uppercase tracking-wide">Abastecimento (Diesel / ARLA)</p>
            <div className="divide-y divide-border">
              {kpisAbastecimento.map((item) => (
                <div key={item.label} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-bold uppercase tracking-wide">{item.label}</p>
                    {item.hint ? <p className="mt-0.5 text-xs font-normal normal-case text-muted-foreground">{item.hint}</p> : null}
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">{item.valor}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Custo diesel/km = valor diesel do trecho ÷ km. Custo total/km = custos da frota ÷ km
              (mesmo km do trecho; CAPEX e compra de milho não entram). Totais do período podem incluir
              o 1º tanque e abastecimentos fora do trecho.
              {' '}ARLA: {fmtNum(resumo.litrosArla)} L · {formatBRL(resumo.valorArla)}
              {resumo.consumoArlaPct != null ? ` · ${fmtNum(resumo.consumoArlaPct, 1)}% do diesel` : ''}
            </p>
          </Panel>

          <Panel>
            <p className="mb-3 text-sm font-bold">Custos por categoria</p>
            {categorias.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem despesas no filtro atual.</p>
            ) : (
              <>
                <ul className="grid gap-3 sm:hidden">
                  {categorias.map((item) => {
                    const ehInvest = item.categoria === 'INVESTIMENTO'
                    return (
                      <li
                        key={item.categoria}
                        className={`rounded-2xl border border-border bg-card p-4 ${
                          ehInvest ? 'text-sky-700' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="min-w-0 text-sm font-bold">
                            {rotuloCategoriaDespesa(item.categoria)}
                            {ehInvest ? ' · fora do resultado' : ''}
                          </p>
                          <p className="shrink-0 text-sm font-bold tabular-nums">
                            {formatBRL(item.valor)}
                          </p>
                        </div>
                        <dl className="mt-3 space-y-1 text-xs">
                          <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">Lançamentos</dt>
                            <dd className="font-semibold">{item.qtd}</dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">Litros</dt>
                            <dd className="font-semibold">
                              {item.litros > 0 ? fmtNum(item.litros) : '—'}
                            </dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt className="text-muted-foreground">% do total</dt>
                            <dd className="font-semibold">
                              {ehInvest ? '—' : `${fmtNum(item.percentual, 1)}%`}
                            </dd>
                          </div>
                        </dl>
                      </li>
                    )
                  })}
                  <li className="rounded-2xl border border-border bg-muted/40 p-4">
                    <div className="flex justify-between gap-3 text-sm font-bold">
                      <span>Total custos (sem investimento)</span>
                      <span className="tabular-nums">{formatBRL(resumo.despesaTotal)}</span>
                    </div>
                    {(resumo.investimentoTotal || 0) > 0 ? (
                      <div className="mt-2 flex justify-between gap-3 text-sm text-sky-700">
                        <span>Investimentos</span>
                        <span className="font-semibold tabular-nums">
                          {formatBRL(resumo.investimentoTotal || 0)}
                        </span>
                      </div>
                    ) : null}
                  </li>
                </ul>
                <div className="hidden overflow-x-auto sm:block">
                  <table className="min-w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="px-2 py-2 font-semibold">Categoria</th>
                        <th className="px-2 py-2 font-semibold">Lançamentos</th>
                        <th className="px-2 py-2 font-semibold">Litros</th>
                        <th className="px-2 py-2 font-semibold">% do total</th>
                        <th className="px-2 py-2 font-semibold text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categorias.map((item) => {
                        const ehInvest = item.categoria === 'INVESTIMENTO'
                        return (
                          <tr
                            key={item.categoria}
                            className={`border-b border-border/70 ${ehInvest ? 'text-sky-700' : ''}`}
                          >
                            <td className="px-2 py-3 font-semibold">
                              {rotuloCategoriaDespesa(item.categoria)}
                              {ehInvest ? ' · fora do resultado' : ''}
                            </td>
                            <td className="px-2 py-3">{item.qtd}</td>
                            <td className="px-2 py-3">
                              {item.litros > 0 ? fmtNum(item.litros) : '—'}
                            </td>
                            <td className="px-2 py-3">
                              {ehInvest ? '—' : `${fmtNum(item.percentual, 1)}%`}
                            </td>
                            <td className="px-2 py-3 text-right font-semibold">
                              {formatBRL(item.valor)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td className="px-2 py-3 font-bold" colSpan={4}>
                          Total custos (sem investimento)
                        </td>
                        <td className="px-2 py-3 text-right font-bold">
                          {formatBRL(resumo.despesaTotal)}
                        </td>
                      </tr>
                      {(resumo.investimentoTotal || 0) > 0 ? (
                        <tr>
                          <td className="px-2 py-2 text-sky-700" colSpan={4}>
                            Investimentos (fora do resultado)
                          </td>
                          <td className="px-2 py-2 text-right font-semibold text-sky-700">
                            {formatBRL(resumo.investimentoTotal || 0)}
                          </td>
                        </tr>
                      ) : null}
                    </tfoot>
                  </table>
                </div>
              </>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              {resumo.qtdReceitas} frete(s) · {resumo.qtdDespesas} custo(s) ·{' '}
              {resumo.qtdInvestimentos || 0} investimento(s) · AET {resumo.alertasAet}
            </p>
          </Panel>
        </>
      )}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
