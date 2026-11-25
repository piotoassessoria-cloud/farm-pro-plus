'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Banknote,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  UserRound,
  Wallet,
} from 'lucide-react'
import {
  AmountInput,
  Field,
  GhostButton,
  KpiCard,
  KpiGrid,
  Modal,
  NextButton,
  PageHeader,
  PageShell,
  Panel,
  PrimaryButton,
  RowIconActions,
  Toast,
} from '@/components/cadastro-ui'
import { FormField } from '@/components/ui/form-field'
import {
  BASES_COMISSAO,
  CARGOS_RH,
  TIPOS_CONTRATO_RH,
  TIPOS_REMUNERACAO,
  metricasRh,
  rotuloCargo,
  rotuloTipoContrato,
  rotuloTipoFolha,
  rotuloTipoRemuneracao,
  type ApontamentoDto,
  type FuncionarioDto,
  type MetricasRh,
} from '@/lib/rh'
import type { ItemFolhaDto } from '@/lib/rh'
import { formatBRL, formatDataBr, formatNumeroBr, hojeInputDate, numeroBr } from '@/lib/plantio'

type Aba = 'extrato' | 'lancamentos' | 'equipe'

type MotoristaOpt = {
  id: string
  nome: string
  cpf: string
  funcionarioId: string | null
  tipoRemuneracao?: string | null
  percentualComissao?: number | null
}

const metricasVazias: MetricasRh = {
  funcionarios: 0,
  diariasPendentes: 0,
  valorPendente: 0,
  valorPagoMes: 0,
}

function formFuncVazio() {
  return {
    nome: '',
    cpf: '',
    cargo: 'DIARISTA',
    tipoContrato: 'DIARISTA',
    valorDiaria: '',
    salarioFixo: '',
    tipoRemuneracao: 'FIXO_CLT',
    percentualComissao: '',
    baseComissao: 'FRETE_BRUTO',
    centroCustoId: '',
    safraId: '',
  }
}

function formLancVazio(funcionarioId = '') {
  return {
    funcionarioId,
    tipo: 'SALARIO_CLT',
    descricao: '',
    data: hojeInputDate(),
    valor: '',
  }
}

