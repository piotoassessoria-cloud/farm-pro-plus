'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import {
  Field,
  GhostButton,
  ListCard,
  ListCardActionButton,
  ListCardActions,
  ListCardHeader,
  ListCardMeta,
  Modal,
  NextButton,
  PageShell, PageTitle,
  Panel,
  PrimaryButton,
  RowIconActions,
  Toast,
} from '@/components/cadastro-ui'
import { MotoristaRapidoModal, VeiculoRapidoModal } from '@/components/cadastro-rapido-modals'
import { SelectComMais } from '@/components/select-com-mais'
import { ArquivoLocalMultiField } from '@/components/transportes/arquivo-local'
import {
  InputDataBR,
  TD_LANCAMENTO,
  TD_LANCAMENTO_ACOES,
  TD_LANCAMENTO_NUM,
  TH_LANCAMENTO,
} from '@/components/padrao'
import { TransportesSubnav } from '@/components/transportes/transportes-subnav'
import { formatBRL, formatDataBr, formatNumeroBr, hojeInputDate, numeroBr, paraInputDate } from '@/lib/plantio'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import {
  STATUS_VIAGEM,
  TIPOS_OPERACAO_FRETE,
  calcularSacas,
  calcularToneladas,
  ehFreteProprioFazenda,
  rotuloStatusViagem,
  type MotoristaDto,
  type ReceitaFreteDto,
  type VeiculoDto,
} from '@/lib/transportes'

type CentroFazendaOpt = { id: string; nome: string; codigo: string | null }
type SafraOpt = { id: string; nome: string }

const formVazio = {
  codigoViagem: '',
  data: hojeInputDate(),
  veiculoPlaca: '',
  motoristaId: '',
  origem: '',
  destino: '',
  produto: 'Soja',
  nf: '',
  nfComplementar: '',
  comprovantesArquivo: [] as string[],
  comprovanteCfArquivo: [] as string[],
  nfArquivo: [] as string[],
  cteArquivo: [] as string[],
  mdfeArquivo: [] as string[],
  romaneioArquivo: [] as string[],
  reciboArquivo: [] as string[],
  qtdKg: '',
  valorSaca: '',
  valorTonelada: '',
  freteTotal: '',
  valorPedagio: '',
  kmInicial: '',
  kmFinal: '',
  status: 'PLANEJADA',
  fechado: true,
  tipoOperacao: 'COMERCIAL',
  centroCustoFazendaId: '',
  safraId: '',
  custoRateioInterno: '',
}

