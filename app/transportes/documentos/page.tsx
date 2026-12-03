'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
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
import { InputDataBR } from '@/components/padrao'
import { ArquivoLocalField } from '@/components/transportes/arquivo-local'
import { TransportesSubnav } from '@/components/transportes/transportes-subnav'
import { formatDataBr, paraInputDate } from '@/lib/plantio'
import { UFS_BRASIL, nomeArquivoCurto, type AetEstadualDto } from '@/lib/conjunto-aet'
import type { DocumentoFrotaDto, MotoristaDto, VeiculoDto } from '@/lib/transportes'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

type FormConjunto = {
  motoristaId: string
  cavaloPlaca: string
  carreta1Placa: string
  dollyPlaca: string
  carreta2Placa: string
  cnhArquivo: string
  crlvCavalo: string
  crlvCarreta1: string
  crlvDolly: string
  crlvCarreta2: string
  vencimentoAetFed: string
  aetFederalArquivo: string
  aetsEstaduais: AetEstadualDto[]
  apoliceSeguro: string
  apoliceSeguroVencimento: string
  apoliceSeguroArquivo: string
  contratoServico: string
  contratoServicoArquivo: string
}

const formVazio = (): FormConjunto => ({
  motoristaId: '',
  cavaloPlaca: '',
  carreta1Placa: '',
  dollyPlaca: '',
  carreta2Placa: '',
  cnhArquivo: '',
  crlvCavalo: '',
  crlvCarreta1: '',
  crlvDolly: '',
  crlvCarreta2: '',
  vencimentoAetFed: '',
  aetFederalArquivo: '',
  aetsEstaduais: [{ id: `aet-PA-${Date.now()}`, uf: 'PA', vencimento: '', arquivo: '' }],
  apoliceSeguro: '',
  apoliceSeguroVencimento: '',
  apoliceSeguroArquivo: '',
  contratoServico: '',
  contratoServicoArquivo: '',
})

