'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, Plus } from 'lucide-react'
import {
  Field,
  GhostButton,
  Modal,
  NextButton,
  PageShell, PageTitle,
  Panel,
  PrimaryButton,
  RowIconActions,
  Toast,
} from '@/components/cadastro-ui'

import { ApuracaoPainelTalhao } from '@/components/plantio/apuracao-painel'
import { PlantioSubnav } from '@/components/plantio/plantio-subnav'
import {
  formatHa,
  numeroBr,
  type ApuracaoSafraDto,
  type SafraDto,
  type TalhaoDto,
} from '@/lib/plantio'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'

type PropriedadeOpcao = { id: string; nome: string; areaHa?: number }

const formVazio = { nome: '', areaHectares: '', propriedadeId: '', safraId: '' }

export default function PlantioTalhoesPage() {
  const [talhoes, setTalhoes] = useState<TalhaoDto[]>([])
  const [safras, setSafras] = useState<SafraDto[]>([])
  const [apuracoes, setApuracoes] = useState<ApuracaoSafraDto[]>([])
  const [propriedades, setPropriedades] = useState<PropriedadeOpcao[]>([])
  const [filtroPropriedade, setFiltroPropriedade] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<TalhaoDto | null>(null)
  const [form, setForm] = useState(formVazio)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [resTalhoes, resSafras, resProps, resAp] = await Promise.all([
        fetch('/api/plantio/talhoes', { cache: 'no-store' }),
        fetch('/api/plantio/safras', { cache: 'no-store' }),
        fetch('/api/cadastros/propriedades', { cache: 'no-store' }),
        fetch('/api/plantio/apuracao', { cache: 'no-store' }),
      ])
      if (!resTalhoes.ok) {
        throw new Error(await mensagemErroResposta(resTalhoes, 'Não foi possível carregar talhões.'))
      }
      if (!resSafras.ok) {
        throw new Error(await mensagemErroResposta(resSafras, 'Não foi possível carregar safras.'))
      }
      if (!resProps.ok) {
        throw new Error(await mensagemErroResposta(resProps, 'Não foi possível carregar propriedades.'))
      }
      const dadoTalhoes = (await resTalhoes.json()) as { talhoes: TalhaoDto[] }
      const dadoSafras = (await resSafras.json()) as { safras: SafraDto[] }
      const props = (await resProps.json()) as PropriedadeOpcao[]
      setTalhoes(dadoTalhoes.talhoes || [])
      setSafras(dadoSafras.safras || [])
      setPropriedades(Array.isArray(props) ? props.filter((item) => item.id) : [])
      if (resAp.ok) {
        const ap = (await resAp.json()) as { apuracoes?: ApuracaoSafraDto[] }
        setApuracoes(ap.apuracoes || [])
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

  const porPropriedade = useMemo(() => {
    const mapa = new Map<string, { nome: string; itens: TalhaoDto[]; area: number }>()
    for (const talhao of talhoes) {
      if (filtroPropriedade && talhao.propriedadeId !== filtroPropriedade) continue
      const chave = talhao.propriedadeId
      const nome = talhao.propriedade?.nome || propriedades.find((item) => item.id === chave)?.nome || 'Propriedade'
      const atual = mapa.get(chave) || { nome, itens: [], area: 0 }
      atual.itens.push(talhao)
      atual.area += talhao.areaHectares || 0
      mapa.set(chave, atual)
    }
    return [...mapa.entries()]
  }, [talhoes, filtroPropriedade, propriedades])

  function abrir(item?: TalhaoDto) {
    setEditando(item ?? null)
    if (item) {
      setForm({
        nome: item.nome,
        areaHectares: String(item.areaHectares || ''),
        propriedadeId: item.propriedadeId,
        safraId: item.safraId,
      })
    } else {
      setForm({
        ...formVazio,
        propriedadeId: filtroPropriedade || propriedades[0]?.id || '',
        safraId: safras.find((s) => s.status !== 'CONCLUIDA')?.id || safras[0]?.id || '',
      })
    }
    setErros(false)
    setAberto(true)
  }

  async function salvar() {
    if (!form.nome.trim() || !form.propriedadeId || !form.safraId || !form.areaHectares) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/plantio/talhoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editando?.id,
          nome: form.nome.trim(),
          areaHectares: numeroBr(form.areaHectares),
          propriedadeId: form.propriedadeId,
          safraId: form.safraId,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível salvar o talhão.')),
        )
      }
      setAberto(false)
      avisar(editando ? 'Talhão atualizado.' : 'Talhão cadastrado.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(id: string) {
    if (!window.confirm('Excluir este talhão? Operações vinculadas também serão removidas.')) return
    try {
      const res = await fetch(`/api/plantio/talhoes?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível excluir.')),
        )
      }
      avisar('Talhão excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  return (
    <PageShell>
      <PageTitle>Talhões</PageTitle>
      <PlantioSubnav />

      <Panel>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">Mapa por propriedade</h2>
            <p className="text-sm text-muted-foreground">Áreas em hectares vinculadas a safras ativas.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filtroPropriedade}
              onChange={(event) => setFiltroPropriedade(event.target.value)}
              disabled={carregando}
              className="h-11 rounded-lg border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary disabled:opacity-60"
            >
              <option value="">Todas as propriedades</option>
              {propriedades.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
            <PrimaryButton onClick={abrir}>
              <span className="inline-flex items-center gap-2">
                <Plus className="size-4" /> Novo talhão
              </span>
            </PrimaryButton>
          </div>
        </div>

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando talhões…
          </div>
        ) : porPropriedade.length === 0 ? (
          <p className="py-8 text-sm text-muted-foreground">Nenhum talhão cadastrado ainda.</p>
        ) : (
          <div className="flex flex-col gap-5">
            {porPropriedade.map(([id, grupo]) => (
              <section key={id}>
                <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                  <h3 className="font-bold text-foreground">{grupo.nome}</h3>
                  <p className="text-sm font-semibold text-muted-foreground">{formatHa(grupo.area)}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {grupo.itens.map((talhao) => {
                    const apuracao = apuracoes
                      .flatMap((a) => a.talhoes)
                      .find((t) => t.talhaoId === talhao.id)
                    return (
                      <article key={talhao.id} className="rounded-xl border border-border bg-card p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-foreground">{talhao.nome}</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {talhao.safra?.nome || 'Safra'} · {talhao.safra?.cultura || '—'}
                            </p>
                          </div>
                          <RowIconActions
                            onEdit={() => abrir(talhao)}
                            onDelete={() => void excluir(talhao.id)}
                          />
                        </div>
                        <p className="mt-3 text-2xl font-black text-primary">
                          {formatHa(talhao.areaHectares)}
                        </p>
                        {apuracao ? <ApuracaoPainelTalhao apuracao={apuracao} /> : null}
                      </article>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </Panel>

      {aberto ? (
        <Modal
          title={editando ? 'Editar talhão' : 'Novo talhão'}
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
          <div className="grid gap-4">
            <Field label="Nome" value={form.nome} onChange={(nome) => setForm((atual) => ({ ...atual, nome }))} required error={erros && !form.nome.trim()} />
            <Field
              label="Área (hectares)"
              value={form.areaHectares}
              onChange={(areaHectares) => setForm((atual) => ({ ...atual, areaHectares }))}
              required
              error={erros && !form.areaHectares}
            />
            <label className="block">
              <span className="text-sm font-semibold text-foreground">
                Propriedade <span className="text-destructive">*</span>
              </span>
              <select
                value={form.propriedadeId}
                onChange={(event) => setForm((atual) => ({ ...atual, propriedadeId: event.target.value }))}
                className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm outline-none focus:border-primary ${erros && !form.propriedadeId ? 'border-destructive' : 'border-input'}`}
              >
                <option value="">Selecione</option>
                {propriedades.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </select>
              {!propriedades.length ? <span className="mt-1 block text-xs text-muted-foreground">Cadastre uma propriedade em Cadastros antes.</span> : null}
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-foreground">
                Safra <span className="text-destructive">*</span>
              </span>
              <select
                value={form.safraId}
                onChange={(event) => setForm((atual) => ({ ...atual, safraId: event.target.value }))}
                className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm outline-none focus:border-primary ${erros && !form.safraId ? 'border-destructive' : 'border-input'}`}
              >
                <option value="">Selecione</option>
                {safras.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome} ({item.cultura})
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
