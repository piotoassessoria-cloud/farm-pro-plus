'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import { BtnOutline, BtnPrimary, InputDataBR, KpiCard, KpiGrid } from '@/components/padrao'
import { formatBRL } from '@/lib/invoices'
import { hojeInputDate } from '@/lib/plantio'
import { gerarRelatorioTransportesPdf } from '@/lib/relatorio-transportes-pdf'
import type { RelatorioTransportesDto } from '@/lib/relatorio-transportes'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

function inicioMes(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

function fimMes(d = new Date()) {
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return hojeInputDate(last)
}

function addDiasIso(iso: string, dias: number) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + dias)
  return hojeInputDate(dt)
}

function formatDataBrIso(iso: string) {
  const [a, m, d] = String(iso || '').slice(0, 10).split('-')
  if (!a || !m || !d) return iso
  return `${d}/${m}/${a}`
}

type FiltroExtrato = 'todos' | 'receitas' | 'custos'

export function RelatorioTransportesPainel() {
  const [dataInicio, setDataInicio] = useState(() => inicioMes())
  const [dataFim, setDataFim] = useState(() => hojeInputDate())
  const [veiculoId, setVeiculoId] = useState('')
  const [motoristaId, setMotoristaId] = useState('')
  const [relatorio, setRelatorio] = useState<RelatorioTransportesDto | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [exportando, setExportando] = useState(false)
  const [exportandoExcel, setExportandoExcel] = useState(false)
  const [filtroExtrato, setFiltroExtrato] = useState<FiltroExtrato>('todos')

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const qs = new URLSearchParams({
        dataInicio,
        dataFim,
      })
      if (veiculoId) qs.set('veiculoId', veiculoId)
      if (motoristaId) qs.set('motoristaId', motoristaId)
      const res = await fetch(`/api/relatorios/transportes?${qs.toString()}`, { cache: 'no-store' })
      const json = (await res.json()) as { ok?: boolean; relatorio?: RelatorioTransportesDto; erro?: string }
      if (!res.ok || json.ok === false || !json.relatorio) {
        throw new Error(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Falha ao carregar o relatório de transportes.')),
        )
      }
      setRelatorio(json.relatorio)
    } catch (error) {
      setRelatorio(null)
      setErro(mensagemErroCatch(error, 'Falha ao carregar o relatório.'))
    } finally {
      setCarregando(false)
    }
  }, [dataFim, dataInicio, motoristaId, veiculoId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const atalho = (tipo: 'mes' | 'passado' | '30' | '2026') => {
    const hoje = new Date()
    if (tipo === 'mes') {
      setDataInicio(inicioMes(hoje))
      setDataFim(hojeInputDate(hoje))
      return
    }
    if (tipo === 'passado') {
      const ref = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)
      setDataInicio(inicioMes(ref))
      setDataFim(fimMes(ref))
      return
    }
    if (tipo === '30') {
      const ate = hojeInputDate(hoje)
      setDataFim(ate)
      setDataInicio(addDiasIso(ate, -29))
      return
    }
    setDataInicio('2026-01-01')
    setDataFim(hoje.getFullYear() === 2026 ? hojeInputDate(hoje) : '2026-12-31')
  }

  async function exportarPdf() {
    if (!relatorio) return
    setExportando(true)
    try {
      const bytes = await gerarRelatorioTransportesPdf(relatorio)
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `relatorio-transportes-${relatorio.dataInicio}_${relatorio.dataFim}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao exportar o PDF.')
    } finally {
      setExportando(false)
    }
  }

  async function exportarExcel() {
    setExportandoExcel(true)
    setErro('')
    try {
      const qs = new URLSearchParams({ dataInicio, dataFim })
      if (veiculoId) qs.set('veiculoId', veiculoId)
      if (motoristaId) qs.set('motoristaId', motoristaId)
      const res = await fetch(`/api/relatorios/transportes/excel?${qs.toString()}`, {
        cache: 'no-store',
      })
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { erro?: string } | null
        throw new Error(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Falha ao exportar a planilha.')),
        )
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `relatorio-transportes-${dataInicio}_${dataFim}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      setErro(error instanceof Error ? error.message : 'Falha ao exportar a planilha.')
    } finally {
      setExportandoExcel(false)
    }
  }

  const movimentosFiltrados = useMemo(() => {
    const lista = relatorio?.movimentos || []
    if (filtroExtrato === 'receitas') return lista.filter((m) => m.tipo === 'receita')
    if (filtroExtrato === 'custos') return lista.filter((m) => m.tipo === 'custo')
    return lista
  }, [filtroExtrato, relatorio])

  const k = relatorio?.kpis
  const margemPositiva = (k?.resultadoLiquido || 0) >= 0

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[#1d201f]">
            Relatório de Receitas e Custos de Transportes
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Consolidação por período, placa e motorista (conta ativa). Fretes + CT-e emitidos sem frete
            vinculado; custos operacionais da frota.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BtnOutline tone="amber" onClick={() => void exportarExcel()} disabled={exportandoExcel || carregando}>
            {exportandoExcel ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="size-4" />
            )}
            Exportar Planilha (.xlsx)
          </BtnOutline>
          <BtnPrimary onClick={() => void exportarPdf()} disabled={!relatorio || exportando || carregando}>
            {exportando ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Exportar PDF Transportes
          </BtnPrimary>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-[#e4e6e4] bg-[#fafbfa] p-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs font-medium text-[#5b625f]">
          Data inicial
          <InputDataBR value={dataInicio} onChange={setDataInicio} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[#5b625f]">
          Data final
          <InputDataBR value={dataFim} onChange={setDataFim} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[#5b625f]">
          Veículo / Placa
          <select
            value={veiculoId}
            onChange={(e) => setVeiculoId(e.target.value)}
            className="h-10 rounded-lg border border-input bg-card px-3 text-sm text-[#1d201f]"
          >
            <option value="">Todos os veículos</option>
            {(relatorio?.filtros.veiculos || []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.placa} · {v.modelo}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-[#5b625f]">
          Motorista
          <select
            value={motoristaId}
            onChange={(e) => setMotoristaId(e.target.value)}
            className="h-10 rounded-lg border border-input bg-card px-3 text-sm text-[#1d201f]"
          >
            <option value="">Todos os motoristas</option>
            {(relatorio?.filtros.motoristas || []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['mes', 'Este mês'],
            ['passado', 'Mês passado'],
            ['30', 'Últimos 30 dias'],
            ['2026', 'Ano 2026'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => atalho(id)}
            className="h-9 rounded-full border border-[#d8dcd9] bg-white px-3 text-xs font-semibold text-[#3d4441] hover:bg-[#f4f5f4]"
          >
            {label}
          </button>
        ))}
      </div>

      {erro ? <p className="text-sm text-destructive">{erro}</p> : null}
      {carregando ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Calculando período…
        </p>
      ) : null}

      {k ? (
        <>
          <p className="text-xs text-muted-foreground">
            Período {formatDataBrIso(relatorio!.dataInicio)} a {formatDataBrIso(relatorio!.dataFim)}
            {relatorio?.veiculoPlaca ? ` · ${relatorio.veiculoPlaca}` : ''}
            {relatorio?.motoristaNome ? ` · ${relatorio.motoristaNome}` : ''}
          </p>

          <KpiGrid>
            <KpiCard
              label="Receita de Fretes"
              value={formatBRL(k.receitaTotal)}
              subtitle="Fretes + CT-e sem duplicar"
              tone="emerald"
            />
            <KpiCard
              label="Custos Operacionais"
              value={formatBRL(k.custoTotal)}
              subtitle="Sem investimentos (CAPEX)"
              tone="amber"
            />
            <KpiCard
              label="Resultado Líquido"
              value={formatBRL(k.resultadoLiquido)}
              subtitle={
                k.margemPercentual == null
                  ? 'Sem receita no período'
                  : `Margem ${k.margemPercentual.toFixed(1)}% · ${margemPositiva ? 'Positivo' : 'Negativo'}`
              }
              tone={margemPositiva ? 'emerald' : 'rose'}
            />
            <KpiCard
              label="Eficiência"
              value={`${Math.round(k.kmRodado).toLocaleString('pt-BR')} km`}
              subtitle={[
                k.mediaKmPorLitro != null ? `${k.mediaKmPorLitro.toFixed(2)} km/L` : null,
                k.custoTotalPorKm != null ? `${formatBRL(k.custoTotalPorKm)}/km` : null,
                `${Math.round(k.litrosAbastecidos)} L diesel`,
              ]
                .filter(Boolean)
                .join(' · ')}
              tone="sky"
            />
          </KpiGrid>

          <div className="grid gap-4 xl:grid-cols-2">
            <Quadro titulo="Quadro 1 — Custos por Categoria">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-[#e4e6e4] text-xs text-[#5b625f]">
                    <tr>
                      <th className="px-2 py-2 font-semibold">Categoria</th>
                      <th className="px-2 py-2 font-semibold">R$</th>
                      <th className="px-2 py-2 font-semibold">% custo</th>
                      <th className="px-2 py-2 font-semibold">% receita</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relatorio!.porCategoria.map((c) => (
                      <tr key={c.id} className="border-b border-[#f0f1f0]">
                        <td className="px-2 py-2">
                          <div className="font-medium text-[#1d201f]">{c.label}</div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded bg-[#eef0ef]">
                            <div
                              className="h-full rounded bg-[#5b8f6b]"
                              style={{ width: `${Math.min(100, Math.max(0, c.percentualReceita))}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-2 py-2 whitespace-nowrap">{formatBRL(c.valor)}</td>
                        <td className="px-2 py-2">{c.percentualCusto.toFixed(1)}%</td>
                        <td className="px-2 py-2">{c.percentualReceita.toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Quadro>

            <Quadro titulo="Quadro 2 — Resultado por Veículo (Placa)">
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-[#e4e6e4] text-xs text-[#5b625f]">
                    <tr>
                      <th className="px-2 py-2 font-semibold">Placa</th>
                      <th className="px-2 py-2 font-semibold">KM</th>
                      <th className="px-2 py-2 font-semibold">Receita</th>
                      <th className="px-2 py-2 font-semibold">Diesel</th>
                      <th className="px-2 py-2 font-semibold">Manut.</th>
                      <th className="px-2 py-2 font-semibold">Motorista</th>
                      <th className="px-2 py-2 font-semibold">Outros</th>
                      <th className="px-2 py-2 font-semibold">Resultado</th>
                      <th className="px-2 py-2 font-semibold">R$/km</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relatorio!.porVeiculo.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-2 py-4 text-sm text-muted-foreground">
                          Sem movimentação de veículos no período.
                        </td>
                      </tr>
                    ) : (
                      relatorio!.porVeiculo.map((v) => (
                        <tr key={v.placa} className="border-b border-[#f0f1f0]">
                          <td className="px-2 py-2 font-semibold">{v.placa || '-'}</td>
                          <td className="px-2 py-2">{Math.round(v.kmRodado).toLocaleString('pt-BR')}</td>
                          <td className="px-2 py-2 whitespace-nowrap">{formatBRL(v.receita)}</td>
                          <td className="px-2 py-2 whitespace-nowrap">{formatBRL(v.diesel)}</td>
                          <td className="px-2 py-2 whitespace-nowrap">{formatBRL(v.manutencao)}</td>
                          <td className="px-2 py-2 whitespace-nowrap">{formatBRL(v.motorista)}</td>
                          <td className="px-2 py-2 whitespace-nowrap">{formatBRL(v.outros)}</td>
                          <td
                            className={`px-2 py-2 whitespace-nowrap font-semibold ${
                              v.resultadoLiquido >= 0 ? 'text-[#2f6b45]' : 'text-[#a33b3b]'
                            }`}
                          >
                            {formatBRL(v.resultadoLiquido)}
                          </td>
                          <td className="px-2 py-2 whitespace-nowrap">
                            {v.custoPorKm == null ? '-' : formatBRL(v.custoPorKm)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Quadro>
          </div>

          <Quadro titulo="Quadro 3 — Extrato Cronológico de Movimentações">
            <div className="mb-3 flex flex-wrap gap-2">
              {(
                [
                  ['todos', 'Todos'],
                  ['receitas', 'Somente Receitas'],
                  ['custos', 'Somente Custos'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroExtrato(id)}
                  className={`h-9 rounded-full px-3 text-xs font-semibold ${
                    filtroExtrato === id
                      ? 'bg-[#1d201f] text-white'
                      : 'border border-[#d8dcd9] bg-white text-[#3d4441]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-[#e4e6e4] text-xs text-[#5b625f]">
                  <tr>
                    <th className="px-2 py-2 font-semibold">Data</th>
                    <th className="px-2 py-2 font-semibold">Tipo</th>
                    <th className="px-2 py-2 font-semibold">Placa</th>
                    <th className="px-2 py-2 font-semibold">Motorista</th>
                    <th className="px-2 py-2 font-semibold">Categoria / Descrição</th>
                    <th className="px-2 py-2 font-semibold">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {movimentosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-2 py-4 text-sm text-muted-foreground">
                        Nenhuma movimentação neste filtro.
                      </td>
                    </tr>
                  ) : (
                    movimentosFiltrados.map((m) => (
                      <tr key={m.id} className="border-b border-[#f0f1f0]">
                        <td className="px-2 py-2 whitespace-nowrap">{formatDataBrIso(m.data)}</td>
                        <td className="px-2 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              m.tipo === 'receita'
                                ? 'bg-[#e7f5ec] text-[#2f6b45]'
                                : 'bg-[#fdeeee] text-[#a33b3b]'
                            }`}
                          >
                            {m.tipo === 'receita' ? 'Receita' : 'Custo'}
                          </span>
                        </td>
                        <td className="px-2 py-2">{m.placa || '-'}</td>
                        <td className="px-2 py-2">{m.motorista || '-'}</td>
                        <td className="px-2 py-2">
                          <div className="font-medium text-[#1d201f]">{m.categoria}</div>
                          <div className="text-xs text-[#5b625f]">{m.descricao}</div>
                        </td>
                        <td className="px-2 py-2 whitespace-nowrap font-semibold">{formatBRL(m.valor)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Quadro>
        </>
      ) : null}
    </section>
  )
}

function Quadro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-[#e4e6e4] bg-white p-4">
      <h3 className="mb-3 text-sm font-bold text-[#1d201f]">{titulo}</h3>
      {children}
    </div>
  )
}