export default function TransportesDocumentosPage() {
  const [documentos, setDocumentos] = useState<DocumentoFrotaDto[]>([])
  const [veiculos, setVeiculos] = useState<VeiculoDto[]>([])
  const [motoristas, setMotoristas] = useState<MotoristaDto[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [editando, setEditando] = useState<DocumentoFrotaDto | null>(null)
  const [form, setForm] = useState<FormConjunto>(formVazio)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [resD, resV, resM] = await Promise.all([
        fetch('/api/transportes/documentos', { cache: 'no-store' }),
        fetch('/api/transportes/veiculos', { cache: 'no-store' }),
        fetch('/api/transportes/motoristas', { cache: 'no-store' }),
      ])
      if (!resD.ok) throw new Error(await mensagemErroResposta(resD, 'Não foi possível carregar documentos.'))
      const dado = (await resD.json()) as { documentos: DocumentoFrotaDto[] }
      setDocumentos(dado.documentos || [])
      if (resV.ok) {
        const v = (await resV.json()) as { veiculos: VeiculoDto[] }
        setVeiculos(v.veiculos || [])
      }
      if (resM.ok) {
        const m = (await resM.json()) as { motoristas: MotoristaDto[] }
        setMotoristas(m.motoristas || [])
      }
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao carregar.'))
    } finally {
      setCarregando(false)
    }
  }, [avisar])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function abrir(item?: DocumentoFrotaDto) {
    setEditando(item ?? null)
    if (item) {
      const aets =
        item.aetsEstaduais?.length > 0
          ? item.aetsEstaduais.map((a) => ({
              id: a.id,
              uf: a.uf,
              vencimento: paraInputDate(a.vencimento),
              arquivo: a.arquivo || '',
            }))
          : [
              {
                id: `aet-PA-${Date.now()}`,
                uf: 'PA',
                vencimento: paraInputDate(item.vencimentoAetEst),
                arquivo: '',
              },
            ]
      setForm({
        motoristaId:
          item.motoristaId || motoristas.find((m) => m.nome === item.motoristaNome)?.id || '',
        cavaloPlaca: item.cavaloPlaca,
        carreta1Placa: item.carreta1Placa || '',
        dollyPlaca: item.dollyPlaca || '',
        carreta2Placa: item.carreta2Placa || '',
        cnhArquivo: item.cnhArquivo || '',
        crlvCavalo: item.crlvCavalo || '',
        crlvCarreta1: item.crlvCarreta1 || '',
        crlvDolly: item.crlvDolly || '',
        crlvCarreta2: item.crlvCarreta2 || '',
        vencimentoAetFed: paraInputDate(item.vencimentoAetFed),
        aetFederalArquivo: item.aetFederalArquivo || '',
        aetsEstaduais: aets,
        apoliceSeguro: item.apoliceSeguro || '',
        apoliceSeguroVencimento: paraInputDate(item.apoliceSeguroVencimento),
        apoliceSeguroArquivo: item.apoliceSeguroArquivo || '',
        contratoServico: item.contratoServico || '',
        contratoServicoArquivo: item.contratoServicoArquivo || '',
      })
    } else {
      setForm({
        ...formVazio(),
        motoristaId: motoristas[0]?.id || '',
        cavaloPlaca: veiculos.find((v) => v.tipo === 'CAMINHAO')?.placa || veiculos[0]?.placa || '',
      })
    }
    setErros(false)
    setAberto(true)
  }

  async function salvar() {
    if (!form.motoristaId || !form.cavaloPlaca) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/transportes/documentos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editando?.id,
          motoristaId: form.motoristaId,
          motoristaNome: motoristas.find((m) => m.id === form.motoristaId)?.nome || '',
          cavaloPlaca: form.cavaloPlaca,
          carreta1Placa: form.carreta1Placa || null,
          dollyPlaca: form.dollyPlaca || null,
          carreta2Placa: form.carreta2Placa || null,
          cnhArquivo: form.cnhArquivo || null,
          crlvCavalo: form.crlvCavalo || null,
          crlvCarreta1: form.crlvCarreta1 || null,
          crlvDolly: form.crlvDolly || null,
          crlvCarreta2: form.crlvCarreta2 || null,
          vencimentoAetFed: form.vencimentoAetFed || null,
          aetFederalArquivo: form.aetFederalArquivo || null,
          aetsEstaduais: form.aetsEstaduais.map((a) => ({
            id: a.id,
            uf: a.uf,
            vencimento: a.vencimento || null,
            arquivo: a.arquivo || null,
          })),
          apoliceSeguro: form.apoliceSeguro || null,
          apoliceSeguroVencimento: form.apoliceSeguroVencimento || null,
          apoliceSeguroArquivo: form.apoliceSeguroArquivo || null,
          contratoServico: form.contratoServico || null,
          contratoServicoArquivo: form.contratoServicoArquivo || null,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Falha ao gravar.')))
      }
      setAberto(false)
      avisar(editando ? 'Conjunto atualizado.' : 'Conjunto cadastrado.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao gravar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluir(id: string) {
    if (!confirm('Excluir este conjunto rodoviário?')) return
    try {
      const res = await fetch(`/api/transportes/documentos?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      })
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

  function badgeAet(alerta?: string) {
    if (alerta === 'VENCIDO') return 'bg-red-100 text-red-800'
    if (alerta === 'PROXIMO') return 'bg-amber-100 text-amber-900'
    if (alerta === 'SEM_DATA') return 'bg-muted text-muted-foreground'
    return 'bg-emerald-100 text-emerald-800'
  }

  function rotuloAet(alerta?: string) {
    if (alerta === 'VENCIDO') return 'Vencida'
    if (alerta === 'PROXIMO') return 'Vence em breve'
    if (alerta === 'SEM_DATA') return 'Sem data'
    return 'Em dia'
  }

  const selectPlaca = (value: string, onChange: (v: string) => void) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm font-semibold"
    >
      <option value="">—</option>
      {veiculos.map((v) => (
        <option key={v.id} value={v.placa}>
          {v.placa} ({v.tipo})
        </option>
      ))}
    </select>
  )

  return (
    <PageShell>
      <PageTitle>Documentos da frota</PageTitle>
      <TransportesSubnav />

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Conjuntos rodoviários</h2>
            <p className="text-sm text-muted-foreground">
              Cavalo + carretas + dolly, CNH/CRLV, AET Federal/Estaduais e apólice — espelhados em
              Documentos → Veículos.
            </p>
          </div>
          <PrimaryButton onClick={() => abrir()}>
            <span className="inline-flex items-center gap-2">
              <Plus className="size-4" /> Novo conjunto
            </span>
          </PrimaryButton>
        </div>

        {carregando ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando…
          </div>
        ) : documentos.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Nenhum conjunto cadastrado.</p>
        ) : (
          <div className="grid gap-4">
            {documentos.map((item) => (
              <div key={item.id} className="min-w-0 overflow-hidden rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-bold">{item.cavaloPlaca}</p>
                    <p className="text-sm text-muted-foreground">{item.motoristaNome}</p>
                    <p className="mt-1 text-sm">
                      Carreta 1: {item.carreta1Placa || '—'} · Dolly: {item.dollyPlaca || '—'} ·
                      Carreta 2: {item.carreta2Placa || '—'}
                    </p>
                  </div>
                  <div className="flex max-w-full flex-wrap justify-end gap-2">
                    <span className={`rounded px-2 py-1 text-xs font-bold ${badgeAet(item.alertaAetFed)}`}>
                      AET Fed · {rotuloAet(item.alertaAetFed)}
                      {item.vencimentoAetFed ? ` (${formatDataBr(item.vencimentoAetFed)})` : ''}
                    </span>
                    {(item.aetsEstaduais?.length
                      ? item.aetsEstaduais
                      : [
                          {
                            id: 'legado',
                            uf: 'PA',
                            vencimento: item.vencimentoAetEst,
                            arquivo: null,
                            alerta: item.alertaAetEst || 'SEM_DATA',
                          },
                        ]
                    ).map((aet) => (
                      <span
                        key={aet.id}
                        className={`rounded px-2 py-1 text-xs font-bold ${badgeAet(aet.alerta)}`}
                      >
                        AET {aet.uf} · {rotuloAet(aet.alerta)}
                        {aet.vencimento ? ` (${formatDataBr(aet.vencimento)})` : ''}
                      </span>
                    ))}
                    {item.apoliceSeguroArquivo || item.apoliceSeguroVencimento ? (
                      <span
                        className={`rounded px-2 py-1 text-xs font-bold ${badgeAet(item.alertaApolice)}`}
                      >
                        Seguro · {rotuloAet(item.alertaApolice)}
                        {item.apoliceSeguroVencimento
                          ? ` (${formatDataBr(item.apoliceSeguroVencimento)})`
                          : ''}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="mt-3 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                  {[
                    ['CNH', item.cnhArquivo],
                    ['CRLV cavalo', item.crlvCavalo],
                    ['CRLV carreta 1', item.crlvCarreta1],
                    ['CRLV dolly', item.crlvDolly],
                    ['CRLV carreta 2', item.crlvCarreta2],
                    ['AET Federal', item.aetFederalArquivo],
                    ['Apólice', item.apoliceSeguroArquivo || item.apoliceSeguro],
                    ['Contrato', item.contratoServicoArquivo || item.contratoServico],
                  ].map(([label, val]) => (
                    <p key={String(label)} className="min-w-0 truncate" title={String(val || '')}>
                      {label}:{' '}
                      <span className="break-all">{nomeArquivoCurto(String(val || '')) || '—'}</span>
                    </p>
                  ))}
                </div>
                <div className="mt-3">
                  <button
                    type="button"
                    className="mr-3 text-sm font-semibold text-primary hover:underline"
                    onClick={() => abrir(item)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="text-sm font-semibold text-destructive hover:underline"
                    onClick={() => void excluir(item.id)}
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {aberto ? (
        <Modal
          title={editando ? 'Editar conjunto' : 'Novo conjunto'}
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
          <div className="grid max-h-[70vh] gap-4 overflow-y-auto pr-1 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm font-semibold">
                Motorista <span className="text-destructive">*</span>
              </span>
              <select
                value={form.motoristaId}
                onChange={(e) => setForm((f) => ({ ...f, motoristaId: e.target.value }))}
                className={`mt-1.5 h-11 w-full rounded-lg border bg-card px-3 text-sm font-semibold ${
                  erros && !form.motoristaId ? 'border-destructive' : 'border-input'
                }`}
              >
                <option value="">Selecione</option>
                {motoristas.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-semibold">
                Cavalo (placa) <span className="text-destructive">*</span>
              </span>
              {selectPlaca(form.cavaloPlaca, (cavaloPlaca) => setForm((f) => ({ ...f, cavaloPlaca })))}
            </label>
            <label className="block">
              <span className="text-sm font-semibold">1ª carreta</span>
              {selectPlaca(form.carreta1Placa, (carreta1Placa) =>
                setForm((f) => ({ ...f, carreta1Placa })),
              )}
            </label>
            <label className="block">
              <span className="text-sm font-semibold">Dolly</span>
              {selectPlaca(form.dollyPlaca, (dollyPlaca) => setForm((f) => ({ ...f, dollyPlaca })))}
            </label>
            <label className="block sm:col-span-2">
              <span className="text-sm font-semibold">2ª carreta</span>
              {selectPlaca(form.carreta2Placa, (carreta2Placa) =>
                setForm((f) => ({ ...f, carreta2Placa })),
              )}
            </label>

            <ArquivoLocalField
              label="CNH (arquivo)"
              pasta="cnh"
              value={form.cnhArquivo}
              onChange={(cnhArquivo) => setForm((f) => ({ ...f, cnhArquivo }))}
            />
            <ArquivoLocalField
              label="CRLV cavalo"
              pasta="crlv"
              value={form.crlvCavalo}
              onChange={(crlvCavalo) => setForm((f) => ({ ...f, crlvCavalo }))}
            />
            <ArquivoLocalField
              label="CRLV carreta 1"
              pasta="crlv"
              value={form.crlvCarreta1}
              onChange={(crlvCarreta1) => setForm((f) => ({ ...f, crlvCarreta1 }))}
            />
            <ArquivoLocalField
              label="CRLV dolly"
              pasta="crlv"
              value={form.crlvDolly}
              onChange={(crlvDolly) => setForm((f) => ({ ...f, crlvDolly }))}
            />
            <ArquivoLocalField
              label="CRLV carreta 2"
              pasta="crlv"
              value={form.crlvCarreta2}
              onChange={(crlvCarreta2) => setForm((f) => ({ ...f, crlvCarreta2 }))}
            />

            <div className="sm:col-span-2 rounded-lg border border-border p-3">
              <p className="mb-2 text-sm font-bold">AET Federal</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-semibold">Vencimento (dd/mm/aaaa)</span>
                  <InputDataBR
                    value={form.vencimentoAetFed}
                    onChange={(vencimentoAetFed) => setForm((f) => ({ ...f, vencimentoAetFed }))}
                    className="mt-1.5"
                  />
                </label>
                <ArquivoLocalField
                  label="Arquivo AET Federal"
                  pasta="outros"
                  value={form.aetFederalArquivo}
                  onChange={(aetFederalArquivo) => setForm((f) => ({ ...f, aetFederalArquivo }))}
                />
              </div>
            </div>

            <div className="sm:col-span-2 rounded-lg border border-border p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold">AETs Estaduais</p>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-lg border border-primary px-2 py-1 text-xs font-bold text-primary"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      aetsEstaduais: [
                        ...f.aetsEstaduais,
                        {
                          id: `aet-${Date.now()}`,
                          uf: 'PA',
                          vencimento: '',
                          arquivo: '',
                        },
                      ],
                    }))
                  }
                >
                  <Plus className="size-3.5" /> Adicionar UF
                </button>
              </div>
              <div className="space-y-3">
                {form.aetsEstaduais.map((aet, idx) => (
                  <div
                    key={aet.id}
                    className="grid gap-2 rounded-md border border-border/70 p-2 sm:grid-cols-[90px_1fr_1fr_auto]"
                  >
                    <label className="block">
                      <span className="text-xs font-semibold">UF</span>
                      <select
                        value={aet.uf}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            aetsEstaduais: f.aetsEstaduais.map((x, i) =>
                              i === idx ? { ...x, uf: e.target.value } : x,
                            ),
                          }))
                        }
                        className="mt-1 h-10 w-full rounded-lg border border-input bg-card px-2 text-sm"
                      >
                        {UFS_BRASIL.map((uf) => (
                          <option key={uf} value={uf}>
                            {uf}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold">Vencimento</span>
                      <InputDataBR
                        value={aet.vencimento || ''}
                        onChange={(vencimento) =>
                          setForm((f) => ({
                            ...f,
                            aetsEstaduais: f.aetsEstaduais.map((x, i) =>
                              i === idx ? { ...x, vencimento } : x,
                            ),
                          }))
                        }
                        className="mt-1 h-10"
                      />
                    </label>
                    <ArquivoLocalField
                      label={`Arquivo AET ${aet.uf}`}
                      pasta="outros"
                      value={aet.arquivo || ''}
                      onChange={(arquivo) =>
                        setForm((f) => ({
                          ...f,
                          aetsEstaduais: f.aetsEstaduais.map((x, i) =>
                            i === idx ? { ...x, arquivo } : x,
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="mt-6 inline-flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-destructive"
                      title="Remover UF"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          aetsEstaduais:
                            f.aetsEstaduais.length <= 1
                              ? f.aetsEstaduais
                              : f.aetsEstaduais.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2 rounded-lg border border-border p-3">
              <p className="mb-2 text-sm font-bold">Apólice de seguro</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Número / Seguradora"
                  value={form.apoliceSeguro}
                  onChange={(apoliceSeguro) => setForm((f) => ({ ...f, apoliceSeguro }))}
                />
                <label className="block">
                  <span className="text-sm font-semibold">Vencimento</span>
                  <InputDataBR
                    value={form.apoliceSeguroVencimento}
                    onChange={(apoliceSeguroVencimento) =>
                      setForm((f) => ({ ...f, apoliceSeguroVencimento }))
                    }
                    className="mt-1.5"
                  />
                </label>
                <ArquivoLocalField
                  label="Arquivo da apólice"
                  pasta="outros"
                  value={form.apoliceSeguroArquivo}
                  onChange={(apoliceSeguroArquivo) =>
                    setForm((f) => ({ ...f, apoliceSeguroArquivo }))
                  }
                />
              </div>
            </div>

            <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2">
              <Field
                label="Contrato de serviço (referência)"
                value={form.contratoServico}
                onChange={(contratoServico) => setForm((f) => ({ ...f, contratoServico }))}
              />
              <ArquivoLocalField
                label="Arquivo do contrato"
                pasta="outros"
                value={form.contratoServicoArquivo}
                onChange={(contratoServicoArquivo) =>
                  setForm((f) => ({ ...f, contratoServicoArquivo }))
                }
              />
            </div>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
