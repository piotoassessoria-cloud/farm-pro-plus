'use client'

import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'

import { useState } from 'react'
import { Field, GhostButton, Modal, NextButton } from '@/components/cadastro-ui'
import { CATEGORIAS_ESTOQUE, UNIDADES_ESTOQUE } from '@/lib/estoque'
import { salvarCategoriaDespesaExtra, TIPOS_VEICULO, type CategoriaDespesaOpcao } from '@/lib/transportes'

type VeiculoCriado = { id: string; placa: string; modelo: string; marca: string; tipo: string; hodometroAtual: number }
type MotoristaCriado = { id: string; nome: string; cpf: string }
type EstoqueCriado = { id: string; nome: string; categoria: string; unidadeMedida: string }

export function VeiculoRapidoModal({
  open,
  onClose,
  onCriado,
}: {
  open: boolean
  onClose: () => void
  onCriado: (item: VeiculoCriado) => void
}) {
  const [form, setForm] = useState({ placa: '', modelo: '', marca: '', tipo: 'CAMINHAO' })
  const [erros, setErros] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState('')

  if (!open) return null

  async function salvar() {
    if (!form.placa.trim()) {
      setErros(true)
      return
    }
    setSalvando(true)
    setAviso('')
    try {
      const res = await fetch('/api/transportes/veiculos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          placa: form.placa.trim(),
          modelo: form.modelo.trim() || 'Veículo',
          marca: form.marca.trim() || 'Frota',
          tipo: form.tipo,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; item?: VeiculoCriado; erro?: string }
      if (!res.ok || dado.ok === false || !dado.item) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao cadastrar veículo.')),
        )
      }
      onCriado(dado.item)
      setForm({ placa: '', modelo: '', marca: '', tipo: 'CAMINHAO' })
      onClose()
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'Falha ao cadastrar.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal
      title="Novo veículo"
      onClose={() => !salvando && onClose()}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancelar</GhostButton>
          <NextButton onClick={() => void salvar()} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar e usar'}
          </NextButton>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Placa" value={form.placa} onChange={(placa) => setForm((a) => ({ ...a, placa }))} required error={erros && !form.placa.trim()} />
        <Field label="Marca" value={form.marca} onChange={(marca) => setForm((a) => ({ ...a, marca }))} />
        <Field label="Modelo" value={form.modelo} onChange={(modelo) => setForm((a) => ({ ...a, modelo }))} />
        <label className="block">
          <span className="text-sm font-semibold">Tipo</span>
          <select
            value={form.tipo}
            onChange={(e) => setForm((a) => ({ ...a, tipo: e.target.value }))}
            className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
          >
            {TIPOS_VEICULO.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        {aviso ? <p className="text-sm font-semibold text-destructive">{aviso}</p> : null}
      </div>
    </Modal>
  )
}

export function MotoristaRapidoModal({
  open,
  onClose,
  onCriado,
}: {
  open: boolean
  onClose: () => void
  onCriado: (item: MotoristaCriado) => void
}) {
  const [form, setForm] = useState({ nome: '', cpf: '', cnh: '', telefone: '' })
  const [erros, setErros] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState('')

  if (!open) return null

  async function salvar() {
    if (!form.nome.trim() || !form.cpf.trim()) {
      setErros(true)
      return
    }
    setSalvando(true)
    setAviso('')
    try {
      const res = await fetch('/api/transportes/motoristas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: form.nome.trim(),
          cpf: form.cpf.trim(),
          cnh: form.cnh.trim() || undefined,
          telefone: form.telefone.trim() || undefined,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; item?: MotoristaCriado; erro?: string }
      if (!res.ok || dado.ok === false || !dado.item) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao cadastrar motorista.')),
        )
      }
      onCriado(dado.item)
      setForm({ nome: '', cpf: '', cnh: '', telefone: '' })
      onClose()
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'Falha ao cadastrar.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal
      title="Novo motorista"
      onClose={() => !salvando && onClose()}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancelar</GhostButton>
          <NextButton onClick={() => void salvar()} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar e usar'}
          </NextButton>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Nome" value={form.nome} onChange={(nome) => setForm((a) => ({ ...a, nome }))} required error={erros && !form.nome.trim()} />
        <Field label="CPF" value={form.cpf} onChange={(cpf) => setForm((a) => ({ ...a, cpf }))} required error={erros && !form.cpf.trim()} />
        <Field label="CNH" value={form.cnh} onChange={(cnh) => setForm((a) => ({ ...a, cnh }))} />
        <Field label="Telefone" value={form.telefone} onChange={(telefone) => setForm((a) => ({ ...a, telefone }))} />
        {aviso ? <p className="text-sm font-semibold text-destructive">{aviso}</p> : null}
      </div>
    </Modal>
  )
}

