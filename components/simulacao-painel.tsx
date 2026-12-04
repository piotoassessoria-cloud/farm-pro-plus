'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Loader2, Receipt } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { formatBRL } from '@/lib/invoices'
import {
  LIMITE_DECLARACAO_RURAL,
  LIMITE_LCDPR,
  LIMITE_LIVRO_CAIXA,
  anoDaNota,
  anoDoLancamentoFinanceiro,
  apurarAtividadeRuralComFinanceiro,
  type FreteInternoRural,
} from '@/lib/atividade-rural'
import type { NotaFiscalEmitida } from '@/components/nota-fiscal/types'
import type { LancamentoDto } from '@/lib/financeiro'
import { ehFreteProprioFazenda, type ReceitaFreteDto } from '@/lib/transportes'
import { mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

export function SimulacaoPainel() {
  const [notas, setNotas] = useState<NotaFiscalEmitida[]>([])
  const [lancamentos, setLancamentos] = useState<LancamentoDto[]>([])
  const [fretesInternos, setFretesInternos] = useState<FreteInternoRural[]>([])
  const [ano, setAno] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let cancel = false
    async function carregar() {
      setCarregando(true)
      setErro('')
      try {
        const [resNotas, resFin, resFretes] = await Promise.all([
          fetch('/api/notas', { cache: 'no-store' }),
          fetch('/api/financeiro', { cache: 'no-store' }),
          fetch('/api/transportes/receitas', { cache: 'no-store' }),
        ])
        if (!resNotas.ok) throw new Error(await mensagemErroResposta(resNotas, 'Falha ao carregar notas.'))
        if (!resFin.ok) throw new Error(await mensagemErroResposta(resFin, 'Falha ao carregar financeiro.'))
        const listaNotas = (await resNotas.json()) as NotaFiscalEmitida[]
        const finJson = (await resFin.json()) as { lancamentos?: LancamentoDto[] }
        const fretesJson = resFretes.ok
          ? ((await resFretes.json()) as { receitas?: ReceitaFreteDto[] })
          : { receitas: [] }
        if (cancel) return
        setNotas(Array.isArray(listaNotas) ? listaNotas : [])
        setLancamentos(Array.isArray(finJson.lancamentos) ? finJson.lancamentos : [])
        const internos = (fretesJson.receitas || [])
          .filter((r) => ehFreteProprioFazenda(r.tipoOperacao))
          .map((r) => ({
            id: r.id,
            data: r.data,
            valor: Number(r.custoRateioInterno) || r.freteTotal || 0,
            descricao: `Frete Interno · ${r.veiculoPlaca}${r.produto ? ` — ${r.produto}` : ''}`,
          }))
        setFretesInternos(internos)
        setAno(String(new Date().getFullYear()))
      } catch (error) {
        if (!cancel) {
          setErro(mensagemErroCatch(error, 'Falha ao carregar simulação.'))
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
    for (const frete of fretesInternos) {
      const a = anoDoLancamentoFinanceiro({
        dataPagamento: frete.data,
        dataVencimento: frete.data,
        status: 'PAGO',
      })
      if (a) lista.add(a)
    }
    if (ano) lista.add(Number(ano))
    return [...lista].sort((a, b) => b - a)
  }, [notas, lancamentos, fretesInternos, ano])

  if (carregando || !ano) {
    return (
      <section className="flex items-center gap-2 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Carregando notas e financeiro do SQLite…
      </section>
    )
  }

  const apuracao = apurarAtividadeRuralComFinanceiro(
    notas,
    lancamentos,
    Number(ano),
    fretesInternos,
  )
  const livroMenor = apuracao.resultadoLivro <= apuracao.resultadoPresumido

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
      {erro ? <p className="text-sm text-destructive">{erro}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Regime de caixa da atividade rural: NF-e de venda autorizadas + despesas rurais
          pagas + frete próprio da fazenda. Frota comercial e espelhos de estoque/colheita
          ficam de fora do LCDPR.
        </p>
        <label className="relative">
          <span className="sr-only">Ano-calendário</span>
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

      <dl className="grid gap-3 md:grid-cols-2">
        <div
          className={`rounded-xl border px-4 py-3 ${
            livroMenor
              ? 'border-amber-200 bg-amber-50'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Livro caixa (atividade rural)
          </dt>
          <dd className="mt-1 text-2xl font-black text-[#0F2537]">
            {formatBRL(apuracao.resultadoLivro)}
          </dd>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatBRL(apuracao.receita)} de receita menos {formatBRL(apuracao.despesa)} de despesa.
            Só entra o que foi pago/recebido no ano. Frota comercial isolada abaixo.
          </p>
        </div>
        <div
          className={`rounded-xl border px-4 py-3 ${
            livroMenor
              ? 'border-slate-200 bg-slate-50'
              : 'border-amber-200 bg-amber-50'
          }`}
        >
          <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            20% da receita bruta
          </dt>
          <dd className="mt-1 text-2xl font-black text-[#0F2537]">
            {formatBRL(apuracao.resultadoPresumido)}
          </dd>
          <p className="mt-1 text-sm text-muted-foreground">
            A Receita Federal admite apurar o resultado por 20% da receita bruta. O livro caixa
            continua obrigatório quando a receita passa do limite.
          </p>
        </div>
      </dl>

      {apuracao.transporte.qtd > 0 ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50/60 px-4 py-3 text-sm">
          <p className="font-bold text-sky-900">
            Transporte / frota — apuração separada ({apuracao.transporte.qtd} lanç.)
          </p>
          <p className="mt-1 text-sky-800">
            Receitas {formatBRL(apuracao.transporte.receita)} · Despesas{' '}
            {formatBRL(apuracao.transporte.despesa)} — não entram no LCDPR da atividade rural.
          </p>
        </div>
      ) : null}

      <ul className="grid gap-2 text-sm">
        <Aviso
          ativo={apuracao.receita > LIMITE_DECLARACAO_RURAL}
          texto={`Receita bruta acima de ${formatBRL(LIMITE_DECLARACAO_RURAL)}: esse foi o limite de obrigatoriedade da declaração pela atividade rural no ano-calendário de 2025 (DIRPF 2026). A Receita pode atualizar o limite de ${ano}.`}
        />
        <Aviso
          ativo={apuracao.receita > LIMITE_LIVRO_CAIXA}
          texto={`Receita bruta acima de ${formatBRL(LIMITE_LIVRO_CAIXA)}: o livro caixa da atividade rural é obrigatório.`}
        />
        <Aviso
          ativo={apuracao.receita > LIMITE_LCDPR}
          texto={`Receita bruta acima de ${formatBRL(LIMITE_LCDPR)}: o Livro Caixa Digital do Produtor Rural (LCDPR) é enviado pelo e-CAC.`}
        />
      </ul>

      <div>
        <h2 className="mb-2 text-sm font-bold">Lançamentos que entraram na conta</h2>
        {apuracao.lancamentos.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Nenhuma nota ou lançamento neste ano"
            description="Importe NF-e ou registre títulos no Financeiro para montar a simulação de IR."
            className="rounded-xl border border-dashed border-border bg-muted/20 py-10"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
                  <th className="px-2 py-2 font-semibold">Origem</th>
                  <th className="px-2 py-2 font-semibold">Papel</th>
                  <th className="px-2 py-2 font-semibold">Valor</th>
                </tr>
              </thead>
              <tbody>
                {apuracao.lancamentos.map((item) => (
                  <tr key={item.id} className="border-b border-border/70">
                    <td className="px-2 py-2 font-semibold">
                      {item.origem === 'financeiro'
                        ? item.descricao || 'Financeiro'
                        : `${item.serie} / ${item.numero}`}
                    </td>
                    <td className="px-2 py-2">
                      {item.papel === 'receita' ? 'Receita' : 'Despesa'}
                      {item.valor < 0 ? ' (devolução)' : ''}
                    </td>
                    <td className="px-2 py-2">{formatBRL(item.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

function Aviso({ ativo, texto }: { ativo: boolean; texto: string }) {
  return (
    <li
      className={`rounded-lg border px-3 py-2 ${
        ativo
          ? 'border-amber-200 bg-amber-50 text-amber-900'
          : 'border-slate-200 bg-slate-50 text-muted-foreground'
      }`}
    >
      {texto}
    </li>
  )
}