export default function RhPage() {
  const [aba, setAba] = useState<Aba>('extrato')
  const [funcionarios, setFuncionarios] = useState<FuncionarioDto[]>([])
  const [apontamentos, setApontamentos] = useState<ApontamentoDto[]>([])
  const [motoristas, setMotoristas] = useState<MotoristaOpt[]>([])
  const [itensFolha, setItensFolha] = useState<ItemFolhaDto[]>([])
  const [resumoFolha, setResumoFolha] = useState({
    totalSalario: 0,
    totalComissoes: 0,
    qtdFretesComissao: 0,
    totalDiarias: 0,
    totalAdiantamentos: 0,
    liquido: 0,
  })
  const [metricas, setMetricas] = useState<MetricasRh>(metricasVazias)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const [filtroFuncionario, setFiltroFuncionario] = useState('')
  const [filtroMotorista, setFiltroMotorista] = useState('')
  const [filtroCompetencia, setFiltroCompetencia] = useState(() => hojeInputDate().slice(0, 7))
  const [filtroDe, setFiltroDe] = useState('')
  const [filtroAte, setFiltroAte] = useState('')
  const [filtroStatus, setFiltroStatus] = useState('Todos')

  const [modalFunc, setModalFunc] = useState(false)
  const [editFunc, setEditFunc] = useState<FuncionarioDto | null>(null)
  const [formFunc, setFormFunc] = useState(formFuncVazio)
  const [erroFunc, setErroFunc] = useState(false)

  const [modalLanc, setModalLanc] = useState(false)
  const [formLanc, setFormLanc] = useState(formLancVazio)
  const [erroLanc, setErroLanc] = useState(false)
  const [fechando, setFechando] = useState(false)
  const [centros, setCentros] = useState<Array<{ id: string; nome: string; codigo: string }>>([])
  const [safras, setSafras] = useState<Array<{ id: string; nome: string }>>([])

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const rotuloCompetencia = useMemo(() => {
    const m = /^(\d{4})-(\d{2})$/.exec(filtroCompetencia)
    if (!m) return filtroCompetencia
    return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    })
  }, [filtroCompetencia])

  const funcionariosMotoristas = useMemo(
    () =>
      funcionarios.filter(
        (f) =>
          f.cargo === 'MOTORISTA' ||
          motoristas.some((m) => m.funcionarioId === f.id),
      ),
    [funcionarios, motoristas],
  )

  const carregarBase = useCallback(async () => {
    setCarregando(true)
    try {
      const [res, resC, resS] = await Promise.all([
        fetch('/api/rh', { cache: 'no-store' }),
        fetch('/api/cadastros/centros-custo?ativos=1', { cache: 'no-store' }),
        fetch('/api/plantio/safras', { cache: 'no-store' }),
      ])
      if (!res.ok) throw new Error('Não foi possível carregar o RH.')
      const dado = (await res.json()) as {
        funcionarios?: FuncionarioDto[]
        apontamentos?: ApontamentoDto[]
        metricas?: MetricasRh
      }
      const funcs = dado.funcionarios || []
      const apts = dado.apontamentos || []
      setFuncionarios(funcs)
      setApontamentos(apts)
      setMetricas(dado.metricas || metricasRh(funcs, apts))
      if (resC.ok) {
        const c = (await resC.json()) as { itens?: Array<{ id: string; nome: string; codigo: string }> }
        setCentros(c.itens || [])
      }
      if (resS.ok) {
        const s = (await resS.json()) as { safras?: Array<{ id: string; nome: string }> }
        setSafras(s.safras || [])
      }
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    } finally {
      setCarregando(false)
    }
  }, [avisar])

  const carregarExtrato = useCallback(async () => {
    try {
      const qs = new URLSearchParams()
      if (filtroMotorista) qs.set('motoristaId', filtroMotorista)
      else if (filtroFuncionario) qs.set('funcionarioId', filtroFuncionario)
      if (filtroCompetencia) qs.set('competencia', filtroCompetencia)
      if (filtroDe) qs.set('de', filtroDe)
      if (filtroAte) qs.set('ate', filtroAte)
      if (filtroStatus) qs.set('status', filtroStatus)
      const res = await fetch(`/api/rh/folha-motorista?${qs.toString()}`, { cache: 'no-store' })
      if (!res.ok) throw new Error('Não foi possível carregar o extrato.')
      const dado = (await res.json()) as {
        itens?: ItemFolhaDto[]
        resumo?: typeof resumoFolha
        motoristas?: MotoristaOpt[]
        funcionarios?: FuncionarioDto[]
      }
      setItensFolha(dado.itens || [])
      if (dado.resumo) setResumoFolha(dado.resumo)
      if (dado.motoristas) setMotoristas(dado.motoristas)
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar extrato.')
    }
  }, [avisar, filtroAte, filtroCompetencia, filtroDe, filtroFuncionario, filtroMotorista, filtroStatus])

  useEffect(() => {
    void carregarBase()
  }, [carregarBase])

  useEffect(() => {
    void carregarExtrato()
  }, [carregarExtrato])

  const cardsExtrato = useMemo(
    () => [
      {
        label: 'Salário fixo',
        valor: formatBRL(resumoFolha.totalSalario),
        icon: Banknote,
        tone: 'slate' as const,
      },
      {
        label: `Comissões (${resumoFolha.qtdFretesComissao} fretes)`,
        valor: formatBRL(resumoFolha.totalComissoes),
        icon: Wallet,
        tone: 'amber' as const,
      },
      {
        label: 'Diárias',
        valor: formatBRL(resumoFolha.totalDiarias),
        icon: CheckCircle2,
        tone: 'emerald' as const,
      },
      {
        label: 'Adiantamentos / Vales',
        valor: formatBRL(resumoFolha.totalAdiantamentos),
        icon: Banknote,
        tone: 'rose' as const,
      },
      {
        label: filtroStatus === 'Pago' ? 'Líquido recebido' : 'Líquido a receber',
        valor: formatBRL(resumoFolha.liquido),
        icon: UserRound,
        tone: 'emerald' as const,
      },
    ],
    [filtroStatus, resumoFolha],
  )

  function abrirFunc(item?: FuncionarioDto) {
    setEditFunc(item ?? null)
    setFormFunc(
      item
        ? {
            nome: item.nome,
            cpf: item.cpf || '',
            cargo: item.cargo || 'DIARISTA',
            tipoContrato: item.tipoContrato || 'DIARISTA',
            valorDiaria: item.valorDiaria != null ? formatNumeroBr(item.valorDiaria) : '',
            salarioFixo: item.salarioFixo != null ? formatNumeroBr(item.salarioFixo) : '',
            tipoRemuneracao: item.tipoRemuneracao || 'FIXO_CLT',
            percentualComissao:
              item.percentualComissao != null ? formatNumeroBr(item.percentualComissao) : '',
            baseComissao: item.baseComissao || 'FRETE_BRUTO',
            centroCustoId: item.centroCustoId || '',
            safraId: item.safraId || '',
          }
        : formFuncVazio(),
    )
    setErroFunc(false)
    setModalFunc(true)
  }

  async function salvarFunc() {
    if (!formFunc.nome.trim() || !formFunc.cargo || !formFunc.tipoContrato) {
      setErroFunc(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/rh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entidade: 'funcionario',
          dado: {
            id: editFunc?.id,
            nome: formFunc.nome.trim(),
            cpf: formFunc.cpf,
            cargo: formFunc.cargo,
            tipoContrato: formFunc.tipoContrato,
            valorDiaria: formFunc.valorDiaria === '' ? 0 : numeroBr(formFunc.valorDiaria),
            salarioFixo: formFunc.salarioFixo === '' ? 0 : numeroBr(formFunc.salarioFixo),
            tipoRemuneracao: formFunc.tipoRemuneracao,
            percentualComissao:
              formFunc.percentualComissao === '' ? 0 : numeroBr(formFunc.percentualComissao),
            baseComissao: formFunc.baseComissao,
            centroCustoId: formFunc.centroCustoId || null,
            safraId: formFunc.safraId || null,
          },
        }),
      })
      const json = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || !json.ok) throw new Error(json.erro || 'Falha ao salvar funcionário.')
      setModalFunc(false)
      avisar(editFunc ? 'Colaborador atualizado.' : 'Colaborador cadastrado.')
      await carregarBase()
      await carregarExtrato()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluirFunc(id: string, nome: string) {
    if (!window.confirm(`Excluir ${nome}?`)) return
    try {
      const res = await fetch(`/api/rh?entidade=funcionario&id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
      const json = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || !json.ok) throw new Error(json.erro || 'Falha ao excluir.')
      avisar('Colaborador excluído.')
      await carregarBase()
      await carregarExtrato()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  async function salvarLancamento() {
    const valor = numeroBr(formLanc.valor) || 0
    if (!formLanc.funcionarioId || !formLanc.data || valor <= 0) {
      setErroLanc(true)
      return
    }
    setSalvando(true)
    try {
      const mot = motoristas.find((m) => m.funcionarioId === formLanc.funcionarioId)
      const res = await fetch('/api/rh/folha-motorista', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'lancar',
          funcionarioId: formLanc.funcionarioId,
          motoristaId: mot?.id || null,
          tipo: formLanc.tipo,
          descricao: formLanc.descricao.trim(),
          data: formLanc.data,
          valor,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || !json.ok) throw new Error(json.erro || 'Falha ao lançar.')
      setModalLanc(false)
      avisar('Lançamento gravado na pré-folha.')
      await carregarExtrato()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao lançar.')
    } finally {
      setSalvando(false)
    }
  }

  async function quitarFolha() {
    const funcionarioId =
      filtroFuncionario ||
      motoristas.find((m) => m.id === filtroMotorista)?.funcionarioId ||
      ''
    if (!funcionarioId) {
      avisar('Selecione o motorista/colaborador para quitar a folha.')
      return
    }
    if (!filtroCompetencia) {
      avisar('Informe a competência (mês/ano).')
      return
    }
    if (
      !window.confirm(
        `Quitar / fechar folha de ${rotuloCompetencia} para o colaborador selecionado? O líquido será lançado no Financeiro (centro Frota).`,
      )
    ) {
      return
    }
    setFechando(true)
    try {
      const res = await fetch('/api/rh/folha-motorista', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'fechar',
          funcionarioId,
          competencia: filtroCompetencia,
          dataPagamento: hojeInputDate(),
        }),
      })
      const json = (await res.json()) as { ok?: boolean; erro?: string; mensagem?: string }
      if (!res.ok || !json.ok) throw new Error(json.erro || 'Falha ao fechar folha.')
      avisar(json.mensagem || 'Folha quitada.')
      await carregarExtrato()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao fechar folha.')
    } finally {
      setFechando(false)
    }
  }

  async function baixarRecibo() {
    const funcionarioId =
      filtroFuncionario ||
      motoristas.find((m) => m.id === filtroMotorista)?.funcionarioId ||
      ''
    if (!funcionarioId) {
      avisar('Selecione o motorista/colaborador para imprimir o recibo.')
      return
    }
    const qs = new URLSearchParams({ funcionarioId })
    if (filtroCompetencia) qs.set('competencia', filtroCompetencia)
    if (filtroDe) qs.set('de', filtroDe)
    if (filtroAte) qs.set('ate', filtroAte)
    if (filtroStatus) qs.set('status', filtroStatus)
    window.open(`/api/rh/folha-motorista/recibo?${qs.toString()}`, '_blank')
  }

  const abas: Array<{ id: Aba; label: string }> = [
    { id: 'extrato', label: 'Relatório & Extrato' },
    { id: 'lancamentos', label: 'Lançamentos & Fechamento' },
    { id: 'equipe', label: 'Equipe (Motoristas & Fazenda)' },
  ]

  return (
    <PageShell>
      <PageHeader
        title="RH & Folha"
        description="Extrato consolidado de motoristas e colaboradores — comissões de frete, diárias, vales e fechamento."
      />

      <div className="mb-4 flex flex-wrap gap-2 border-b border-border pb-2">
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setAba(a.id)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
              aba === a.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/60 text-muted-foreground hover:bg-muted'
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>

      {aba === 'extrato' || aba === 'lancamentos' ? (
        <Panel className="mb-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground">Motorista</span>
              <select
                value={filtroMotorista}
                onChange={(e) => {
                  const id = e.target.value
                  setFiltroMotorista(id)
                  const mot = motoristas.find((m) => m.id === id)
                  setFiltroFuncionario(mot?.funcionarioId || '')
                }}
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
              <span className="text-xs font-semibold text-muted-foreground">Colaborador (RH)</span>
              <select
                value={filtroFuncionario}
                onChange={(e) => {
                  setFiltroFuncionario(e.target.value)
                  setFiltroMotorista('')
                }}
                className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="">Todos</option>
                {funcionarios.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                    {f.cargo === 'MOTORISTA' ? ' · Motorista' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground">Competência (mês/ano)</span>
              <input
                type="month"
                value={filtroCompetencia}
                onChange={(e) => setFiltroCompetencia(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              />
              <span className="mt-0.5 block text-[11px] capitalize text-muted-foreground">
                {rotuloCompetencia}
              </span>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground">De (dd/mm/aaaa)</span>
              <input
                type="date"
                value={filtroDe}
                onChange={(e) => setFiltroDe(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground">Até</span>
              <input
                type="date"
                value={filtroAte}
                onChange={(e) => setFiltroAte(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted-foreground">Status</span>
              <select
                value={filtroStatus}
                onChange={(e) => setFiltroStatus(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="Todos">Todos</option>
                <option value="Pago">Pago</option>
                <option value="A Pagar">A Pagar</option>
              </select>
            </label>
          </div>
        </Panel>
      ) : null}

      {aba === 'extrato' ? (
        <>
          <KpiGrid cols={5}>
            {cardsExtrato.map((c) => (
              <KpiCard key={c.label} label={c.label} value={c.valor} icon={c.icon} tone={c.tone} />
            ))}
          </KpiGrid>

          <Panel className="mt-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Movimentações da folha</h2>
                <p className="text-sm text-muted-foreground">
                  Cronologia de salário, comissões de frete, diárias e vales.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <GhostButton onClick={() => void baixarRecibo()}>
                  <span className="inline-flex items-center gap-2">
                    <Download className="size-4" /> Gerar Recibo PDF
                  </span>
                </GhostButton>
                <PrimaryButton
                  onClick={() => void quitarFolha()}
                  disabled={fechando || (!filtroFuncionario && !filtroMotorista)}
                >
                  {fechando ? 'Quitando…' : 'Quitar / Fechar folha'}
                </PrimaryButton>
              </div>
            </div>

            {carregando ? (
              <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Carregando…
              </div>
            ) : itensFolha.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">
                Nenhuma movimentação no filtro atual. Cadastre fretes com comissão ou lance itens na aba
                Lançamentos.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-2 py-2 font-semibold">Data</th>
                      <th className="px-2 py-2 font-semibold">Origem</th>
                      <th className="px-2 py-2 font-semibold">Cliente / Rota</th>
                      <th className="px-2 py-2 font-semibold">Colaborador</th>
                      <th className="px-2 py-2 font-semibold text-right">Valor</th>
                      <th className="px-2 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itensFolha.map((item) => {
                      const credito = item.natureza !== 'DESCONTO'
                      return (
                        <tr key={item.id} className="border-b border-border/70">
                          <td className="px-2 py-3 whitespace-nowrap">{formatDataBr(item.data)}</td>
                          <td className="px-2 py-3">
                            <div className="font-semibold">{rotuloTipoFolha(item.tipo)}</div>
                            <div className="text-xs text-muted-foreground">{item.descricao}</div>
                            {item.veiculoPlaca ? (
                              <div className="text-xs text-muted-foreground">Placa {item.veiculoPlaca}</div>
                            ) : null}
                          </td>
                          <td className="px-2 py-3 text-muted-foreground">{item.clienteRota || '—'}</td>
                          <td className="px-2 py-3">
                            {item.motoristaNome || item.funcionarioNome || '—'}
                          </td>
                          <td
                            className={`px-2 py-3 text-right font-semibold tabular-nums ${
                              credito ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {credito ? '+' : '−'}
                            {formatBRL(item.valor)}
                          </td>
                          <td className="px-2 py-3">
                            {item.status === 'PAGO'
                              ? 'Pago'
                              : item.status === 'PENDENTE'
                                ? 'A pagar'
                                : item.status}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      ) : null}

      {aba === 'lancamentos' ? (
        <Panel>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Lançamentos & Fechamento</h2>
              <p className="text-sm text-muted-foreground">
                Salário, comissão avulsa, diária, vale/desconto e quitação do mês.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <PrimaryButton
                onClick={() => {
                  setFormLanc(formLancVazio(filtroFuncionario || funcionarios[0]?.id || ''))
                  setErroLanc(false)
                  setModalLanc(true)
                }}
              >
                <span className="inline-flex items-center gap-2">
                  <Plus className="size-4" /> Novo lançamento
                </span>
              </PrimaryButton>
              <NextButton
                onClick={() => void quitarFolha()}
                disabled={fechando || (!filtroFuncionario && !filtroMotorista)}
              >
                {fechando ? 'Quitando…' : 'Quitar folha do período'}
              </NextButton>
            </div>
          </div>

          <KpiGrid>
            {cardsExtrato.slice(0, 4).map((c) => (
              <KpiCard key={c.label} label={c.label} value={c.valor} icon={c.icon} tone={c.tone} />
            ))}
          </KpiGrid>

          <div className="mt-4 overflow-x-auto">
            {itensFolha.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">Sem lançamentos no filtro.</p>
            ) : (
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="px-2 py-2 font-semibold">Data</th>
                    <th className="px-2 py-2 font-semibold">Tipo</th>
                    <th className="px-2 py-2 font-semibold">Descrição</th>
                    <th className="px-2 py-2 font-semibold text-right">Valor</th>
                    <th className="px-2 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {itensFolha.map((item) => (
                    <tr key={item.id} className="border-b border-border/70">
                      <td className="px-2 py-3">{formatDataBr(item.data)}</td>
                      <td className="px-2 py-3 font-semibold">{rotuloTipoFolha(item.tipo)}</td>
                      <td className="px-2 py-3 text-muted-foreground">{item.descricao}</td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        {item.natureza === 'DESCONTO' ? '−' : '+'}
                        {formatBRL(item.valor)}
                      </td>
                      <td className="px-2 py-3">
                        {item.status === 'PAGO' ? 'Pago' : 'A pagar'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Panel>
      ) : null}

      {aba === 'equipe' ? (
        <>
          <KpiGrid>
            <KpiCard label="Colaboradores" value={String(metricas.funcionarios)} icon={UserRound} tone="slate" />
            <KpiCard
              label="Motoristas (Transportes)"
              value={String(motoristas.length)}
              icon={Wallet}
              tone="amber"
            />
            <KpiCard
              label="Diárias pendentes (fazenda)"
              value={String(metricas.diariasPendentes)}
              icon={Banknote}
              tone="rose"
            />
            <KpiCard
              label="Pago no mês (apontamentos)"
              value={formatBRL(metricas.valorPagoMes)}
              icon={CheckCircle2}
              tone="emerald"
            />
          </KpiGrid>

          <Panel className="mt-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Equipe</h2>
                <p className="text-sm text-muted-foreground">
                  Motoristas sincronizam com Transportes pelo CPF. Cargo Motorista usa centro Frota.
                </p>
              </div>
              <PrimaryButton onClick={() => abrirFunc()}>
                <span className="inline-flex items-center gap-2">
                  <Plus className="size-4" /> Novo colaborador
                </span>
              </PrimaryButton>
            </div>
            {carregando ? (
              <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Carregando…
              </div>
            ) : funcionarios.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">Nenhum colaborador cadastrado.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-2 py-2 font-semibold">Nome</th>
                      <th className="px-2 py-2 font-semibold">Cargo</th>
                      <th className="px-2 py-2 font-semibold">Contrato</th>
                      <th className="px-2 py-2 font-semibold">Remuneração</th>
                      <th className="px-2 py-2 font-semibold text-right">Salário / %</th>
                      <th className="px-2 py-2 font-semibold">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {funcionarios.map((f) => (
                      <tr key={f.id} className="border-b border-border/70">
                        <td className="px-2 py-3 font-semibold">{f.nome}</td>
                        <td className="px-2 py-3">{rotuloCargo(f.cargo)}</td>
                        <td className="px-2 py-3">{rotuloTipoContrato(f.tipoContrato)}</td>
                        <td className="px-2 py-3">
                          {rotuloTipoRemuneracao(f.tipoRemuneracao || 'FIXO_CLT')}
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums">
                          {Number(f.salarioFixo) > 0 ? formatBRL(Number(f.salarioFixo)) : '—'}
                          {Number(f.percentualComissao) > 0
                            ? ` · ${formatNumeroBr(Number(f.percentualComissao))}%`
                            : ''}
                        </td>
                        <td className="px-2 py-3">
                          <RowIconActions
                            onEdit={() => abrirFunc(f)}
                            onDelete={() => void excluirFunc(f.id, f.nome)}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {funcionariosMotoristas.length > 0 ? (
            <Panel className="mt-4">
              <h3 className="mb-2 text-base font-bold">Motoristas vinculados a Transportes</h3>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {motoristas.map((m) => (
                  <li key={m.id}>
                    {m.nome} · {rotuloTipoRemuneracao(m.tipoRemuneracao || 'COMISSAO_FRETE')}
                    {Number(m.percentualComissao) > 0
                      ? ` · ${formatNumeroBr(Number(m.percentualComissao))}%`
                      : ''}
                    {!m.funcionarioId ? ' · sem vínculo RH' : ''}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </>
      ) : null}

      {modalFunc ? (
        <Modal
          title={editFunc ? 'Editar colaborador' : 'Novo colaborador'}
          onClose={() => !salvando && setModalFunc(false)}
          footer={
            <>
              <GhostButton onClick={() => setModalFunc(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvarFunc()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <Field
              label="Nome"
              value={formFunc.nome}
              onChange={(nome) => setFormFunc((a) => ({ ...a, nome }))}
              required
              error={erroFunc && !formFunc.nome.trim()}
            />
            <Field
              label="CPF"
              value={formFunc.cpf}
              onChange={(cpf) => setFormFunc((a) => ({ ...a, cpf }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold">Cargo</span>
                <select
                  value={formFunc.cargo}
                  onChange={(e) => {
                    const cargo = e.target.value
                    setFormFunc((a) => ({
                      ...a,
                      cargo,
                      tipoRemuneracao:
                        cargo === 'MOTORISTA'
                          ? a.tipoRemuneracao === 'FIXO_CLT'
                            ? 'COMISSAO_FRETE'
                            : a.tipoRemuneracao
                          : a.tipoRemuneracao,
                    }))
                  }}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  {CARGOS_RH.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-semibold">Tipo de contrato</span>
                <select
                  value={formFunc.tipoContrato}
                  onChange={(e) => setFormFunc((a) => ({ ...a, tipoContrato: e.target.value }))}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  {TIPOS_CONTRATO_RH.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-sm font-semibold">Tipo de remuneração</span>
              <select
                value={formFunc.tipoRemuneracao}
                onChange={(e) => setFormFunc((a) => ({ ...a, tipoRemuneracao: e.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                {TIPOS_REMUNERACAO.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Valor diária">
                <AmountInput
                  value={formFunc.valorDiaria}
                  onChange={(valorDiaria) => setFormFunc((a) => ({ ...a, valorDiaria }))}
                />
              </FormField>
              <FormField label="Salário fixo">
                <AmountInput
                  value={formFunc.salarioFixo}
                  onChange={(salarioFixo) => setFormFunc((a) => ({ ...a, salarioFixo }))}
                />
              </FormField>
            </div>
            {(formFunc.cargo === 'MOTORISTA' ||
              formFunc.tipoRemuneracao === 'COMISSAO_FRETE' ||
              formFunc.tipoRemuneracao === 'MISTO') && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="% Comissão frete"
                  value={formFunc.percentualComissao}
                  onChange={(percentualComissao) =>
                    setFormFunc((a) => ({ ...a, percentualComissao }))
                  }
                />
                <label className="block">
                  <span className="text-sm font-semibold">Base da comissão</span>
                  <select
                    value={formFunc.baseComissao}
                    onChange={(e) => setFormFunc((a) => ({ ...a, baseComissao: e.target.value }))}
                    className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
                  >
                    {BASES_COMISSAO.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold">Centro de custo</span>
                <select
                  value={formFunc.centroCustoId}
                  onChange={(e) => setFormFunc((a) => ({ ...a, centroCustoId: e.target.value }))}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  <option value="">Padrão do cargo</option>
                  {centros.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm font-semibold">Safra</span>
                <select
                  value={formFunc.safraId}
                  onChange={(e) => setFormFunc((a) => ({ ...a, safraId: e.target.value }))}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
                >
                  <option value="">—</option>
                  {safras.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {formFunc.cargo === 'MOTORISTA' ? (
              <p className="text-xs text-muted-foreground">
                Cargo Motorista: sincroniza automaticamente com a lista de motoristas em Transportes.
              </p>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {modalLanc ? (
        <Modal
          title="Novo lançamento na folha"
          onClose={() => !salvando && setModalLanc(false)}
          footer={
            <>
              <GhostButton onClick={() => setModalLanc(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvarLancamento()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Lançar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <label className="block">
              <span className="text-sm font-semibold">Colaborador</span>
              <select
                value={formLanc.funcionarioId}
                onChange={(e) => setFormLanc((a) => ({ ...a, funcionarioId: e.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="">Selecione…</option>
                {funcionarios.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Tipo</span>
              <select
                value={formLanc.tipo}
                onChange={(e) => setFormLanc((a) => ({ ...a, tipo: e.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="SALARIO_CLT">Salário CLT</option>
                <option value="COMISSAO_AVULSA">Comissão avulsa</option>
                <option value="DIARIA">Diária</option>
                <option value="ADIANTAMENTO_VALE">Adiantamento / Vale (desconto)</option>
                <option value="OUTRO">Outro crédito</option>
              </select>
            </label>
            <Field
              label="Descrição"
              value={formLanc.descricao}
              onChange={(descricao) => setFormLanc((a) => ({ ...a, descricao }))}
            />
            <label className="block">
              <span className="text-sm font-semibold">Data</span>
              <input
                type="date"
                value={formLanc.data}
                onChange={(e) => setFormLanc((a) => ({ ...a, data: e.target.value }))}
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
              />
            </label>
            <FormField label="Valor" error={erroLanc && !(numeroBr(formLanc.valor) > 0)}>
              <AmountInput
                value={formLanc.valor}
                onChange={(valor) => setFormLanc((a) => ({ ...a, valor }))}
              />
            </FormField>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
