'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { FileText, Loader2, Plus } from 'lucide-react'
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

import { InputDataBR } from '@/components/padrao'
import { TransportesSubnav } from '@/components/transportes/transportes-subnav'
import { mensagemDePayload, mensagemErroResposta } from '@/lib/api-cliente'
import { formatDataBr, formatNumeroBr, numeroBr, paraInputDate } from '@/lib/plantio'
import { lerMdfeExtras, patchMdfeJson } from '@/lib/mdfe-frota'
import {
  TIPOS_VEICULO,
  formatCpf,
  formatPlaca,
  rotuloTipoVeiculo,
  type DocumentoFrotaDto,
  type MotoristaDto,
  type VeiculoDto,
} from '@/lib/transportes'
import { BASES_COMISSAO, TIPOS_REMUNERACAO } from '@/lib/rh'

const veiculoVazio = {
  placa: '',
  modelo: '',
  marca: '',
  ano: '',
  tipo: 'CAMINHAO',
  renavam: '',
  antt: '',
  hodometroAtual: '',
  capacidadeCarga: '',
  taraKg: '',
}

const motoristaVazio = {
  nome: '',
  cpf: '',
  cnh: '',
  categoriaCnh: 'E',
  vencimentoCnh: '',
  telefone: '',
  tipoRemuneracao: 'COMISSAO_FRETE',
  salarioBase: '',
  percentualComissao: '',
  baseComissao: 'FRETE_BRUTO',
}

