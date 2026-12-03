'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Field,
  GhostButton,
  Modal,
  NextButton,
  PageShell,
  PageTitle,
  Panel,
  PrimaryButton,
  Toast,
} from '@/components/cadastro-ui'
import { PlantioSubnav } from '@/components/plantio/plantio-subnav'
import { TIPOS_MAQUINA_AGRICOLA, rotuloTipoMaquina, type MaquinaAgricolaDto } from '@/lib/maquinario'
import { formatNumeroBr } from '@/lib/plantio'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

const vazio = {
  nome: '',
  tipo: 'TRATOR',
  marca: '',
  modelo: '',
  ano: '',
  horimetroAtual: '0',
  revisaoCadaHoras: '',
}

export default function MaquinarioAgricolaPage() {
  const [itens, setItens] = useState<MaquinaAgricolaDto[]>([])
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<MaquinaAgricolaDto | null>(null)
  const [form, setForm] = useState(vazio)
  const [salvando, setSalvando] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    const res = await fetch('/api/maquinario', { cache: 'no-store' })
    const dado = (await res.json()) as { ok?: boolean; itens?: MaquinaAgricolaDto[]; erro?: string }
    if (!res.ok || dado.ok === false) {
      avisar(
        mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao listar máquinas.')),
      )
      return
    }
    setItens(dado.itens || [])
  }, [avisar])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function abrir(item?: MaquinaAgricolaDto) {
    setEditando(item ?? null)
    setForm(
      item
        ? {
            nome: item.nome,
            tipo: item.tipo,
            marca: item.marca,
            modelo: item.modelo,
            ano: item.ano != null ? String(item.ano) : '',
            horimetroAtual: String(item.horimetroAtual || 0),
            revisaoCadaHoras: item.revisaoCadaHoras != null ? String(item.revisaoCadaHoras) : '',
          }
        : vazio,
    )
    setAberto(true)
  }

  async function salvar() {
    if (!form.nome.trim()) {
      avisar('Informe o nome.')
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/maquinario', {
        method: editando ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editando?.id,
          nome: form.nome.trim(),
          tipo: form.tipo,
          marca: form.marca,
          modelo: form.modelo,
          ano: form.ano || null,
          horimetroAtual: Number(form.horimetroAtual.replace(',', '.')) || 0,
          revisaoCadaHoras: form.revisaoCadaHoras
            ? Number(form.revisaoCadaHoras.replace(',', '.'))
            : null,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao salvar.')))
      }
      setAberto(false)
      avisar(editando ? 'Máquina atualizada.' : 'Máquina cadastrada.')
      await carregar()
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao salvar.'))
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(id: string) {
    if (!confirm('Excluir esta máquina?')) return
    const res = await fetch(`/api/maquinario?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    const dado = (await res.json()) as { ok?: boolean; itens?: MaquinaAgricolaDto[]; erro?: string }
    if (!res.ok || dado.ok === false) {
      avisar(
        mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao excluir.')),
      )
      return
    }
    setItens(dado.itens || [])
    avisar('Máquina excluída.')
  }

  return (
    <PageShell>
      <PageTitle>Máquinas e implementos agrícolas</PageTitle>
      <PlantioSubnav />
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-xl text-sm text-muted-foreground">
            Tratores, colheitadeiras e pulverizadores com <strong>horímetro (h)</strong>. A frota
            rodoviária (caminhões/KM) fica em Transportes.
          </p>
          <PrimaryButton onClick={() => abrir()}>+ Nova máquina</PrimaryButton>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-3">Nome</th>
                <th className="py-2 pr-3">Tipo</th>
                <th className="py-2 pr-3">Marca / modelo</th>
                <th className="py-2 pr-3">Horímetro</th>
                <th className="py-2 pr-3">Revisão a cada</th>
                <th className="py-2">Ações</th>
              </tr>
            </thead>
            <tbody>
              {itens.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-muted-foreground">
                    Nenhuma máquina cadastrada.
                  </td>
                </tr>
              ) : (
                itens.map((m) => (
                  <tr key={m.id} className="border-b border-border/60">
                    <td className="py-2.5 pr-3 font-semibold">{m.nome}</td>
                    <td className="py-2.5 pr-3">{rotuloTipoMaquina(m.tipo)}</td>
                    <td className="py-2.5 pr-3">
                      {[m.marca, m.modelo].filter(Boolean).join(' ') || '—'}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {formatNumeroBr(m.horimetroAtual, 1)} h
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {m.revisaoCadaHoras != null
                        ? `${formatNumeroBr(m.revisaoCadaHoras, 0)} h`
                        : '—'}
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        className="mr-3 text-sm font-semibold text-primary"
                        onClick={() => abrir(m)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="text-sm font-semibold text-destructive"
                        onClick={() => void excluir(m.id)}
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {aberto ? (
        <Modal
          title={editando ? 'Editar máquina' : 'Nova máquina'}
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
          <div className="grid gap-3">
            <Field
              label="Nome"
              value={form.nome}
              onChange={(nome) => setForm((a) => ({ ...a, nome }))}
              required
            />
            <label className="block text-sm">
              <span className="font-semibold">Tipo</span>
              <select
                className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                value={form.tipo}
                onChange={(e) => setForm((a) => ({ ...a, tipo: e.target.value }))}
              >
                {TIPOS_MAQUINA_AGRICOLA.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Marca"
                value={form.marca}
                onChange={(marca) => setForm((a) => ({ ...a, marca }))}
              />
              <Field
                label="Modelo"
                value={form.modelo}
                onChange={(modelo) => setForm((a) => ({ ...a, modelo }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field
                label="Ano"
                value={form.ano}
                onChange={(ano) => setForm((a) => ({ ...a, ano }))}
              />
              <Field
                label="Horímetro atual (h)"
                value={form.horimetroAtual}
                onChange={(horimetroAtual) => setForm((a) => ({ ...a, horimetroAtual }))}
              />
              <Field
                label="Revisão a cada (h)"
                value={form.revisaoCadaHoras}
                onChange={(revisaoCadaHoras) => setForm((a) => ({ ...a, revisaoCadaHoras }))}
              />
            </div>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
