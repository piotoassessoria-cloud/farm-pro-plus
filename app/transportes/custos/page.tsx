'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Fuel, Loader2, Plus, Wallet } from 'lucide-react'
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
import {
  InputDataBR,
  LancamentoFormGrid,
  StatusBadge,
  TD_LANCAMENTO,
  TD_LANCAMENTO_ACOES,
  TD_LANCAMENTO_NUM,
  TH_LANCAMENTO,
} from '@/components/padrao'
import { FormField } from '@/components/ui/form-field'
import { CategoriaRapidoModal, MotoristaRapidoModal, VeiculoRapidoModal } from '@/components/cadastro-rapido-modals'
import { SelectComMais } from '@/components/select-com-mais'
import { ArquivoLocalMultiField, listaArquivosValor } from '@/components/transportes/arquivo-local'
import { TransportesSubnav } from '@/components/transportes/transportes-subnav'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'
import { buscarSessao } from '@/lib/auth-client'
import { formatBRL, formatDataBr, formatNumeroBr, hojeInputDate, numeroBr, paraInputDate } from '@/lib/plantio'
import {
  SISTEMAS_PREVENTIVA,
  STATUS_PAGAMENTO_CUSTO,
  TIPOS_MANUTENCAO,
  calcularKmPorLitro,
  ehManutencaoPorValidade,
  fechadoDeStatusPagamento,
  CATEGORIAS_DESPESA_TRANSPORTE,
  categoriaDespesaCorrespondeFiltro,
  listarCategoriasDespesaAgrupadas,
  montarOpcoesCategoriaCustos,
  normalizarCategoriaFiltro,
  rotuloCategoriaDespesa,
  rotuloStatusPagamentoCusto,
  rotuloTipoManutencao,
  statusPagamentoDeFechado,
  type AbastecimentoDto,
  type DespesaTransporteDto,
  type MotoristaDto,
  type StatusPagamentoCusto,
  type VeiculoDto,
} from '@/lib/transportes'

/** Sempre inclui a lista padrão completa (Milho incluso) + extras/usadas. */
function opcoesFiltroCategoria(
  dinamicas: { value: string; label: string }[],
): { value: string; label: string }[] {
  const saida: { value: string; label: string }[] = []
  const visto = new Set<string>()
  const push = (value: string, label: string) => {
    const chave = normalizarCategoriaFiltro(value)
    if (!value || visto.has(chave)) return
    visto.add(chave)
    saida.push({ value, label })
  }
  for (const c of CATEGORIAS_DESPESA_TRANSPORTE) push(c.value, c.label)
  for (const c of dinamicas) push(c.value, c.label)
  return saida
}

type CentroFazendaOpt = { id: string; nome: string }
type SafraOpt = { id: string; nome: string }

function formVazio() {
  return {
    data: hojeInputDate(),
    detalheDespesa: '',
    qtd: '1',
    valor: '',
    valorLitro: '',
    hodometroKm: '',
    veiculoPlaca: '',
    motoristaId: '',
    comprovante: [] as string[],
    reciboArquivo: [] as string[],
    ordemServicoArquivo: [] as string[],
    reciboNf: '',
    categoria: 'DIESEL',
    tipoManutencao: 'PREVENTIVA',
    sistemaPreventiva: 'MOTOR',
    kmTroca: '',
    validadeEm: '',
    codigoViagem: '',
    tanqueCheio: true,
    statusPagamento: 'A_PAGAR' as StatusPagamentoCusto,
    ratearParaFazenda: false,
    centroCustoFazendaId: '',
    safraId: '',
  }
}

