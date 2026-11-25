'use client'

import { useState } from 'react'
import { Field, GhostButton, Modal, NextButton } from '@/components/cadastro-ui'
import {
  CAD_CLIENTES_KEY,
  clientesIniciais,
  loadCadastro,
  saveCadastro,
  type ClienteCadastro,
} from './types'

type Props = {
  open: boolean
  onClose: () => void
  onCriado: (cliente: ClienteCadastro) => void
}

const vazio = {
  nome: '',
  documento: '',
  inscricaoEstadual: 'ISENTO',
  municipioUf: '',
  endereco: '',
  email: '',
}

export function ClienteRapidoDialog({ open, onClose, onCriado }: Props) {
  const [form, setForm] = useState(vazio)
  const [erros, setErros] = useState(false)
  const [salvando, setSalvando] = useState(false)

  if (!open) return null

  function salvar() {
    if (!form.nome.trim() || !form.documento.trim() || !form.municipioUf.trim()) {
      setErros(true)
      return
    }
    setSalvando(true)
    const clientes = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
    const novo: ClienteCadastro = {
      id: crypto.randomUUID(),
      nome: form.nome.trim(),
      documento: form.documento.trim(),
      inscricaoEstadual: form.inscricaoEstadual.trim() || 'ISENTO',
      municipioUf: form.municipioUf.trim(),
      endereco: form.endereco.trim() || 'ZONA RURAL',
      email: form.email.trim(),
      ativo: true,
      indicadorIe: form.inscricaoEstadual.trim().toUpperCase() === 'ISENTO' ? 'Não contribuinte' : 'Contribuinte ICMS',
    }
    saveCadastro(CAD_CLIENTES_KEY, [novo, ...clientes])
    onCriado(novo)
    setForm(vazio)
    setErros(false)
    setSalvando(false)
    onClose()
  }

  return (
    <Modal
      title="Novo cliente"
      onClose={() => !salvando && onClose()}
      footer={
        <>
          <GhostButton onClick={onClose}>Cancelar</GhostButton>
          <NextButton onClick={salvar} disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar e usar'}
          </NextButton>
        </>
      }
    >
      <div className="grid gap-4">
        <Field
          label="Nome / Razão social"
          value={form.nome}
          onChange={(nome) => setForm((a) => ({ ...a, nome }))}
          required
          error={erros && !form.nome.trim()}
        />
        <Field
          label="CPF / CNPJ"
          value={form.documento}
          onChange={(documento) => setForm((a) => ({ ...a, documento }))}
          required
          error={erros && !form.documento.trim()}
        />
        <Field
          label="Inscrição estadual"
          value={form.inscricaoEstadual}
          onChange={(inscricaoEstadual) => setForm((a) => ({ ...a, inscricaoEstadual }))}
          placeholder="ISENTO"
        />
        <Field
          label="Município / UF"
          value={form.municipioUf}
          onChange={(municipioUf) => setForm((a) => ({ ...a, municipioUf }))}
          required
          error={erros && !form.municipioUf.trim()}
          placeholder="Ex: Paragominas / PA"
        />
        <Field label="Endereço" value={form.endereco} onChange={(endereco) => setForm((a) => ({ ...a, endereco }))} />
        <Field label="E-mail" value={form.email} onChange={(email) => setForm((a) => ({ ...a, email }))} />
      </div>
    </Modal>
  )
}