export default function TransportesVeiculosPage() {
  const [veiculos, setVeiculos] = useState<VeiculoDto[]>([])
  const [motoristas, setMotoristas] = useState<MotoristaDto[]>([])
  const [conjuntos, setConjuntos] = useState<DocumentoFrotaDto[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [modalVeiculo, setModalVeiculo] = useState(false)
  const [modalMotorista, setModalMotorista] = useState(false)
  const [editandoVeiculo, setEditandoVeiculo] = useState<VeiculoDto | null>(null)
  const [editandoMotorista, setEditandoMotorista] = useState<MotoristaDto | null>(null)
  const [formVeiculo, setFormVeiculo] = useState(veiculoVazio)
  const [formMotorista, setFormMotorista] = useState(motoristaVazio)
  const [erros, setErros] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const [resV, resM, resD] = await Promise.all([
        fetch('/api/transportes/veiculos', { cache: 'no-store' }),
        fetch('/api/transportes/motoristas', { cache: 'no-store' }),
        fetch('/api/transportes/documentos', { cache: 'no-store' }),
      ])
      if (!resV.ok) throw new Error(await mensagemErroResposta(resV, 'Não foi possível carregar a frota.'))
      if (!resM.ok) throw new Error(await mensagemErroResposta(resM, 'Não foi possível carregar a frota.'))
      const dadoV = (await resV.json()) as { veiculos: VeiculoDto[] }
      const dadoM = (await resM.json()) as { motoristas: MotoristaDto[] }
      setVeiculos(dadoV.veiculos || [])
      setMotoristas(dadoM.motoristas || [])
      if (resD.ok) {
        const d = (await resD.json()) as { documentos?: DocumentoFrotaDto[] }
        setConjuntos(d.documentos || [])
      }
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao carregar.')
    } finally {
      setCarregando(false)
    }
  }, [avisar])

  const docsPorPlaca = useMemo(() => {
    const map = new Map<
      string,
      { qtd: number; alertas: string[]; href: string }
    >()
    for (const c of conjuntos) {
      const placas = [c.cavaloPlaca, c.carreta1Placa, c.dollyPlaca, c.carreta2Placa].filter(
        Boolean,
      ) as string[]
      const arquivos = [
        c.crlvCavalo,
        c.crlvCarreta1,
        c.crlvDolly,
        c.crlvCarreta2,
        c.aetFederalArquivo,
        c.apoliceSeguroArquivo,
        ...(c.aetsEstaduais || []).map((a) => a.arquivo),
      ].filter(Boolean)
      const alertas: string[] = []
      if (c.alertaAetFed === 'VENCIDO' || c.alertaAetFed === 'PROXIMO') alertas.push('AET Fed')
      for (const a of c.aetsEstaduais || []) {
        if (a.alerta === 'VENCIDO' || a.alerta === 'PROXIMO') alertas.push(`AET ${a.uf}`)
      }
      if (c.alertaApolice === 'VENCIDO' || c.alertaApolice === 'PROXIMO') alertas.push('Seguro')
      for (const placa of placas) {
        const atual = map.get(placa) || {
          qtd: 0,
          alertas: [],
          href: `/documentos?categoria=VEICULOS&busca=${encodeURIComponent(placa)}`,
        }
        atual.qtd += arquivos.length
        for (const a of alertas) {
          if (!atual.alertas.includes(a)) atual.alertas.push(a)
        }
        map.set(placa, atual)
      }
    }
    return map
  }, [conjuntos])

  useEffect(() => {
    void carregar()
  }, [carregar])

  function abrirVeiculo(item?: VeiculoDto) {
    setEditandoVeiculo(item ?? null)
    setFormVeiculo(
      item
        ? {
            placa: item.placa,
            modelo: item.modelo,
            marca: item.marca,
            ano: item.ano != null ? String(item.ano) : '',
            tipo: item.tipo,
            renavam: item.renavam || '',
            antt: item.antt || '',
            hodometroAtual: String(item.hodometroAtual || ''),
            capacidadeCarga: String(item.capacidadeCarga || ''),
            taraKg: String(lerMdfeExtras(item.mdfeJson).taraKg || ''),
          }
        : veiculoVazio,
    )
    setErros(false)
    setModalVeiculo(true)
  }

  function abrirMotorista(item?: MotoristaDto) {
    setEditandoMotorista(item ?? null)
    setFormMotorista(
      item
        ? {
            nome: item.nome,
            cpf: item.cpf,
            cnh: item.cnh,
            categoriaCnh: item.categoriaCnh || 'E',
            vencimentoCnh: paraInputDate(item.vencimentoCnh),
            telefone: item.telefone || '',
            tipoRemuneracao: item.tipoRemuneracao || 'COMISSAO_FRETE',
            salarioBase: item.salarioBase != null ? formatNumeroBr(item.salarioBase) : '',
            percentualComissao:
              item.percentualComissao != null ? formatNumeroBr(item.percentualComissao) : '',
            baseComissao: item.baseComissao || 'FRETE_BRUTO',
          }
        : motoristaVazio,
    )
    setErros(false)
    setModalMotorista(true)
  }

  async function salvarVeiculo() {
    if (!formVeiculo.placa.trim() || !formVeiculo.modelo.trim() || !formVeiculo.marca.trim()) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/transportes/veiculos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editandoVeiculo?.id,
          placa: formatPlaca(formVeiculo.placa),
          modelo: formVeiculo.modelo.trim(),
          marca: formVeiculo.marca.trim(),
          ano: formVeiculo.ano ? Number(formVeiculo.ano) : null,
          tipo: formVeiculo.tipo,
          renavam: formVeiculo.renavam,
          antt: formVeiculo.antt,
          hodometroAtual: Number(String(formVeiculo.hodometroAtual).replace(',', '.')) || 0,
          capacidadeCarga: Number(String(formVeiculo.capacidadeCarga).replace(',', '.')) || 0,
          mdfeJson: patchMdfeJson(editandoVeiculo?.mdfeJson, {
            taraKg: Number(String(formVeiculo.taraKg).replace(',', '.')) || 0,
          }),
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível salvar o veículo.')),
        )
      }
      setModalVeiculo(false)
      avisar(editandoVeiculo ? 'Veículo atualizado.' : 'Veículo cadastrado.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function salvarMotorista() {
    if (!formMotorista.nome.trim() || formMotorista.cpf.replace(/\D/g, '').length !== 11) {
      setErros(true)
      return
    }
    setSalvando(true)
    try {
      const res = await fetch('/api/transportes/motoristas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editandoMotorista?.id,
          nome: formMotorista.nome.trim(),
          cpf: formMotorista.cpf,
          cnh: formMotorista.cnh,
          categoriaCnh: formMotorista.categoriaCnh,
          vencimentoCnh: formMotorista.vencimentoCnh || null,
          telefone: formMotorista.telefone,
          tipoRemuneracao: formMotorista.tipoRemuneracao,
          salarioBase: formMotorista.salarioBase === '' ? 0 : numeroBr(formMotorista.salarioBase),
          percentualComissao:
            formMotorista.percentualComissao === '' ? 0 : numeroBr(formMotorista.percentualComissao),
          baseComissao: formMotorista.baseComissao,
        }),
      })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(
          mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível salvar o motorista.')),
        )
      }
      setModalMotorista(false)
      avisar(editandoMotorista ? 'Motorista atualizado.' : 'Motorista cadastrado.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao salvar.')
    } finally {
      setSalvando(false)
    }
  }

  async function excluirVeiculo(id: string, placa: string) {
    if (!window.confirm(`Excluir o veículo ${placa}?`)) return
    try {
      const res = await fetch(`/api/transportes/veiculos?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível excluir.')))
      }
      avisar('Veículo excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  async function excluirMotorista(id: string, nome: string) {
    if (!window.confirm(`Excluir o motorista ${nome}?`)) return
    try {
      const res = await fetch(`/api/transportes/motoristas?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      const dado = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok || dado.ok === false) {
        throw new Error(mensagemDePayload(dado) || (await mensagemErroResposta(res, 'Não foi possível excluir.')))
      }
      avisar('Motorista excluído.')
      await carregar()
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'Falha ao excluir.')
    }
  }

  return (
    <PageShell>
      <PageTitle>Veículos e máquinas</PageTitle>
      <TransportesSubnav />

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Frota</h2>
            <p className="text-sm text-muted-foreground">Frota rodoviária (caminhões e carretas com placa e KM). Máquinas agrícolas ficam em Plantio → Maquinário.</p>
          </div>
          <PrimaryButton onClick={() => abrirVeiculo()}>
            <span className="inline-flex items-center gap-2">
              <Plus className="size-4" /> Novo veículo
            </span>
          </PrimaryButton>
        </div>
        {carregando ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando…
          </div>
        ) : veiculos.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Nenhum veículo cadastrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="px-2 py-2 font-semibold">Placa</th>
                  <th className="px-2 py-2 font-semibold">Veículo</th>
                  <th className="px-2 py-2 font-semibold">Tipo</th>
                  <th className="px-2 py-2 font-semibold">Hodômetro</th>
                  <th className="px-2 py-2 font-semibold">Capacidade</th>
                  <th className="px-2 py-2 font-semibold">Docs / Licenças</th>
                  <th className="px-2 py-2 font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {veiculos.map((item) => {
                  const docs = docsPorPlaca.get(item.placa)
                  return (
                  <tr key={item.id} className="border-b border-border/70">
                    <td className="px-2 py-3 font-bold">{item.placa}</td>
                    <td className="px-2 py-3">
                      {item.marca} {item.modelo}
                      {item.ano ? ` (${item.ano})` : ''}
                    </td>
                    <td className="px-2 py-3">{rotuloTipoVeiculo(item.tipo)}</td>
                    <td className="px-2 py-3">{item.hodometroAtual.toLocaleString('pt-BR')} km</td>
                    <td className="px-2 py-3">{(item.capacidadeCarga || 0).toLocaleString('pt-BR')} kg</td>
                    <td className="px-2 py-3">
                      {docs && docs.qtd > 0 ? (
                        <Link
                          href={docs.href}
                          className="inline-flex max-w-[12rem] flex-col gap-0.5 rounded-md border border-border px-2 py-1 text-xs font-semibold hover:border-primary hover:text-primary"
                          title={docs.alertas.length ? `Atenção: ${docs.alertas.join(', ')}` : 'Ver em Documentos'}
                        >
                          <span className="inline-flex items-center gap-1">
                            <FileText className="size-3.5" />
                            {docs.qtd} doc(s)
                          </span>
                          {docs.alertas.length ? (
                            <span className="truncate text-[10px] font-bold text-amber-700">
                              {docs.alertas.join(' · ')}
                            </span>
                          ) : (
                            <span className="text-[10px] text-emerald-700">Licenças ok</span>
                          )}
                        </Link>
                      ) : (
                        <Link
                          href="/transportes/documentos"
                          className="text-xs text-muted-foreground underline"
                        >
                          Sem conjunto
                        </Link>
                      )}
                    </td>
                    <td className="px-2 py-3">
                      <RowIconActions
                        onEdit={() => abrirVeiculo(item)}
                        onDelete={() => void excluirVeiculo(item.id, item.placa)}
                      />
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Motoristas</h2>
            <p className="text-sm text-muted-foreground">CNH e dados para viagens e MDF-e.</p>
          </div>
          <PrimaryButton onClick={() => abrirMotorista()}>
            <span className="inline-flex items-center gap-2">
              <Plus className="size-4" /> Novo motorista
            </span>
          </PrimaryButton>
        </div>
        {carregando ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando…
          </div>
        ) : motoristas.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">Nenhum motorista cadastrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="px-2 py-2 font-semibold">Nome</th>
                  <th className="px-2 py-2 font-semibold">CPF</th>
                  <th className="px-2 py-2 font-semibold">CNH</th>
                  <th className="px-2 py-2 font-semibold">Vencimento</th>
                  <th className="px-2 py-2 font-semibold">Ações</th>
                </tr>
              </thead>
              <tbody>
                {motoristas.map((item) => (
                  <tr key={item.id} className="border-b border-border/70">
                    <td className="px-2 py-3 font-semibold">{item.nome}</td>
                    <td className="px-2 py-3">{formatCpf(item.cpf)}</td>
                    <td className="px-2 py-3">
                      {item.cnh || '—'} ({item.categoriaCnh})
                    </td>
                    <td className="px-2 py-3">{formatDataBr(item.vencimentoCnh)}</td>
                    <td className="px-2 py-3">
                      <RowIconActions
                        onEdit={() => abrirMotorista(item)}
                        onDelete={() => void excluirMotorista(item.id, item.nome)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {modalVeiculo ? (
        <Modal
          title={editandoVeiculo ? 'Editar veículo' : 'Novo veículo'}
          onClose={() => !salvando && setModalVeiculo(false)}
          footer={
            <>
              <GhostButton onClick={() => setModalVeiculo(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvarVeiculo()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <Field label="Placa" value={formVeiculo.placa} onChange={(placa) => setFormVeiculo((a) => ({ ...a, placa }))} required error={erros && !formVeiculo.placa.trim()} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Marca" value={formVeiculo.marca} onChange={(marca) => setFormVeiculo((a) => ({ ...a, marca }))} required error={erros && !formVeiculo.marca.trim()} />
              <Field label="Modelo" value={formVeiculo.modelo} onChange={(modelo) => setFormVeiculo((a) => ({ ...a, modelo }))} required error={erros && !formVeiculo.modelo.trim()} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-sm font-semibold">Tipo</span>
                <select
                  value={formVeiculo.tipo}
                  onChange={(event) => setFormVeiculo((a) => ({ ...a, tipo: event.target.value }))}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
                >
                  {TIPOS_VEICULO.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <Field label="Ano" value={formVeiculo.ano} onChange={(ano) => setFormVeiculo((a) => ({ ...a, ano }))} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Hodômetro (km)" value={formVeiculo.hodometroAtual} onChange={(hodometroAtual) => setFormVeiculo((a) => ({ ...a, hodometroAtual }))} />
              <Field label="Capacidade (kg)" value={formVeiculo.capacidadeCarga} onChange={(capacidadeCarga) => setFormVeiculo((a) => ({ ...a, capacidadeCarga }))} />
              <Field label="Tara (kg)" value={formVeiculo.taraKg} onChange={(taraKg) => setFormVeiculo((a) => ({ ...a, taraKg }))} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="RENAVAM" value={formVeiculo.renavam} onChange={(renavam) => setFormVeiculo((a) => ({ ...a, renavam }))} />
              <Field label="ANTT / RNTRC" value={formVeiculo.antt} onChange={(antt) => setFormVeiculo((a) => ({ ...a, antt }))} />
            </div>
          </div>
        </Modal>
      ) : null}

      {modalMotorista ? (
        <Modal
          title={editandoMotorista ? 'Editar motorista' : 'Novo motorista'}
          onClose={() => !salvando && setModalMotorista(false)}
          footer={
            <>
              <GhostButton onClick={() => setModalMotorista(false)}>Cancelar</GhostButton>
              <NextButton onClick={() => void salvarMotorista()} disabled={salvando}>
                {salvando ? 'Salvando…' : 'Salvar'}
              </NextButton>
            </>
          }
        >
          <div className="grid gap-4">
            <Field label="Nome" value={formMotorista.nome} onChange={(nome) => setFormMotorista((a) => ({ ...a, nome }))} required error={erros && !formMotorista.nome.trim()} />
            <Field
              label="CPF"
              value={formMotorista.cpf}
              onChange={(cpf) => setFormMotorista((a) => ({ ...a, cpf }))}
              required
              error={erros && formMotorista.cpf.replace(/\D/g, '').length !== 11}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="CNH" value={formMotorista.cnh} onChange={(cnh) => setFormMotorista((a) => ({ ...a, cnh }))} />
              <Field label="Categoria" value={formMotorista.categoriaCnh} onChange={(categoriaCnh) => setFormMotorista((a) => ({ ...a, categoriaCnh }))} />
            </div>
            <label className="block">
              <span className="text-sm font-semibold">Vencimento CNH</span>
              <InputDataBR
                value={formMotorista.vencimentoCnh}
                onChange={(vencimentoCnh) => setFormMotorista((a) => ({ ...a, vencimentoCnh }))}
                className="mt-1.5"
              />
            </label>
            <Field label="Telefone" value={formMotorista.telefone} onChange={(telefone) => setFormMotorista((a) => ({ ...a, telefone }))} />
            <label className="block">
              <span className="text-sm font-semibold">Tipo de remuneração</span>
              <select
                value={formMotorista.tipoRemuneracao}
                onChange={(event) =>
                  setFormMotorista((a) => ({ ...a, tipoRemuneracao: event.target.value }))
                }
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                {TIPOS_REMUNERACAO.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Salário base (R$)"
                value={formMotorista.salarioBase}
                onChange={(salarioBase) => setFormMotorista((a) => ({ ...a, salarioBase }))}
              />
              <Field
                label="% Comissão frete"
                value={formMotorista.percentualComissao}
                onChange={(percentualComissao) =>
                  setFormMotorista((a) => ({ ...a, percentualComissao }))
                }
              />
            </div>
            <label className="block">
              <span className="text-sm font-semibold">Base da comissão</span>
              <select
                value={formMotorista.baseComissao}
                onChange={(event) =>
                  setFormMotorista((a) => ({ ...a, baseComissao: event.target.value }))
                }
                className="mt-1.5 h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-primary"
              >
                {BASES_COMISSAO.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-muted-foreground">
              Ao salvar, o motorista é vinculado automaticamente ao RH (cargo Motorista, centro Frota).
            </p>
          </div>
        </Modal>
      ) : null}

      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
