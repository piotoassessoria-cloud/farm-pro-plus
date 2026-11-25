'use client'

import { formatBRL, formatHa, type ApuracaoSafraDto, type ApuracaoTalhaoDto } from '@/lib/plantio'

function CardMetrica({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-base font-bold tabular-nums text-foreground sm:text-lg">{value}</p>
    </div>
  )
}

function fmtSc(valor: number) {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} sc`
}

function fmtScHa(valor: number) {
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} sc/ha`
}

export function ApuracaoPainelSafra({ apuracao }: { apuracao: ApuracaoSafraDto }) {
  return (
    <section className="rounded-2xl border border-border bg-muted/20 p-4">
      <div className="mb-3">
        <h3 className="text-sm font-bold text-foreground">Apuração — {apuracao.nome}</h3>
        <p className="text-xs text-muted-foreground">
          {apuracao.cultura} · custo real de insumos por hectare e saca
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <CardMetrica label="Área plantada" value={formatHa(apuracao.areaHa)} />
        <CardMetrica label="Custo insumos" value={formatBRL(apuracao.custoInsumos)} />
        <CardMetrica
          label="Custo / ha"
          value={apuracao.custoPorHa != null ? formatBRL(apuracao.custoPorHa) : '—'}
        />
        <CardMetrica
          label="Produtividade"
          value={apuracao.produtividadeScHa != null ? fmtScHa(apuracao.produtividadeScHa) : '—'}
        />
        <CardMetrica
          label="Custo / saca"
          value={apuracao.custoPorSaca != null ? formatBRL(apuracao.custoPorSaca) : '—'}
        />
      </div>
      {apuracao.volumeSacas > 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Colheita: {fmtSc(apuracao.volumeSacas)} ({apuracao.volumeKg.toLocaleString('pt-BR')} kg)
        </p>
      ) : null}
    </section>
  )
}

export function ApuracaoPainelTalhao({ apuracao }: { apuracao: ApuracaoTalhaoDto }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      <CardMetrica label="Área" value={formatHa(apuracao.areaHa)} />
      <CardMetrica label="Custo" value={formatBRL(apuracao.custoInsumos)} />
      <CardMetrica
        label="R$/ha"
        value={apuracao.custoPorHa != null ? formatBRL(apuracao.custoPorHa) : '—'}
      />
      <CardMetrica
        label="sc/ha"
        value={apuracao.produtividadeScHa != null ? fmtScHa(apuracao.produtividadeScHa) : '—'}
      />
      <CardMetrica
        label="R$/sc"
        value={apuracao.custoPorSaca != null ? formatBRL(apuracao.custoPorSaca) : '—'}
      />
    </div>
  )
}
