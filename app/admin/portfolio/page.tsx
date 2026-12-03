'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  FileWarning,
  LayoutDashboard,
  Loader2,
  ShoppingCart,
  ShieldAlert,
  Wrench,
} from 'lucide-react'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { hrefManutencaoPreventiva } from '@/lib/transportes'
import type { PortfolioFazenda, PortfolioKpis, PortfolioResposta } from '@/lib/admin-portfolio'
import { buscarSessao, type UsuarioPublico } from '@/lib/auth-client'
import { entrarNaContaEIr } from '@/lib/trocar-conta-ativa'
import { ExportContadorBotao } from '@/components/export-contador-dialog'
import { GhostButton, PageHeader, PageShell, Toast } from '@/components/cadastro-ui'
import { KpiCard, KpiGrid } from '@/components/ui/kpi-card'
import {
  DataTable,
  DtBody,
  DtHead,
  DtRow,
  DtTd,
  DtTh,
} from '@/components/ui/data-table'
import {
  ListCard,
  ListCardActionButton,
  ListCardActions,
  ListCardHeader,
  ListCardMeta,
} from '@/components/ui/mobile/list-card'

function rotuloCert(status: PortfolioFazenda['certificado']['status']): {
  texto: string
  classe: string
} {
  if (status === 'ok') return { texto: 'Válido', classe: 'bg-[#e8f7ee] text-[#1a8f40]' }
  if (status === 'a-vencer') return { texto: 'Vencendo', classe: 'bg-[#fff1e4] text-[#d97706]' }
  if (status === 'vencido') return { texto: 'Vencido', classe: 'bg-[#fde8e6] text-[#c5221f]' }
  return { texto: 'Ausente', classe: 'bg-[#eef0ef] text-[#6b726e]' }
}

function formatarSync(iso: string | null): string {
  if (!iso) return 'Nunca sincronizou'
  try {
    return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Belem' })
  } catch {
    return iso
  }
}

function mesRotulo(mes: string): string {
  const [y, m] = mes.split('-')
  const nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  return `${nomes[Number(m) - 1] || m}/${y}`
}

function AcaoRapida({
  label,
  busy,
  disabled,
  onClick,
  primary,
}: {
  label: string
  busy?: boolean
  disabled?: boolean
  onClick: () => void
  primary?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={
        primary
          ? 'h-8 rounded-lg bg-[#1fa34a] px-3 text-xs font-bold text-white disabled:opacity-50'
          : 'h-8 rounded-lg border border-[#d7dbd8] px-3 text-xs font-bold text-[#3c4240] hover:bg-[#f5f7f6] disabled:opacity-50'
      }
    >
      {busy ? 'Abrindo…' : label}
    </button>
  )
}