export default function TransportesCustosPage() {
  const [despesas, setDespesas] = useState<DespesaTransporteDto[]>([])
  const [abastecimentos, setAbastecimentos] = useState<AbastecimentoDto[]>([])
  const [veiculos, setVeiculos] = useState<VeiculoDto[]>([])
  const [motoristas, setMotoristas] = useState<MotoristaDto[]>([])
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroPlaca, setFiltroPlaca] = useState('')
  const [filtroMotorista, setFiltroMotorista] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<DespesaTransporteDto | null>(null)
  const [form, setForm] = useState(() => formVazio())
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [modalVeiculo, setModalVeiculo] = useState(false)
  const [modalMotorista, setModalMotorista] = useState(false)
  const [modalCategoria, setModalCategoria] = useState(false)
  const [contaId, setContaId] = useState<string>('default')
  const [categoriasTick, setCategoriasTick] = useState(0)
  const [centrosFazenda, setCentrosFazenda] = useState<CentroFazendaOpt[]>([])
  const [safras, setSafras] = useState<SafraOpt[]>([])

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  useEffect(() => {
    void (async () => {
      const sessao = await buscarSessao()
      const cid = sessao?.contaId || 'default'
      setContaId(cid)
      setCategoriasTick((n) => n + 1)
    })()
  }, [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      // Categoria filtra no cliente (normalizado). Assim o seletor também enxerga
      // categorias já gravadas nos lançamentos (ex.: Milho).
      const params = new URLSearchParams()
      if (filtroPlaca) params.set('veiculoPlaca', filtroPlaca)
      if (filtroMotorista) params.set('motoristaId', filtroMotorista)
      const qs = params.toString()
      const [resD, resA, resV, resM, resC, resS] = await Promise.all([
        fetch(`/api/transportes/despesas${qs ? `?${qs}` : ''}`, { cache: 'no-store' }),
        fetch('/api/transportes/abastecimentos', { cache: 'no-store' }),
        fetch('/api/transportes/veiculos', { cache: 'no-store' }),
        fetch('/api/transportes/motoristas', { cache: 'no-store' }),
        fetch('/api/cadastros/centros-custo?tipo=FAZENDA&ativos=1', { cache: 'no-store' }),
        fetch('/api/plantio/safras', { cache: 'no-store' }),
      ])
      if (!resD.ok) throw new Error(await mensagemErroResposta(resD, 'Não foi possível carregar custos.'))
      const dado = (await resD.json()) as { despesas: DespesaTransporteDto[] }
      setDespesas(dado.despesas || [])
      if (resA.ok) {
        const a = (await resA.json()) as { abastecimentos: AbastecimentoDto[] }
        setAbastecimentos(a.abastecimentos || [])
      }
      if (resV.ok) {
        const v = (await resV.json()) as { veiculos: VeiculoDto[] }
        setVeiculos(v.veiculos || [])
      }
      if (resM.ok) {
        const m = (await resM.json()) as { motoristas: MotoristaDto[] }
        setMotoristas(m.motoristas || [])
      }
      if (resC.ok) {
        const c = (await resC.json()) as { itens?: CentroFazendaOpt[] }
        setCentrosFazenda(c.itens || [])
      }
      if (resS.ok) {
        const s = (await resS.json()) as { safras?: SafraOpt[] }
        setSafras(s.safras || [])
      }
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    } finally {
      setCarregando(false)
    }
  }, [avisar, filtroMotorista, filtroPlaca])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const categoriasNosLancamentos = useMemo(() => {
    const unicos = new Set<string>()
    for (const d of despesas) {
      const cat = String(d.categoria || '').trim()
      if (!cat) continue
      unicos.add(cat)
    }
    return [...unicos]
  }, [despesas])

  const categorias = useMemo(
    () => montarOpcoesCategoriaCustos(contaId, categoriasNosLancamentos),
    // categoriasTick força reler personalizadas do storage após o "+"
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contaId, categoriasNosLancamentos, categoriasTick],
  )

  const categoriasAgrupadas = useMemo(() => {
    const base = listarCategoriasDespesaAgrupadas(contaId, 'todas')
    const noGrupo = new Set(
      base.flatMap((g) => g.opcoes.map((o) => normalizarCategoriaFiltro(o.value))),
    )
    const extras = categorias.filter((c) => !noGrupo.has(normalizarCategoriaFiltro(c.value)))
    if (!extras.length) return base
    return [
      ...base,
      {
        grupo: 'FROTA' as const,
        label: 'Personalizadas',
        opcoes: extras,
      },
    ]
  }, [contaId, categorias, categoriasTick])

  const despesasFiltradas = useMemo(() => {
    if (!filtroCategoria) return despesas
    return despesas.filter((d) =>
      categoriaDespesaCorrespondeFiltro(d.categoria, filtroCategoria, contaId),
    )
  }, [contaId, despesas, filtroCategoria])

  const veiculoFiltro = useMemo(
    () => veiculos.find((v) => v.placa === filtroPlaca) || null,
    [veiculos, filtroPlaca],
  )

  const kmL = veiculoFiltro ? calcularKmPorLitro(abastecimentos, veiculoFiltro.id) : null

  const total = useMemo(
    () => despesasFiltradas.reduce((s, d) => s + (d.valor || 0), 0),
    [despesasFiltradas],
  )

  const ehDiesel = form.categoria === 'DIESEL' || form.categoria === 'DIESEL_S10'
  const ehArla = form.categoria === 'ARLA'
  const ehCombustivel = ehDiesel || ehArla
  const ehMilho = form.categoria === 'MILHO'
  const ehComUnitario = ehCombustivel || ehMilho
  const ehManutencao = form.categoria === 'MANUTENCAO'
  const ehPneus = form.categoria === 'PNEUS'
  const ehBateria = ehManutencao && ehManutencaoPorValidade(form.tipoManutencao)
  const ehPreventiva = ehManutencao && form.tipoManutencao === 'PREVENTIVA'
  const temKmTroca =
    !ehBateria &&
    (ehManutencao || ehPneus) &&
    form.kmTroca.trim() !== '' &&
    numeroBr(form.kmTroca) > 0
  const mostraSistema = !ehBateria && (ehPreventiva || temKmTroca || ehPneus)

  function abrir(item?: DespesaTransporteDto) {
    setEditando(item ?? null)
    const veiculo = item ? veiculos.find((v) => v.placa === item.veiculoPlaca) : veiculos[0]
    setForm(
      item
        ? {
            data: paraInputDate(item.data),
            detalheDespesa: item.detalheDespesa,
            qtd: formatNumeroBr(item.qtd || 1, 3),
            valor: item.valor ? formatNumeroBr(item.valor) : '',
            valorLitro:
              item.categoria === 'MILHO' && item.qtd > 0 && item.valor > 0
                ? formatNumeroBr(item.valor / item.qtd)
                : '',
            hodometroKm: item.hodometroKm != null ? formatNumeroBr(item.hodometroKm, 0) : '',
            veiculoPlaca: item.veiculoPlaca,
            motoristaId:
              item.motoristaId || motoristas.find((m) => m.nome === item.motoristaNome)?.id || '',
            comprovante: listaArquivosValor(item.comprovante),
            reciboArquivo: listaArquivosValor(item.reciboArquivo),
            ordemServicoArquivo: listaArquivosValor(item.ordemServicoArquivo),
            reciboNf: item.reciboNf || '',
            categoria: item.categoria,
            tipoManutencao: item.tipoManutencao === 'PNEU' ? 'CORRETIVA' : item.tipoManutencao || 'PREVENTIVA',
            sistemaPreventiva:
              item.categoria === 'PNEUS'
                ? 'PNEUS'
                : ehManutencaoPorValidade(item.tipoManutencao)
                  ? 'ELETRICA'
                  : 'MOTOR',
            kmTroca: item.kmTroca != null ? formatNumeroBr(item.kmTroca, 0) : '',
            validadeEm: item.validadeEm ? paraInputDate(item.validadeEm) : '',
            codigoViagem: item.codigoViagem || '',
            tanqueCheio: item.tanqueCheio !== false,
            statusPagamento: statusPagamentoDeFechado(item.fechado),
            ratearParaFazenda: Boolean(item.ratearParaFazenda),
            centroCustoFazendaId: item.centroCustoFazendaId || '',
            safraId: item.safraId || '',
          }
        : {
            ...formVazio(),
            veiculoPlaca: veiculo?.placa || filtroPlaca || '',
            hodometroKm: veiculo ? String(veiculo.hodometroAtual || '') : '',
            motoristaId: motoristas[0]?.id || '',
          },
    )
    setErros(false)
    setAberto(true)
  }

  async function salvar() {
    if (
      !form.data ||
      !form.detalheDespesa.trim() ||
      !form.veiculoPlaca ||
      !form.categoria ||
      (ehManutencao && !form.tipoManutencao) ||
      (mostraSistema && !form.sistemaPreventiva) ||
      (form.ratearParaFazenda && !form.centroCustoFazendaId)
    ) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      let valor = numeroBr(form.valor) || 0
      const qtd = numeroBr(form.qtd) || 1
      const valorUnitario = numeroBr(form.valorLitro) || 0
      if (ehComUnitario && valorUnitario > 0 && (!form.valor.trim() || !(numeroBr(form.valor) > 0))) {
        valor = qtd * valorUnitario
      }

      const comprovante = form.comprovante || []
      const reciboArquivo = form.reciboArquivo || []
      const ordemServicoArquivo = form.ordemServicoArquivo || []
      const msgDoc =
        [...comprovante, ...reciboArquivo, ...ordemServicoArquivo].some((p) =>
          p.includes('/uploads/documentos/'),
        )
          ? ' · anexos em Documentos/Financeiro'
          : ''

      const res = await fetch('/api/transportes/despesas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editando?.id,
          data: form.data,
          detalheDespesa: form.detalheDespesa,
          qtd,
          valor,
          valorLitro: valorUnitario || null,
          hodometroKm: form.hodometroKm === '' ? null : numeroBr(form.hodometroKm),
          veiculoPlaca: form.veiculoPlaca,
          motoristaId: form.motoristaId || null,
          motoristaNome: motoristas.find((m) => m.id === form.motoristaId)?.nome || null,
          comprovante,
          reciboArquivo,
          ordemServicoArquivo,
          reciboNf: form.reciboNf || null,
          categoria: form.categoria,
          tipoManutencao: ehManutencao ? form.tipoManutencao : null,
          sistemaPreventiva: ehBateria
            ? 'ELETRICA'
            : mostraSistema
              ? form.sistemaPreventiva
              : ehPneus
                ? 'PNEUS'
                : null,
          kmTroca: ehBateria || form.kmTroca === '' ? null : numeroBr(form.kmTroca),
          validadeEm: ehBateria && form.validadeEm ? form.validadeEm : null,
          codigoViagem: form.codigoViagem || null,
          tanqueCheio: form.tanqueCheio,
          fechado: fechadoDeStatusPagamento(form.statusPagamento),
          ratearParaFazenda: form.ratearParaFazenda,
          centroCustoFazendaId: form.ratearParaFazenda ? form.centroCustoFazendaId || null : null,
          safraId: form.ratearParaFazenda ? form.safraId || null : null,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao gravar.')))
      }
      setAberto(false)
      let msgSync = ''
      if (!editando && ehPneus) {
        msgSync = temKmTroca ? ' · OS pneu + Preventiva (alerta de KM)' : ' · OS pneu'
      } else if (!editando && ehManutencao) {
        if (ehPreventiva) msgSync = ' · Preventiva (grade + alerta de KM)'
        else if (temKmTroca) msgSync = ' · OS + Preventiva (alerta do próximo KM)'
        else msgSync = ' · OS corretiva'
      }
      avisar(editando ? `Custo atualizado${msgDoc}.` : `Custo lançado${msgSync}${msgDoc}.`)
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao gravar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(id: string) {
    if (!confirm('Excluir este lançamento?')) return
    try {
      const res = await fetch(`/api/transportes/despesas?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao excluir.')))
      }
      avisar('Excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Custos"
        description="Despesas da frota, combustível e manutenção. Diesel/ARLA sincronizam abastecimento e financeiro."
      />
      <TransportesSubnav />

      <KpiGrid cols={2}>
        <KpiCard
          label="Total filtrado"
          value={carregando ? '…' : formatBRL(total)}
          icon={Wallet}
          tone="amber"
        />
        <KpiCard
          label={`Média km/L ${veiculoFiltro ? `(${veiculoFiltro.placa})` : '(selecione placa)'}`}
          value={kmL != null ? `${kmL.toFixed(2)} km/L` : '—'}
          icon={Fuel}
          tone="sky"
        />
      </KpiGrid>

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Despesas e combustível</h2>
            <p className="text-sm text-muted-foreground">
              Diesel/ARLA → abastecimento. Manutenção → Preventiva ou Corretiva/OS conforme o tipo.
            </p>
          </div>
          <PrimaryButton onClick={() => abrir()}>
            <span className="inline-flex items-center gap-2">
              <Plus className="size-4" /> Novo lançamento
            </span>
          </PrimaryButton>
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <label className="block" data-filtro-categoria-build="milho-2026-12-05">
            <span className="text-sm font-semibold">Categoria</span>
            <select
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
            >
              <option value="">Todas</option>
              {opcoesFiltroCategoria(categorias)
                .filter((c) => normalizarCategoriaFiltro(c.value) !== 'milho')
                .map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              {/* Sempre por último — não depende de estado/cache. */}
              <option value="MILHO">Milho (compra)</option>
            </select>
            <span className="mt-1 block text-[11px] font-medium text-emerald-700">
              Filtro v3 · inclui Milho (compra)
            </span>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Motorista</span>
            <select
              value={filtroMotorista}
              onChange={(e) => setFiltroMotorista(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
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
            <span className="text-sm font-semibold">Placa</span>
            <select
              value={filtroPlaca}
              onChange={(e) => setFiltroPlaca(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
            >
              <option value="">Todas</option>
              {veiculos.map((v) => (
                <option key={v.id} value={v.placa}>
                  {v.placa}
                </option>
              ))}
            </select>
          </label>
        </div>

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando…
          </div>
        ) : despesasFiltradas.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">
            {despesas.length === 0 ? 'Nenhum custo lançado.' : 'Nenhum custo nesta categoria.'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className={TH_LANCAMENTO}>Data</th>
                  <th className={TH_LANCAMENTO}>Categoria</th>
                  <th className={TH_LANCAMENTO}>Detalhe</th>
                  <th className={TH_LANCAMENTO}>Motorista</th>
                  <th className={TH_LANCAMENTO}>Placa</th>
                  <th className={`${TH_LANCAMENTO} text-right`}>Hodômetro</th>
                  <th className={TH_LANCAMENTO}>Viagem</th>
                  <th className={`${TH_LANCAMENTO} text-right`}>Qtd</th>
                  <th className={`${TH_LANCAMENTO} text-right`}>Valor</th>
                  <th className={TH_LANCAMENTO}>Status</th>
                  <th className={`${TH_LANCAMENTO} text-right`}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {despesasFiltradas.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/80">
                    <td className={TD_LANCAMENTO}>{formatDataBr(item.data)}</td>
                    <td className={TD_LANCAMENTO}>
                      {rotuloCategoriaDespesa(item.categoria, contaId)}
                      {item.tipoManutencao ? (
                        <div className="text-xs text-muted-foreground">{rotuloTipoManutencao(item.tipoManutencao)}</div>
                      ) : null}
                    </td>
                    <td className={TD_LANCAMENTO}>
                      {item.detalheDespesa}
                      {item.reciboNf ? <div className="text-muted-foreground">NF/recibo: {item.reciboNf}</div> : null}
                      {(() => {
                        const comps = listaArquivosValor(item.comprovante)
                        const recibos = listaArquivosValor(item.reciboArquivo)
                        const oss = listaArquivosValor(item.ordemServicoArquivo)
                        if (!comps.length && !recibos.length && !oss.length) return null
                        return (
                          <div className="mt-1 flex flex-wrap gap-2 text-xs font-semibold">
                            {comps.map((href, i) => (
                              <a key={`c-${i}`} href={href} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                                {comps.length > 1 ? `Comprovante ${i + 1}` : 'Comprovante'}
                              </a>
                            ))}
                            {recibos.map((href, i) => (
                              <a key={`r-${i}`} href={href} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                                {recibos.length > 1 ? `Recibo ${i + 1}` : 'Recibo'}
                              </a>
                            ))}
                            {oss.map((href, i) => (
                              <a key={`o-${i}`} href={href} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                                {oss.length > 1 ? `OS ${i + 1}` : 'OS'}
                              </a>
                            ))}
                          </div>
                        )
                      })()}
                    </td>
                    <td className={TD_LANCAMENTO}>{item.motoristaNome || '—'}</td>
                    <td className={TD_LANCAMENTO}>{item.veiculoPlaca}</td>
                    <td className={TD_LANCAMENTO_NUM}>{item.hodometroKm?.toLocaleString('pt-BR') ?? '—'}</td>
                    <td className={TD_LANCAMENTO}>{item.codigoViagem || '—'}</td>
                    <td className={TD_LANCAMENTO_NUM}>
                      {formatNumeroBr(item.qtd || 0, 3)}
                      {item.categoria === 'MILHO' && item.qtd > 0 && item.valor > 0 ? (
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                          {formatBRL(item.valor / item.qtd)}/un
                        </span>
                      ) : null}
                    </td>
                    <td className={`${TD_LANCAMENTO_NUM} font-semibold`}>{formatBRL(item.valor)}</td>
                    <td className={TD_LANCAMENTO}>
                      <StatusBadge>
                        {item.fechado ? 'Pago' : rotuloStatusPagamentoCusto(item.fechado)}
                      </StatusBadge>
                    </td>
                    <td className={TD_LANCAMENTO_ACOES}>
                      <RowIconActions onEdit={() => abrir(item)} onDelete={() => void excluir(item.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {aberto ? (
        <Modal
          title={editando ? 'Editar custo' : 'Novo custo'}
          onClose={() => !salvando && setAberto(false)}
          footer={
            <>
              <GhostButton onClick={() => setAberto(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvar()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <LancamentoFormGrid>
            <label className="block">
              <span className="text-sm font-semibold">
                Data <span className="text-destructive">*</span>
              </span>
              <InputDataBR
                value={form.data}
                onChange={(data) => setForm((f) => ({ ...f, data }))}
                className="mt-1.5"
              />
            </label>
            <SelectComMais
              label="Categoria"
              required
              value={form.categoria}
              onChange={(valor) =>
                setForm((f) => ({
                  ...f,
                  categoria: valor,
                  tipoManutencao: valor === 'MANUTENCAO' ? f.tipoManutencao || 'PREVENTIVA' : f.tipoManutencao,
                  sistemaPreventiva: valor === 'PNEUS' ? 'PNEUS' : f.sistemaPreventiva || 'MOTOR',
                }))
              }
              groups={categoriasAgrupadas.map((g) => ({ label: g.label, options: g.opcoes }))}
              onNovo={() => setModalCategoria(true)}
              novoLabel="Cadastrar categoria"
            />
            {ehManutencao ? (
              <label className="block">
                <span className="text-sm font-semibold">
                  Tipo de manutenção <span className="text-destructive">*</span>
                </span>
                <select
                  value={form.tipoManutencao}
                  onChange={(e) => {
                    const tipo = e.target.value
                    const sistemaPadrao =
                      tipo === 'BATERIA'
                        ? 'ELETRICA'
                        : tipo === 'OLEO' || tipo === 'REVISAO'
                          ? 'MOTOR'
                          : form.sistemaPreventiva
                    setForm((f) => ({
                      ...f,
                      tipoManutencao: tipo,
                      sistemaPreventiva: sistemaPadrao || 'MOTOR',
                      kmTroca: tipo === 'BATERIA' ? '' : f.kmTroca,
                    }))
                  }}
                  className={`mt-1.5 h-10 w-full rounded-lg border bg-card px-3 text-sm font-semibold ${
                    erros && !form.tipoManutencao ? 'border-destructive' : 'border-input'
                  }`}
                >
                  {TIPOS_MANUTENCAO.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {ehBateria ? (
              <label className="block">
                <span className="text-sm font-semibold">Validade</span>
                <InputDataBR
                  value={form.validadeEm}
                  onChange={(validadeEm) => setForm((f) => ({ ...f, validadeEm }))}
                  className="mt-1.5"
                />
              </label>
            ) : ehManutencao || ehPneus ? (
              <Field
                label="Próximo KM (alerta de troca)"
                value={form.kmTroca}
                onChange={(kmTroca) => setForm((f) => ({ ...f, kmTroca }))}
              />
            ) : null}
            {mostraSistema ? (
              <label className="block">
                <span className="text-sm font-semibold">
                  Sistema / classe do alerta <span className="text-destructive">*</span>
                </span>
                <select
                  value={form.sistemaPreventiva}
                  onChange={(e) => setForm((f) => ({ ...f, sistemaPreventiva: e.target.value }))}
                  className={`mt-1.5 h-10 w-full rounded-lg border bg-card px-3 text-sm font-semibold ${
                    erros && !form.sistemaPreventiva ? 'border-destructive' : 'border-input'
                  }`}
                >
                  {SISTEMAS_PREVENTIVA.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="md:col-span-2">
              <Field
                label="Detalhe / serviço"
                value={form.detalheDespesa}
                onChange={(detalheDespesa) => setForm((f) => ({ ...f, detalheDespesa }))}
                required
                error={erros && !form.detalheDespesa.trim()}
              />
            </div>
            {(ehManutencao || ehPneus) && !editando ? (
              <p className="text-xs text-muted-foreground md:col-span-2">
                {ehBateria
                  ? 'Bateria gera OS e alerta na Preventiva (Elétrica) pela data de validade (vence / próximos 30 dias).'
                  : ehPneus
                    ? 'Categoria Pneus gera OS de pneu. Com próximo KM, cria alerta na Preventiva (sistema Pneus).'
                    : ehPreventiva
                      ? 'Entra na grade Preventiva. Com próximo KM, o alerta dispara quando o hodômetro se aproximar.'
                      : temKmTroca
                        ? 'Gera OS na Corretiva e também na Preventiva (sistema escolhido) para alertar a próxima troca/revisão.'
                        : 'Gera OS na Corretiva. Informe o próximo KM para criar alerta na Preventiva.'}
              </p>
            ) : null}
            <SelectComMais
              label="Placa"
              value={form.veiculoPlaca}
              required
              onChange={(placa) => {
                const v = veiculos.find((x) => x.placa === placa)
                setForm((f) => ({
                  ...f,
                  veiculoPlaca: placa,
                  hodometroKm: v ? String(v.hodometroAtual || '') : f.hodometroKm,
                }))
              }}
              options={veiculos.map((v) => ({ value: v.placa, label: v.placa }))}
              onNovo={() => setModalVeiculo(true)}
              novoLabel="Cadastrar veículo"
            />
            <SelectComMais
              label="Motorista"
              value={form.motoristaId}
              placeholder="—"
              onChange={(motoristaId) => setForm((f) => ({ ...f, motoristaId }))}
              options={motoristas.map((m) => ({ value: m.id, label: m.nome }))}
              onNovo={() => setModalMotorista(true)}
              novoLabel="Cadastrar motorista"
            />
            <Field
              label="Hodômetro (km)"
              value={form.hodometroKm}
              onChange={(hodometroKm) => setForm((f) => ({ ...f, hodometroKm }))}
            />
            <Field
              label="Código da viagem"
              value={form.codigoViagem}
              onChange={(codigoViagem) => setForm((f) => ({ ...f, codigoViagem }))}
            />
            <label className="flex items-start gap-2 text-sm md:col-span-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.ratearParaFazenda}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    ratearParaFazenda: e.target.checked,
                    centroCustoFazendaId: e.target.checked ? f.centroCustoFazendaId : '',
                    safraId: e.target.checked ? f.safraId : '',
                  }))
                }
              />
              <span>
                <span className="font-semibold">Ratear para a fazenda</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Mantém a saída bancária única e atribui o custo ao centro da lavoura (custos da
                  fazenda / IR rural).
                </span>
              </span>
            </label>
            {form.ratearParaFazenda ? (
              <>
                <label className="block">
                  <span className="text-sm font-semibold">
                    Centro de custo da fazenda <span className="text-destructive">*</span>
                  </span>
                  <select
                    value={form.centroCustoFazendaId}
                    onChange={(e) => setForm((f) => ({ ...f, centroCustoFazendaId: e.target.value }))}
                    className={`mt-1.5 h-10 w-full rounded-lg border bg-card px-3 text-sm font-semibold ${
                      erros && !form.centroCustoFazendaId ? 'border-destructive' : 'border-input'
                    }`}
                  >
                    <option value="">Selecione…</option>
                    {centrosFazenda.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-sm font-semibold">Safra</span>
                  <select
                    value={form.safraId}
                    onChange={(e) => setForm((f) => ({ ...f, safraId: e.target.value }))}
                    className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
                  >
                    <option value="">Opcional…</option>
                    {safras.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : null}
            <Field
              label={ehCombustivel ? 'Litros' : ehMilho ? 'Quantidade (sc / kg)' : 'Quantidade'}
              value={form.qtd}
              onChange={(qtd) => {
                setForm((f) => {
                  const next = { ...f, qtd }
                  if (!ehComUnitario) return next
                  const q = numeroBr(qtd) || 0
                  const u = numeroBr(f.valorLitro) || 0
                  if (q > 0 && u > 0) return { ...next, valor: formatNumeroBr(q * u) }
                  return next
                })
              }}
              placeholder={ehMilho ? '0,000' : undefined}
            />
            {ehComUnitario ? (
              <FormField label={ehCombustivel ? 'R$ / litro' : 'Valor unitário'}>
                <AmountInput
                  value={form.valorLitro}
                  onChange={(valorLitro) => {
                    setForm((f) => {
                      const next = { ...f, valorLitro }
                      const q = numeroBr(f.qtd) || 0
                      const u = numeroBr(valorLitro) || 0
                      if (q > 0 && u > 0) return { ...next, valor: formatNumeroBr(q * u) }
                      return next
                    })
                  }}
                />
              </FormField>
            ) : null}
            <FormField label="Valor (R$)" required>
              <AmountInput
                value={form.valor}
                onChange={(valor) => setForm((f) => ({ ...f, valor }))}
              />
            </FormField>
            <Field label="Recibo / NF" value={form.reciboNf} onChange={(reciboNf) => setForm((f) => ({ ...f, reciboNf }))} />
            <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3 md:col-span-2">
              <div>
                <p className="text-sm font-bold text-foreground">Anexar documentos</p>
                <p className="text-xs text-muted-foreground">
                  PDF ou imagem · vários arquivos por tipo (comprovante, recibo e OS)
                </p>
              </div>
              <ArquivoLocalMultiField
                label="Comprovante"
                pasta="comprovantes"
                botaoTexto="Anexar comprovante"
                values={form.comprovante}
                onChange={(comprovante) => setForm((f) => ({ ...f, comprovante }))}
                metaDocumentos={() => {
                  const veiculo = veiculos.find((v) => v.placa === form.veiculoPlaca)
                  const descricao =
                    form.detalheDespesa.trim() ||
                    form.reciboNf.trim() ||
                    rotuloCategoriaDespesa(form.categoria) ||
                    'Comprovante'
                  return {
                    titulo: `${form.data} · ${form.veiculoPlaca || 'SEM-PLACA'} · ${descricao}`.slice(0, 180),
                    dataEmissao: form.data,
                    veiculoId: veiculo?.id,
                    categoria: 'COMPROVANTES',
                    subcategoria: 'Comprovantes',
                  }
                }}
              />
              <ArquivoLocalMultiField
                label="Recibo (PDF / foto)"
                pasta="comprovantes"
                botaoTexto="Anexar recibo"
                values={form.reciboArquivo}
                onChange={(reciboArquivo) => setForm((f) => ({ ...f, reciboArquivo }))}
                metaDocumentos={() => {
                  const veiculo = veiculos.find((v) => v.placa === form.veiculoPlaca)
                  const descricao =
                    form.detalheDespesa.trim() ||
                    form.reciboNf.trim() ||
                    rotuloCategoriaDespesa(form.categoria) ||
                    'Recibo'
                  return {
                    titulo: `${form.data} · ${form.veiculoPlaca || 'SEM-PLACA'} · ${descricao}`.slice(0, 180),
                    dataEmissao: form.data,
                    veiculoId: veiculo?.id,
                    categoria: 'COMPROVANTES',
                    subcategoria: 'Recibos',
                  }
                }}
              />
              <ArquivoLocalMultiField
                label={ehManutencao || ehPneus ? 'Ordem de serviço' : 'Ordem de serviço (opcional)'}
                pasta="comprovantes"
                botaoTexto="Anexar OS"
                values={form.ordemServicoArquivo}
                onChange={(ordemServicoArquivo) => setForm((f) => ({ ...f, ordemServicoArquivo }))}
                metaDocumentos={() => {
                  const veiculo = veiculos.find((v) => v.placa === form.veiculoPlaca)
                  const descricao =
                    form.detalheDespesa.trim() ||
                    form.reciboNf.trim() ||
                    rotuloCategoriaDespesa(form.categoria) ||
                    'OS'
                  return {
                    titulo: `OS · ${form.data} · ${form.veiculoPlaca || 'SEM-PLACA'} · ${descricao}`.slice(0, 180),
                    dataEmissao: form.data,
                    veiculoId: veiculo?.id,
                    categoria: 'COMPROVANTES',
                    subcategoria: 'Ordens de serviço',
                  }
                }}
              />
            </div>
            {ehDiesel && !editando ? (
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input
                  type="checkbox"
                  checked={form.tanqueCheio}
                  onChange={(e) => setForm((f) => ({ ...f, tanqueCheio: e.target.checked }))}
                />
                Tanque cheio (entra no cálculo de km/L)
              </label>
            ) : null}
            {ehArla && !editando ? (
              <p className="text-xs text-muted-foreground md:col-span-2">
                Abastecimento de ARLA também será registrado no histórico de abastecimentos e no financeiro.
              </p>
            ) : null}
            <label className="block md:col-span-2">
              <span className="text-sm font-semibold">Pagamento</span>
              <select
                value={form.statusPagamento}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    statusPagamento: e.target.value as StatusPagamentoCusto,
                  }))
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
              >
                {STATUS_PAGAMENTO_CUSTO.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>
            </label>
          </LancamentoFormGrid>
        </Modal>
      ) : null}

      <VeiculoRapidoModal
        open={modalVeiculo}
        onClose={() => setModalVeiculo(false)}
        onCriado={(item) => {
          setVeiculos((atual) => [...atual.filter((v) => v.id !== item.id), item as VeiculoDto].sort((a, b) => a.placa.localeCompare(b.placa)))
          setForm((f) => ({
            ...f,
            veiculoPlaca: item.placa,
            hodometroKm: String(item.hodometroAtual || ''),
          }))
        }}
      />
      <MotoristaRapidoModal
        open={modalMotorista}
        onClose={() => setModalMotorista(false)}
        onCriado={(item) => {
          setMotoristas((atual) => [...atual.filter((m) => m.id !== item.id), item as MotoristaDto].sort((a, b) => a.nome.localeCompare(b.nome)))
          setForm((f) => ({ ...f, motoristaId: item.id }))
        }}
      />
      <CategoriaRapidoModal
        open={modalCategoria}
        onClose={() => setModalCategoria(false)}
        contaId={contaId}
        onCriado={(item) => {
          setCategoriasTick((n) => n + 1)
          setForm((f) => ({ ...f, categoria: item.value }))
        }}
      />

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