export function EstoqueRapidoModal({
  open,
  onClose,
  onCriado,
}: {
  open: boolean
  onClose: () => void
  onCriado: (item: EstoqueCriado) => void
}) {
  const [form, setForm] = useState({ nome: '', categoria: 'INSUMO', unidadeMedida: 'KG' })
  const [erros, setErros] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState('')

  if (!open) return null

  async function salvar() {
    if (!form.nome.trim()) {
      setErros(true)
      return
    }
    setSalvando(true)
    setAviso('')
    try {
      const res = await fetch('/api/estoque', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entidade: 'item',
          dado: {
            nome: form.nome.trim(),
            categoria: form.categoria,
            unidadeMedida: form.unidadeMedida,
            quantidade: 0,
            custoMedio: 0,
          },
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; item?: EstoqueCriado; erro?: string }
      if (!res.ok || dado.ok === false || !dado.item) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao cadastrar item.')),
        )
      }
      onCriado(dado.item)
      setForm({ nome: '', categoria: 'INSUMO', unidadeMedida: 'KG' })
      onClose()
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'Falha ao cadastrar.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Modal
      title="Novo item de estoque"
      onClose={() => !salvando && onClose()}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancelar</GhostButton>
          <NextButton onClick={() => void salvar()} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar e usar'}
          </NextButton>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Nome" value={form.nome} onChange={(nome) => setForm((a) => ({ ...a, nome }))} required error={erros && !form.nome.trim()} />
        <label className="block">
          <span className="text-sm font-semibold">Categoria</span>
          <select
            value={form.categoria}
            onChange={(e) => setForm((a) => ({ ...a, categoria: e.target.value }))}
            className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            {CATEGORIAS_ESTOQUE.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Unidade</span>
          <select
            value={form.unidadeMedida}
            onChange={(e) => setForm((a) => ({ ...a, unidadeMedida: e.target.value }))}
            className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            {UNIDADES_ESTOQUE.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        {aviso ? <p className="text-sm font-semibold text-destructive">{aviso}</p> : null}
      </div>
    </Modal>
  )
}

export function CategoriaRapidoModal({
  open,
  onClose,
  onCriado,
  contaId,
}: {
  open: boolean
  onClose: () => void
  onCriado: (item: CategoriaDespesaOpcao) => void
  /** Conta ativa — categorias personalizadas ficam isoladas por contaId. */
  contaId?: string | null
}) {
  const [nome, setNome] = useState('')
  const [erros, setErros] = useState(false)
  const [aviso, setAviso] = useState('')

  if (!open) return null

  function salvar() {
    if (!nome.trim()) {
      setErros(true)
      return
    }
    setAviso('')
    try {
      const item = salvarCategoriaDespesaExtra(nome, contaId)
      onCriado(item)
      setNome('')
      setErros(false)
      onClose()
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'Falha ao cadastrar.')
    }
  }

  return (
    <Modal
      title="Nova categoria"
      onClose={onClose}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancelar</GhostButton>
          <NextButton onClick={salvar}>Salvar e usar</NextButton>
        </>
      }
    >
      <div className="grid gap-4">
        <Field
          label="Nome da categoria"
          value={nome}
          onChange={setNome}
          required
          error={erros && !nome.trim()}
          placeholder="Ex.: Folha, Pedágio, Lavagem…"
        />
        <p className="text-xs text-muted-foreground">
          Salva na conta ativa (ordem alfabética, sem duplicatas) e fica disponível nos próximos
          lançamentos deste ambiente.
        </p>
        {aviso ? <p className="text-sm font-semibold text-destructive">{aviso}</p> : null}
      </div>
    </Modal>
  )
}