export default function TransportesFretesPage() {
  const [receitas, setReceitas] = useState<ReceitaFreteDto[]>([])
  const [veiculos, setVeiculos] = useState<VeiculoDto[]>([])
  const [motoristas, setMotoristas] = useState<MotoristaDto[]>([])
  const [centrosFazenda, setCentrosFazenda] = useState<CentroFazendaOpt[]>([])
  const [safras, setSafras] = useState<SafraOpt[]>([])
  const [custoKmSugestao, setCustoKmSugestao] = useState<number | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<ReceitaFreteDto | null>(null)
  const [form, setForm] = useState(formVazio)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [modalVeiculo, setModalVeiculo] = useState(false)
  const [modalMotorista, setModalMotorista] = useState(false)
  const [freteManual, setFreteManual] = useState(false)

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])
  const proprio = ehFreteProprioFazenda(form.tipoOperacao)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [resR, resV, resM, resC, resS, resD] = await Promise.all([
        fetch('/api/transportes/receitas', { cache: 'no-store' }),
        fetch('/api/transportes/veiculos', { cache: 'no-store' }),
        fetch('/api/transportes/motoristas', { cache: 'no-store' }),
        fetch('/api/cadastros/centros-custo?tipo=FAZENDA&ativos=1', { cache: 'no-store' }),
        fetch('/api/plantio/safras', { cache: 'no-store' }),
        fetch('/api/transportes/dashboard', { cache: 'no-store' }),
      ])
      if (!resR.ok) throw new Error(await mensagemErroResposta(resR, 'Não foi possível carregar fretes.'))
      const dado = (await resR.json()) as { receitas: ReceitaFreteDto[] }
      setReceitas(dado.receitas || [])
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
      if (resD.ok) {
        const d = (await resD.json()) as {
          resumo?: { abastecimento?: { custoTotalPorKm?: number | null } }
        }
        const km = d.resumo?.abastecimento?.custoTotalPorKm
        setCustoKmSugestao(km != null && km > 0 ? km : null)
      }
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    } finally {
      setCarregando(false)
    }
  }, [avisar])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const kpis = useMemo(() => {
    let receitaComercial = 0
    let qtdComercial = 0
    let atendimentoInterno = 0
    let qtdInterno = 0
    for (const item of receitas) {
      if (ehFreteProprioFazenda(item.tipoOperacao)) {
        qtdInterno += 1
        atendimentoInterno += Number(item.custoRateioInterno) || item.freteTotal || 0
      } else {
        qtdComercial += 1
        receitaComercial += item.freteTotal || 0
      }
    }
    return { receitaComercial, qtdComercial, atendimentoInterno, qtdInterno }
  }, [receitas])

  const preview = useMemo(() => {
    const qtdKg = numeroBr(form.qtdKg) || 0
    const valorSaca = numeroBr(form.valorSaca) || 0
    const valorTonelada = numeroBr(form.valorTonelada) || 0
    const sacas = calcularSacas(qtdKg)
    const toneladas = calcularToneladas(qtdKg)
    const porTonelada = valorTonelada > 0
    const calculado = porTonelada ? toneladas * valorTonelada : sacas * valorSaca
    const informado = numeroBr(form.freteTotal)
    const freteTotal = Number.isFinite(informado) && form.freteTotal.trim() !== '' ? informado : calculado
    const kmIni = numeroBr(form.kmInicial) || 0
    const kmFim = form.kmFinal.trim() === '' ? null : numeroBr(form.kmFinal)
    const kmRodado = kmFim != null && kmFim > kmIni ? kmFim - kmIni : 0
    const sugestaoKm =
      kmRodado > 0 && custoKmSugestao != null ? kmRodado * custoKmSugestao : null
    return { sacas, toneladas, porTonelada, calculado, freteTotal, kmRodado, sugestaoKm }
  }, [
    form.qtdKg,
    form.valorSaca,
    form.valorTonelada,
    form.freteTotal,
    form.kmInicial,
    form.kmFinal,
    custoKmSugestao,
  ])

  function atualizarQtdOuPreco(patch: Partial<typeof formVazio>) {
    setForm((f) => {
      const next = { ...f, ...patch }
      if (freteManual || ehFreteProprioFazenda(next.tipoOperacao)) return next
      const qtdKg = numeroBr(next.qtdKg) || 0
      const valorTonelada = numeroBr(next.valorTonelada) || 0
      const valorSaca = numeroBr(next.valorSaca) || 0
      const calculado =
        valorTonelada > 0
          ? calcularToneladas(qtdKg) * valorTonelada
          : calcularSacas(qtdKg) * valorSaca
      return { ...next, freteTotal: calculado > 0 ? formatNumeroBr(calculado) : '' }
    })
  }

  function abrir(item?: ReceitaFreteDto) {
    setEditando(item ?? null)
    const veiculo = item ? veiculos.find((v) => v.placa === item.veiculoPlaca) : veiculos[0]
    if (item) {
      const qtdKg = item.qtdKg || 0
      const valorTonelada = item.valorTonelada || 0
      const valorSaca = item.valorSaca || 0
      const calculado =
        valorTonelada > 0
          ? calcularToneladas(qtdKg) * valorTonelada
          : calcularSacas(qtdKg) * valorSaca
      const total = item.freteTotal || 0
      setFreteManual(Math.abs(total - calculado) > 0.009)
      setForm({
        codigoViagem: item.codigoViagem,
        data: paraInputDate(item.data),
        veiculoPlaca: item.veiculoPlaca,
        motoristaId: item.motoristaId || motoristas.find((m) => m.nome === item.motoristaNome)?.id || '',
        origem: item.origem,
        destino: item.destino,
        produto: item.produto,
        nf: item.nf || '',
        nfComplementar: item.nfComplementar || '',
        comprovantesArquivo: listaArquivos(item.comprovantesArquivo),
        comprovanteCfArquivo: listaArquivos(item.comprovanteCfArquivo),
        nfArquivo: listaArquivos(item.nfArquivo?.length ? item.nfArquivo : item.danfeArquivo),
        cteArquivo: listaArquivos(item.cteArquivo),
        mdfeArquivo: listaArquivos(item.mdfeArquivo),
        romaneioArquivo: listaArquivos(item.romaneioArquivo),
        reciboArquivo: listaArquivos(item.reciboArquivo),
        qtdKg: item.qtdKg ? formatNumeroBr(item.qtdKg, 3) : '',
        valorSaca: valorSaca ? formatNumeroBr(valorSaca) : '',
        valorTonelada: valorTonelada ? formatNumeroBr(valorTonelada) : '',
        freteTotal: total ? formatNumeroBr(total) : '',
        valorPedagio: item.valorPedagio ? formatNumeroBr(item.valorPedagio) : '',
        kmInicial: item.kmInicial ? formatNumeroBr(item.kmInicial, 0) : '',
        kmFinal: item.kmFinal != null ? formatNumeroBr(item.kmFinal, 0) : '',
        status: item.status || 'PLANEJADA',
        fechado: item.fechado,
        tipoOperacao: ehFreteProprioFazenda(item.tipoOperacao) ? 'PROPRIO_FAZENDA' : 'COMERCIAL',
        centroCustoFazendaId: item.centroCustoFazendaId || '',
        safraId: item.safraId || '',
        custoRateioInterno:
          item.custoRateioInterno != null
            ? formatNumeroBr(item.custoRateioInterno)
            : total
              ? formatNumeroBr(total)
              : '',
      })
    } else {
      setFreteManual(false)
      setForm({
        ...formVazio,
        veiculoPlaca: veiculo?.placa || '',
        motoristaId: motoristas[0]?.id || '',
        kmInicial: veiculo ? String(veiculo.hodometroAtual || '') : '',
      })
    }
    setErros(false)
    setAberto(true)
  }

  async function salvar() {
    if (
      !form.codigoViagem.trim() ||
      !form.data ||
      !form.veiculoPlaca ||
      !form.motoristaId ||
      !form.origem.trim() ||
      !form.destino.trim() ||
      !form.produto.trim() ||
      (proprio && !form.centroCustoFazendaId)
    ) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/transportes/receitas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editando?.id,
          codigoViagem: form.codigoViagem,
          data: form.data,
          veiculoPlaca: form.veiculoPlaca,
          motoristaId: form.motoristaId,
          motoristaNome: motoristas.find((m) => m.id === form.motoristaId)?.nome || '',
          origem: form.origem,
          destino: form.destino,
          produto: form.produto,
          nf: form.nf || null,
          nfComplementar: form.nfComplementar || null,
          comprovantesArquivo: form.comprovantesArquivo || [],
          comprovanteCfArquivo: form.comprovanteCfArquivo || [],
          nfArquivo: form.nfArquivo || [],
          danfeArquivo: form.nfArquivo?.[0] || null,
          cteArquivo: form.cteArquivo || [],
          mdfeArquivo: form.mdfeArquivo || [],
          romaneioArquivo: form.romaneioArquivo || [],
          reciboArquivo: form.reciboArquivo || [],
          qtdKg: numeroBr(form.qtdKg) || 0,
          valorSaca: numeroBr(form.valorSaca) || 0,
          valorTonelada: numeroBr(form.valorTonelada) || 0,
          freteTotal: proprio
            ? numeroBr(form.custoRateioInterno) || 0
            : form.freteTotal.trim() === ''
              ? null
              : numeroBr(form.freteTotal) || 0,
          valorPedagio: numeroBr(form.valorPedagio) || 0,
          kmInicial: numeroBr(form.kmInicial) || 0,
          kmFinal: form.kmFinal === '' ? null : numeroBr(form.kmFinal),
          status: form.status,
          fechado: form.fechado,
          tipoOperacao: form.tipoOperacao,
          centroCustoFazendaId: proprio ? form.centroCustoFazendaId || null : null,
          safraId: proprio ? form.safraId || null : null,
          custoRateioInterno: proprio
            ? form.custoRateioInterno.trim() === ''
              ? null
              : numeroBr(form.custoRateioInterno) || 0
            : null,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao gravar.')))
      }
      setAberto(false)
      avisar(editando ? 'Frete atualizado.' : 'Frete lançado.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao gravar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(id: string) {
    if (!confirm('Excluir este frete?')) return
    try {
      const res = await fetch(`/api/transportes/receitas?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao excluir.')))
      }
      avisar('Frete excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  function BadgeInterno() {
    return (
      <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-900">
        Interno · Fazenda
      </span>
    )
  }

  return (
    <PageShell>
      <PageTitle>Fretes</PageTitle>
      <TransportesSubnav />

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Receita comercial
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {carregando ? '…' : formatBRL(kpis.receitaComercial)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{kpis.qtdComercial} frete(s) de terceiros</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Atendimento interno (fazenda)
          </p>
          <p className="mt-2 text-2xl font-bold text-teal-700">
            {carregando ? '…' : formatBRL(kpis.atendimentoInterno)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {kpis.qtdInterno} frete(s) próprio(s) · conta como receita no painel
          </p>
        </div>
      </div>

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Receitas e operação de frete</h2>
            <p className="text-sm text-muted-foreground">
              Comercial e atendimento interno (fazenda) entram na receita de transportes do painel.
            </p>
          </div>
          <PrimaryButton onClick={() => abrir()}>
            <span className="inline-flex items-center gap-2">
              <Plus className="size-4" /> Novo frete
            </span>
          </PrimaryButton>
        </div>

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando…
          </div>
        ) : receitas.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Nenhum frete lançado.</p>
        ) : (
          <>
            <ul className="grid min-w-0 gap-3 sm:hidden">
              {receitas.map((item) => {
                const interno = ehFreteProprioFazenda(item.tipoOperacao)
                const valor =
                  interno
                    ? Number(item.custoRateioInterno) || item.freteTotal || 0
                    : item.freteTotal
                return (
                  <ListCard key={item.id}>
                    <ListCardHeader
                      title={`${item.veiculoPlaca} · ${item.codigoViagem}`}
                      subtitle={`${formatDataBr(item.data)} · ${item.motoristaNome || 'Sem motorista'}`}
                      badge={
                        <span className="inline-flex flex-wrap items-center gap-1">
                          {interno ? <BadgeInterno /> : null}
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              item.fechado
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {rotuloStatusViagem(item.status || 'PLANEJADA')}
                          </span>
                        </span>
                      }
                    />
                    <dl className="mt-3 space-y-1.5">
                      <ListCardMeta
                        label="Rota"
                        value={`${item.origem} → ${item.destino}`}
                      />
                      <ListCardMeta label="Produto" value={item.produto} />
                      <ListCardMeta
                        label={interno ? 'Rateio interno' : 'Frete'}
                        value={
                          !interno && item.valorPedagio > 0
                            ? `${formatBRL(valor)} (+ ped. ${formatBRL(item.valorPedagio)})`
                            : formatBRL(valor)
                        }
                      />
                      <ListCardMeta
                        label="Carga"
                        value={`${item.qtdKg.toLocaleString('pt-BR')} kg · ${item.sacas.toFixed(2)} sc`}
                      />
                    </dl>
                    <ListCardActions>
                      <ListCardActionButton onClick={() => abrir(item)}>Editar</ListCardActionButton>
                      <ListCardActionButton danger onClick={() => void excluir(item.id)}>
                        Excluir
                      </ListCardActionButton>
                    </ListCardActions>
                  </ListCard>
                )
              })}
            </ul>
            <div className="hidden max-w-full min-w-0 overflow-x-auto overscroll-x-contain sm:block">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className={TH_LANCAMENTO}>Cód.</th>
                    <th className={TH_LANCAMENTO}>Data</th>
                    <th className={TH_LANCAMENTO}>Placa / Motorista</th>
                    <th className={TH_LANCAMENTO}>Rota</th>
                    <th className={`${TH_LANCAMENTO} text-right`}>Kg / Sacas</th>
                    <th className={`${TH_LANCAMENTO} text-right`}>Valor</th>
                    <th className={`${TH_LANCAMENTO} text-right`}>Km</th>
                    <th className={TH_LANCAMENTO}>Viagem</th>
                    <th className={TH_LANCAMENTO}>Tipo</th>
                    <th className={`${TH_LANCAMENTO} text-right`}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {receitas.map((item) => {
                    const interno = ehFreteProprioFazenda(item.tipoOperacao)
                    const valor =
                      interno
                        ? Number(item.custoRateioInterno) || item.freteTotal || 0
                        : item.freteTotal
                    return (
                      <tr key={item.id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/80">
                        <td className={`${TD_LANCAMENTO} font-semibold`}>{item.codigoViagem}</td>
                        <td className={TD_LANCAMENTO}>{formatDataBr(item.data)}</td>
                        <td className={TD_LANCAMENTO}>
                          <div>{item.veiculoPlaca}</div>
                          <div className="text-muted-foreground">{item.motoristaNome}</div>
                        </td>
                        <td className={TD_LANCAMENTO}>
                          {item.origem} → {item.destino}
                          <div className="text-muted-foreground">{item.produto}</div>
                        </td>
                        <td className={TD_LANCAMENTO_NUM}>
                          {item.qtdKg.toLocaleString('pt-BR')} / {item.sacas.toFixed(2)}
                        </td>
                        <td className={`${TD_LANCAMENTO_NUM} font-semibold`}>
                          {formatBRL(valor)}
                          {!interno && item.valorPedagio > 0 ? (
                            <div className="text-xs font-normal text-muted-foreground">
                              + pedágio {formatBRL(item.valorPedagio)}
                            </div>
                          ) : null}
                        </td>
                        <td className={`${TD_LANCAMENTO_NUM} text-xs`}>
                          {item.kmInicial.toLocaleString('pt-BR')}
                          {item.kmFinal != null ? ` → ${item.kmFinal.toLocaleString('pt-BR')}` : ''}
                        </td>
                        <td className={TD_LANCAMENTO}>{rotuloStatusViagem(item.status || 'PLANEJADA')}</td>
                        <td className={TD_LANCAMENTO}>
                          {interno ? (
                            <BadgeInterno />
                          ) : (
                            <span className="rounded px-2 py-0.5 text-xs font-bold bg-emerald-100 text-emerald-800">
                              Comercial
                            </span>
                          )}
                        </td>
                        <td className={TD_LANCAMENTO_ACOES}>
                          <RowIconActions
                            onEdit={() => abrir(item)}
                            onDelete={() => void excluir(item.id)}
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      {aberto ? (
        <Modal
          title={editando ? 'Editar frete / viagem' : 'Novo frete / viagem'}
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
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-sm font-semibold">
                Tipo de operação <span className="text-destructive">*</span>
              </span>
              <select
                value={form.tipoOperacao}
                onChange={(e) => {
                  const tipoOperacao = e.target.value
                  setForm((f) => ({
                    ...f,
                    tipoOperacao,
                    ...(tipoOperacao === 'PROPRIO_FAZENDA' && !f.custoRateioInterno && f.freteTotal
                      ? { custoRateioInterno: f.freteTotal }
                      : {}),
                  }))
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
              >
                {TIPOS_OPERACAO_FRETE.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              {proprio ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Rateio gerencial Frota → Fazenda. Não gera receita comercial nem saída bancária extra.
                </p>
              ) : null}
            </label>

            {proprio ? (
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
                <Field
                  label="Custo / valor de rateio interno (R$)"
                  value={form.custoRateioInterno}
                  onChange={(custoRateioInterno) => setForm((f) => ({ ...f, custoRateioInterno }))}
                  placeholder="0,00"
                  required
                  error={erros && !form.custoRateioInterno.trim()}
                />
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                  {preview.kmRodado > 0 ? (
                    <p>
                      Km rodados: <strong>{preview.kmRodado.toLocaleString('pt-BR')}</strong>
                      {preview.sugestaoKm != null ? (
                        <>
                          {' '}
                          · Sugestão ({formatBRL(custoKmSugestao || 0)}/km):{' '}
                          <button
                            type="button"
                            className="font-semibold text-primary hover:underline"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                custoRateioInterno: formatNumeroBr(preview.sugestaoKm || 0),
                              }))
                            }
                          >
                            {formatBRL(preview.sugestaoKm)}
                          </button>
                        </>
                      ) : (
                        <span className="text-muted-foreground"> · informe o valor manualmente</span>
                      )}
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      Preencha km inicial/final para sugerir rateio pelo custo/km da frota.
                    </p>
                  )}
                </div>
              </>
            ) : null}

            <Field
              label="Código da viagem"
              value={form.codigoViagem}
              onChange={(codigoViagem) => setForm((f) => ({ ...f, codigoViagem }))}
              required
              error={erros && !form.codigoViagem.trim()}
            />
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
              label="Placa"
              value={form.veiculoPlaca}
              required
              error={erros && !form.veiculoPlaca}
              onChange={(placa) => {
                const v = veiculos.find((x) => x.placa === placa)
                setForm((f) => ({
                  ...f,
                  veiculoPlaca: placa,
                  kmInicial: !editando && v ? String(v.hodometroAtual || '') : f.kmInicial,
                }))
              }}
              options={veiculos.map((v) => ({ value: v.placa, label: v.placa }))}
              onNovo={() => setModalVeiculo(true)}
              novoLabel="Cadastrar veículo"
            />
            <SelectComMais
              label="Motorista"
              value={form.motoristaId}
              required
              error={erros && !form.motoristaId}
              onChange={(motoristaId) => setForm((f) => ({ ...f, motoristaId }))}
              options={motoristas.map((m) => ({ value: m.id, label: m.nome }))}
              onNovo={() => setModalMotorista(true)}
              novoLabel="Cadastrar motorista"
            />
            <Field
              label="Origem"
              value={form.origem}
              onChange={(origem) => setForm((f) => ({ ...f, origem }))}
              required
              error={erros && !form.origem.trim()}
            />
            <Field
              label="Destino"
              value={form.destino}
              onChange={(destino) => setForm((f) => ({ ...f, destino }))}
              required
              error={erros && !form.destino.trim()}
            />
            <Field
              label="Produto"
              value={form.produto}
              onChange={(produto) => setForm((f) => ({ ...f, produto }))}
              required
              error={erros && !form.produto.trim()}
            />
            <label className="block">
              <span className="text-sm font-semibold">Status da viagem</span>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
              >
                {STATUS_VIAGEM.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            {!proprio ? (
              <>
                <Field label="NF" value={form.nf} onChange={(nf) => setForm((f) => ({ ...f, nf }))} />
                <Field
                  label="NF complementar"
                  value={form.nfComplementar}
                  onChange={(nfComplementar) => setForm((f) => ({ ...f, nfComplementar }))}
                />
              </>
            ) : null}
            <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3 sm:col-span-2">
              <div>
                <p className="text-sm font-bold text-foreground">Anexar documentos</p>
                <p className="text-xs text-muted-foreground">
                  PDF ou imagem · vários arquivos por categoria (comprovantes, CF, NF, CT-e, MDF-e, romaneio e recibo)
                </p>
              </div>
              <ArquivoLocalMultiField
                label="Comprovantes"
                pasta="comprovantes"
                values={form.comprovantesArquivo}
                onChange={(comprovantesArquivo) => setForm((f) => ({ ...f, comprovantesArquivo }))}
                botaoTexto="Adicionar comprovante"
              />
              <ArquivoLocalMultiField
                label="CF"
                pasta="comprovantes"
                values={form.comprovanteCfArquivo}
                onChange={(comprovanteCfArquivo) => setForm((f) => ({ ...f, comprovanteCfArquivo }))}
              />
              <ArquivoLocalMultiField
                label="NF"
                pasta="danfe"
                values={form.nfArquivo}
                onChange={(nfArquivo) => setForm((f) => ({ ...f, nfArquivo }))}
              />
              <ArquivoLocalMultiField
                label="CT-e"
                pasta="comprovantes"
                values={form.cteArquivo}
                onChange={(cteArquivo) => setForm((f) => ({ ...f, cteArquivo }))}
              />
              <ArquivoLocalMultiField
                label="MDF-e"
                pasta="comprovantes"
                values={form.mdfeArquivo}
                onChange={(mdfeArquivo) => setForm((f) => ({ ...f, mdfeArquivo }))}
              />
              <ArquivoLocalMultiField
                label="Romaneio"
                pasta="comprovantes"
                values={form.romaneioArquivo}
                onChange={(romaneioArquivo) => setForm((f) => ({ ...f, romaneioArquivo }))}
              />
              <ArquivoLocalMultiField
                label="Recibo"
                pasta="comprovantes"
                values={form.reciboArquivo}
                onChange={(reciboArquivo) => setForm((f) => ({ ...f, reciboArquivo }))}
              />
            </div>
            <Field
              label="Quantidade (kg)"
              value={form.qtdKg}
              onChange={(qtdKg) => atualizarQtdOuPreco({ qtdKg })}
            />
            {!proprio ? (
              <>
                <Field
                  label="Valor por saca (R$)"
                  value={form.valorSaca}
                  onChange={(valorSaca) =>
                    atualizarQtdOuPreco({ valorSaca, valorTonelada: '' })
                  }
                  placeholder="0,00"
                />
                <Field
                  label="Valor por tonelada (R$)"
                  value={form.valorTonelada}
                  onChange={(valorTonelada) =>
                    atualizarQtdOuPreco({ valorTonelada, valorSaca: '' })
                  }
                  placeholder="0,00"
                />
                <Field
                  label="Valor total do frete (R$)"
                  value={form.freteTotal}
                  onChange={(freteTotal) => {
                    setFreteManual(true)
                    setForm((f) => ({ ...f, freteTotal }))
                  }}
                  placeholder="0,00"
                />
                <Field
                  label="Pedágio (R$)"
                  value={form.valorPedagio}
                  onChange={(valorPedagio) => setForm((f) => ({ ...f, valorPedagio }))}
                  placeholder="0,00"
                />
              </>
            ) : null}
            <Field label="Km inicial" value={form.kmInicial} onChange={(kmInicial) => setForm((f) => ({ ...f, kmInicial }))} />
            <Field label="Km final" value={form.kmFinal} onChange={(kmFinal) => setForm((f) => ({ ...f, kmFinal }))} />
            {!proprio ? (
              <div className="rounded-lg bg-muted/50 px-3 py-2 text-sm sm:col-span-2">
                Sacas (auto): <strong>{preview.sacas.toFixed(2)}</strong>
                {' · '}
                Toneladas (auto): <strong>{preview.toneladas.toFixed(3)}</strong>
                {freteManual && preview.calculado > 0 ? (
                  <>
                    {' '}
                    · Calculado por {preview.porTonelada ? 'tonelada' : 'saca'}:{' '}
                    <strong>{formatBRL(preview.calculado)}</strong>
                  </>
                ) : null}
                {freteManual ? (
                  <button
                    type="button"
                    className="ml-2 font-semibold text-primary hover:underline"
                    onClick={() => {
                      setFreteManual(false)
                      setForm((f) => ({
                        ...f,
                        freteTotal: preview.calculado > 0 ? formatNumeroBr(preview.calculado) : '',
                      }))
                    }}
                  >
                    Usar calculado
                  </button>
                ) : null}
              </div>
            ) : null}
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                checked={form.fechado}
                onChange={(e) => setForm((f) => ({ ...f, fechado: e.target.checked }))}
              />
              Fechado
            </label>
          </div>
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
            kmInicial: !editando ? String(item.hodometroAtual || '') : f.kmInicial,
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

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}

function listaArquivos(valor: string | string[] | null | undefined): string[] {
  if (valor == null || valor === '') return []
  if (Array.isArray(valor)) return valor.map((p) => String(p || '').trim()).filter(Boolean)
  const texto = String(valor).trim()
  if (!texto) return []
  try {
    const parsed = JSON.parse(texto) as unknown
    if (Array.isArray(parsed)) {
      return parsed.map((p) => String(p || '').trim()).filter(Boolean)
    }
  } catch {
    /* caminho único */
  }
  return [texto]
}