export default function AdminPortfolioPage() {
  const router = useRouter()
  const [eu, setEu] = useState<UsuarioPublico | null>(null)
  const [dados, setDados] = useState<PortfolioResposta | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [indoPara, setIndoPara] = useState<string | null>(null)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro('')
    try {
      const sessao = await buscarSessao()
      if (!sessao || sessao.funcao !== 'ADMIN') {
        setEu(sessao)
        router.replace('/')
        return
      }
      setEu(sessao)
      const res = await fetch('/api/admin/portfolio', { cache: 'no-store' })
      const json = (await res.json()) as PortfolioResposta | { ok: false; erro?: string }
      if (!res.ok || !('fazendas' in json)) {
        setErro(
          mensagemDePayload(json) ||
            (await mensagemErroResposta(res, 'Não foi possível carregar o portfólio.')),
        )
        return
      }
      setDados(json)
    } catch (erro) {
      setErro(mensagemErroCatch(erro, 'Não foi possível carregar o portfólio.'))
    } finally {
      setCarregando(false)
    }
  }, [router])

  useEffect(() => {
    void carregar()
  }, [carregar])

  async function abrir(contaId: string, destino: string, chave: string) {
    if (indoPara) return
    setIndoPara(chave)
    try {
      await entrarNaContaEIr(contaId, destino)
    } catch (e) {
      setToast({
        text: e instanceof Error ? e.message : 'Falha ao entrar na fazenda.',
        tick: Date.now(),
      })
      setIndoPara(null)
    }
  }

  if (!eu && carregando) {
    return (
      <PageShell>
        <p className="inline-flex items-center gap-2 text-sm text-[#6b726e]">
          <Loader2 className="size-4 animate-spin" /> Carregando portfólio…
        </p>
      </PageShell>
    )
  }

  if (eu && eu.funcao !== 'ADMIN') return null

  const kpis: PortfolioKpis = dados?.kpis || {
    fazendas: 0,
    certificadosAlerta: 0,
    comprasParaTriar: 0,
    notasErroOuRascunho: 0,
    alertasPreventivas: 0,
  }
  const fazendas = dados?.fazendas || []

  return (
    <PageShell>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <PageHeader
          title="Portfólio multi-fazenda"
          description="Visão consolidada de certificados, compras DistDFe, NF-e e alertas de frota — exclusivo ADMIN."
        />
        <GhostButton onClick={() => router.push('/')}>Visão da fazenda ativa</GhostButton>
      </div>

      <div className="mt-5">
        <KpiGrid cols={5}>
          <KpiCard label="Fazendas" value={String(kpis.fazendas)} icon={LayoutDashboard} tone="slate" />
          <KpiCard
            label="Certificados em alerta"
            value={String(kpis.certificadosAlerta)}
            icon={ShieldAlert}
            tone="amber"
          />
          <KpiCard
            label="Compras para triar"
            value={String(kpis.comprasParaTriar)}
            icon={ShoppingCart}
            tone="sky"
          />
          <KpiCard
            label="Notas erro / rascunho"
            value={String(kpis.notasErroOuRascunho)}
            icon={FileWarning}
            tone="rose"
          />
          <KpiCard
            label="Alertas preventivos"
            value={String(kpis.alertasPreventivas || 0)}
            icon={Wrench}
            tone="amber"
          />
        </KpiGrid>
      </div>

      {erro ? <p className="mt-4 text-sm font-semibold text-[#8a1f15]">{erro}</p> : null}

      {carregando && !dados ? (
        <p className="mt-6 inline-flex items-center gap-2 text-sm text-[#6b726e]">
          <Loader2 className="size-4 animate-spin" /> Agregando contas…
        </p>
      ) : null}

      <ul className="mt-6 space-y-3 sm:hidden">
        {fazendas.map((f) => {
          const cert = rotuloCert(f.certificado.status)
          return (
            <ListCard key={f.contaId}>
              <ListCardHeader
                title={f.nome}
                subtitle={
                  f.produtores.length
                    ? f.produtores.map((p) => p.nome).join(', ')
                    : 'Sem produtores ativos'
                }
                badge={
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${cert.classe}`}>
                    A1 {cert.texto}
                  </span>
                }
              />
              <div className="mt-3 space-y-1.5">
                <ListCardMeta
                  label="Validade A1"
                  value={
                    f.certificado.validadeFim
                      ? `${f.certificado.validadeFim}${
                          typeof f.certificado.diasRestantes === 'number'
                            ? ` (${f.certificado.diasRestantes}d)`
                            : ''
                        }`
                      : '—'
                  }
                />
                <ListCardMeta
                  label="Aguardando XML"
                  value={f.compras.aguardandoXml}
                />
                <ListCardMeta label="Pronto triagem" value={f.compras.prontoTriagem} />
                <ListCardMeta
                  label={`NF-e ${mesRotulo(f.notasMes.mes)}`}
                  value={`${f.notasMes.autorizadas} ok · ${f.notasMes.rascunhos} rasc. · ${f.notasMes.rejeitadas} rej.`}
                />
                <ListCardMeta label="Última SEFAZ" value={formatarSync(f.compras.ultimaSyncSefaz)} />
                <ListCardMeta
                  label="Preventivas"
                  value={
                    f.transportes?.alertasPreventivas
                      ? `${f.transportes.alertasPreventivas} alerta(s)`
                      : 'Em dia'
                  }
                />
                {(f.transportes?.alertasLista || []).slice(0, 2).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="block w-full text-left text-xs font-semibold text-[#b45309] underline-offset-2 hover:underline"
                    disabled={Boolean(indoPara)}
                    onClick={() =>
                      void abrir(
                        f.contaId,
                        hrefManutencaoPreventiva(a.placa, true),
                        `${f.contaId}-prev-${a.id}`,
                      )
                    }
                  >
                    {a.placa} · {a.itemServico} · {a.rotuloRestante}
                  </button>
                ))}
              </div>
              <ListCardActions className="grid-cols-2">
                <ListCardActionButton
                  disabled={Boolean(indoPara)}
                  onClick={() => void abrir(f.contaId, '/compras', `${f.contaId}-compras`)}
                  className="border-transparent bg-primary/10 text-primary"
                >
                  {indoPara === `${f.contaId}-compras` ? '…' : 'Compras'}
                </ListCardActionButton>
                <ListCardActionButton
                  disabled={Boolean(indoPara)}
                  onClick={() =>
                    void abrir(f.contaId, '/configuracoes/certificados', `${f.contaId}-cert`)
                  }
                >
                  {indoPara === `${f.contaId}-cert` ? '…' : 'Certificado'}
                </ListCardActionButton>
                <ListCardActionButton
                  disabled={Boolean(indoPara)}
                  onClick={() => void abrir(f.contaId, '/', `${f.contaId}-notas`)}
                >
                  {indoPara === `${f.contaId}-notas` ? '…' : 'Notas'}
                </ListCardActionButton>
                <ExportContadorBotao
                  label="Exportar Contador"
                  contaIdInicial={f.contaId}
                  mesInicial={Number(f.notasMes.mes.split('-')[1])}
                  anoInicial={Number(f.notasMes.mes.split('-')[0])}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-xl border border-[#1fa34a] bg-[#e8f7ee] px-2 text-xs font-bold text-[#1a8f40]"
                />
              </ListCardActions>
            </ListCard>
          )
        })}
        {!carregando && fazendas.length === 0 ? (
          <li className="text-sm text-[#6b726e]">Nenhuma conta cadastrada.</li>
        ) : null}
      </ul>

      <div className="mt-6 hidden sm:block">
        <DataTable>
          <DtHead>
            <DtTh>Fazenda</DtTh>
            <DtTh>Certificado A1</DtTh>
            <DtTh>Compras / DistDFe</DtTh>
            <DtTh>NF-e (mês)</DtTh>
            <DtTh>Preventivas</DtTh>
            <DtTh>Ações</DtTh>
          </DtHead>
          <DtBody>
            {fazendas.map((f) => {
              const cert = rotuloCert(f.certificado.status)
              return (
                <DtRow key={f.contaId}>
                  <DtTd>
                    <p className="font-semibold text-[#1d201f]">{f.nome}</p>
                    <p className="text-xs text-[#6b726e]">
                      {f.produtores.length
                        ? f.produtores.map((p) => p.nome).join(' · ')
                        : 'Sem produtores'}
                    </p>
                  </DtTd>
                  <DtTd>
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${cert.classe}`}>
                      {cert.texto}
                    </span>
                    <p className="mt-1 text-xs text-[#5b625f]">
                      {f.certificado.validadeFim
                        ? `Até ${f.certificado.validadeFim}`
                        : 'Sem validade'}
                      {typeof f.certificado.diasRestantes === 'number'
                        ? ` · ${f.certificado.diasRestantes} dias`
                        : ''}
                    </p>
                    {f.certificado.status !== 'ok' && f.certificado.mensagem ? (
                      <p className="mt-1 flex items-start gap-1 text-xs text-[#8a5a00]">
                        <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                        <span className="line-clamp-2">{f.certificado.mensagem}</span>
                      </p>
                    ) : null}
                  </DtTd>
                  <DtTd>
                    <p className="text-sm text-[#2b2f2d]">
                      <span className="font-semibold text-[#b45309]">{f.compras.aguardandoXml}</span>{' '}
                      aguardando XML
                    </p>
                    <p className="text-sm text-[#2b2f2d]">
                      <span className="font-semibold text-[#0369a1]">{f.compras.prontoTriagem}</span>{' '}
                      pronto para triagem
                    </p>
                    <p className="mt-1 text-xs text-[#8b928f]">
                      Última SEFAZ: {formatarSync(f.compras.ultimaSyncSefaz)}
                    </p>
                  </DtTd>
                  <DtTd>
                    <p className="text-sm">
                      <span className="font-semibold text-[#1a8f40]">{f.notasMes.autorizadas}</span>{' '}
                      autorizadas
                    </p>
                    <p className="text-sm">
                      <span className="font-semibold text-[#6b726e]">{f.notasMes.rascunhos}</span>{' '}
                      rascunho
                    </p>
                    <p className="text-sm">
                      <span className="font-semibold text-[#c5221f]">{f.notasMes.rejeitadas}</span>{' '}
                      rejeição/erro
                    </p>
                    <p className="mt-1 text-xs text-[#8b928f]">{mesRotulo(f.notasMes.mes)}</p>
                  </DtTd>
                  <DtTd>
                    <p className="text-sm">
                      <span
                        className={`font-semibold ${
                          (f.transportes?.alertasPreventivas || 0) > 0
                            ? 'text-[#b45309]'
                            : 'text-[#1a8f40]'
                        }`}
                      >
                        {f.transportes?.alertasPreventivas || 0}
                      </span>{' '}
                      alerta(s)
                    </p>
                    <ul className="mt-1 space-y-1">
                      {(f.transportes?.alertasLista || []).slice(0, 3).map((a) => (
                        <li key={a.id}>
                          <button
                            type="button"
                            className="text-left text-xs font-semibold text-[#b45309] underline-offset-2 hover:underline"
                            disabled={Boolean(indoPara)}
                            onClick={() =>
                              void abrir(
                                f.contaId,
                                hrefManutencaoPreventiva(a.placa, true),
                                `${f.contaId}-prev-${a.id}`,
                              )
                            }
                          >
                            {a.placa} · {a.rotuloRestante}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {(f.transportes?.alertasPreventivas || 0) > 0 ? (
                      <AcaoRapida
                        label="Ver manutenção"
                        busy={indoPara === `${f.contaId}-manut`}
                        disabled={Boolean(indoPara)}
                        onClick={() =>
                          void abrir(
                            f.contaId,
                            hrefManutencaoPreventiva(null, true),
                            `${f.contaId}-manut`,
                          )
                        }
                      />
                    ) : null}
                  </DtTd>
                  <DtTd>
                    <div className="flex flex-col items-stretch gap-1.5">
                      <AcaoRapida
                        primary
                        label="Abrir Compras"
                        busy={indoPara === `${f.contaId}-compras`}
                        disabled={Boolean(indoPara)}
                        onClick={() => void abrir(f.contaId, '/compras', `${f.contaId}-compras`)}
                      />
                      <AcaoRapida
                        label="Ver Certificado"
                        busy={indoPara === `${f.contaId}-cert`}
                        disabled={Boolean(indoPara)}
                        onClick={() =>
                          void abrir(f.contaId, '/configuracoes/certificados', `${f.contaId}-cert`)
                        }
                      />
                      <AcaoRapida
                        label="Ir para Notas"
                        busy={indoPara === `${f.contaId}-notas`}
                        disabled={Boolean(indoPara)}
                        onClick={() => void abrir(f.contaId, '/', `${f.contaId}-notas`)}
                      />
                      <ExportContadorBotao
                        label="Pacote contador"
                        contaIdInicial={f.contaId}
                        mesInicial={Number(f.notasMes.mes.split('-')[1])}
                        anoInicial={Number(f.notasMes.mes.split('-')[0])}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#1fa34a] bg-[#e8f7ee] px-3 text-xs font-bold text-[#1a8f40]"
                      />
                    </div>
                  </DtTd>
                </DtRow>
              )
            })}
            {!carregando && fazendas.length === 0 ? (
              <DtRow>
                <DtTd className="text-sm text-[#6b726e]">Nenhuma conta cadastrada.</DtTd>
                <DtTd>{''}</DtTd>
                <DtTd>{''}</DtTd>
                <DtTd>{''}</DtTd>
                <DtTd>{''}</DtTd>
              </DtRow>
            ) : null}
          </DtBody>
        </DataTable>
      </div>

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
