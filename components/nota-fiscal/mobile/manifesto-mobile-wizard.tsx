'use client'

import { useMemo, useState } from 'react'
import { ArrowLeft, ChevronDown, Loader2, Plus, Search, X } from 'lucide-react'
import { formatCurrency, type ClienteCadastro, type NotaFiscalEmitida, type ProdutorCadastro, type PropriedadeCadastro } from '../types'
import type { VeiculoCadastro } from '../veiculo-dialog'
import { BuscaMunicipio } from '../busca-municipio'

type MotoristaCadastro = { id: string; nome: string; cpf: string }
type Passo =
  | 'notas'
  | 'carga'
  | 'viagem'
  | 'percurso'
  | 'veiculo'
  | 'reboque'
  | 'motorista'
  | 'resumo'

const UFS_BRASIL = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

export type ManifestoMobileWizardProps = {
  notas: NotaFiscalEmitida[]
  disponiveis: NotaFiscalEmitida[]
  produtores: ProdutorCadastro[]
  propriedades: PropriedadeCadastro[]
  clientes: ClienteCadastro[]
  peso: string
  onPeso: (v: string) => void
  valorCarga: number
  cidadeOrigem: string
  cidadeDestino: string
  onOrigem: (v: string) => void
  onDestino: (v: string) => void
  ufsPercurso: string[]
  onPercurso: (ufs: string[]) => void
  tracao: VeiculoCadastro[]
  reboques: VeiculoCadastro[]
  motoristas: MotoristaCadastro[]
  veiculoId: string
  reboqueIds: string[]
  capsReboque: Record<string, string>
  taraTracao: string
  tarasReboque: Record<string, string>
  motoristaId: string
  onVeiculo: (id: string) => void
  onReboques: (ids: string[]) => void
  onCapReboque: (id: string, valor: string) => void
  onTaraTracao: (valor: string) => void
  onTaraReboque: (id: string, valor: string) => void
  onLimiteReboque: () => void
  onMotorista: (id: string) => void
  onIncluirNota: (nota: NotaFiscalEmitida) => void
  onRemoverNota: (id: string) => void
  onCadastrar: (tipo: 'tracao' | 'reboque' | 'motorista') => void
  onTransmitir: () => void
  onSalvarRascunho: () => void
  onCancel: () => void
  enviando: boolean
  erro: string
  onErro: (texto: string) => void
}

export function ManifestoMobileWizard(props: ManifestoMobileWizardProps) {
  const [passo, setPasso] = useState<Passo>('notas')
  const [incluirAberto, setIncluirAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const [accordion, setAccordion] = useState<Record<string, boolean>>({
    notas: true,
    carga: true,
    viagem: true,
    frota: true,
  })

  const ufOrigem = partirCidade(props.cidadeOrigem).uf
  const ufDestino = partirCidade(props.cidadeDestino).uf
  const precisaPercurso = Boolean(ufOrigem && ufDestino && ufOrigem !== ufDestino)
  const percursoSugerido = useMemo(() => {
    if (!precisaPercurso) return [] as string[]
    if (props.ufsPercurso.length) return props.ufsPercurso
    return [ufOrigem, ufDestino]
  }, [precisaPercurso, props.ufsPercurso, ufOrigem, ufDestino])

  const veiculo = props.tracao.find((v) => v.id === props.veiculoId)
  const motorista = props.motoristas.find((m) => m.id === props.motoristaId)
  const reboquesSel = props.reboqueIds
    .map((id) => props.reboques.find((r) => r.id === id))
    .filter((r): r is VeiculoCadastro => Boolean(r))

  function titulo() {
    switch (passo) {
      case 'notas':
        return 'Notas que serão transportadas'
      case 'carga':
        return 'Informações da Carga'
      case 'viagem':
        return 'Dados da viagem'
      case 'percurso':
        return 'Percurso da Viagem'
      case 'veiculo':
        return 'Selecione o Veículo'
      case 'reboque':
        return 'Selecione o Reboque'
      case 'motorista':
        return 'Selecione o Motorista'
      case 'resumo':
        return 'Resumo do MDFe'
    }
  }

  function voltar() {
    props.onErro('')
    if (passo === 'carga') return setPasso('notas')
    if (passo === 'viagem') return setPasso('carga')
    if (passo === 'percurso') return setPasso('viagem')
    if (passo === 'veiculo') return setPasso(precisaPercurso ? 'percurso' : 'viagem')
    if (passo === 'reboque') return setPasso('veiculo')
    if (passo === 'motorista') return setPasso('reboque')
    if (passo === 'resumo') return setPasso('motorista')
    props.onCancel()
  }

  function confirmarNotas() {
    if (props.notas.length === 0) {
      props.onErro('Inclua ao menos uma nota para transportar.')
      return
    }
    props.onErro('')
    setPasso('carga')
  }

  function confirmarCarga() {
    if (!(lerNumero(props.peso) > 0)) {
      props.onErro('Informe o peso bruto total.')
      return
    }
    props.onErro('')
    setPasso('viagem')
  }

  function confirmarViagem() {
    const origem = partirCidade(props.cidadeOrigem)
    const destino = partirCidade(props.cidadeDestino)
    if (!origem.municipio || !origem.uf || !destino.municipio || !destino.uf) {
      props.onErro('Informe a cidade de origem e a cidade de destino.')
      return
    }
    props.onErro('')
    setPasso(origem.uf !== destino.uf ? 'percurso' : 'veiculo')
  }

  function confirmarPercurso() {
    props.onErro('')
    setPasso('veiculo')
  }

  function confirmarVeiculo() {
    if (!props.veiculoId) {
      props.onErro('Selecione o veículo de tração.')
      return
    }
    const tara = lerNumero(props.taraTracao || (veiculo?.taraKg ? String(veiculo.taraKg) : ''))
    if (!(tara > 0)) {
      props.onErro('Informe a tara do veículo de tração em quilos.')
      return
    }
    props.onErro('')
    setBusca('')
    setPasso('reboque')
  }

  function confirmarReboque() {
    if (props.reboqueIds.length === 0) {
      props.onErro('Selecione ao menos um reboque.')
      return
    }
    const semCap = reboquesSel.find((item) => {
      const cap = lerNumero(props.capsReboque[item.id] || (item.capKg ? String(item.capKg) : ''))
      return !(cap > 0) || cap > 999_999
    })
    const semTara = reboquesSel.find((item) => {
      const tara = lerNumero(props.tarasReboque[item.id] || (item.taraKg ? String(item.taraKg) : ''))
      return !(tara > 0)
    })
    if (semTara) {
      props.onErro(`Informe a tara do reboque ${semTara.placa} em quilos.`)
      return
    }
    if (semCap) {
      props.onErro(`Informe a capacidade do reboque ${semCap.placa} em quilos, até 999.999.`)
      return
    }
    props.onErro('')
    setBusca('')
    setPasso('motorista')
  }

  function confirmarMotorista() {
    if (!props.motoristaId) {
      props.onErro('Selecione o motorista.')
      return
    }
    props.onErro('')
    setPasso('resumo')
  }

  function filtrar<T extends { placa?: string; nome?: string; uf?: string }>(lista: T[], texto: string) {
    const q = texto.trim().toLowerCase()
    if (!q) return lista
    return lista.filter((item) =>
      [item.placa, item.nome, item.uf].filter(Boolean).join(' ').toLowerCase().includes(q),
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f4f6f5] sm:hidden">
      <header
        className="flex shrink-0 items-center gap-2 bg-primary px-3 text-white"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))', paddingBottom: '0.75rem' }}
      >
        <button type="button" aria-label="Voltar" onClick={voltar} className="rounded-md p-2 hover:bg-white/10">
          <ArrowLeft className="size-5" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-center text-sm font-bold">{titulo()}</h1>
        <button type="button" aria-label="Fechar" onClick={props.onCancel} className="rounded-md p-2 hover:bg-white/10">
          <X className="size-5" />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        {passo === 'notas' ? (
          <div className="space-y-3 p-4 pb-4">
            {props.notas.map((nota) => {
              const locais = locaisDaNota(nota, props.produtores, props.propriedades, props.clientes)
              return (
                <article key={nota.id} className="rounded-2xl border border-[#e3e6e4] bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-[#5b625f]">Nº {nota.numeroNota}</p>
                      <p className="mt-0.5 text-sm font-bold uppercase text-[#1d201f]">{locais.emitente}</p>
                      <p className="mt-1 text-xs text-[#5b625f]">
                        {locais.cidadeInicial} - {locais.cidadeFinal}
                      </p>
                      <p className="mt-2 text-sm font-bold text-[#1d201f]">{formatCurrency(nota.total)}</p>
                    </div>
                    {props.notas.length > 1 ? (
                      <button
                        type="button"
                        aria-label={`Remover nota ${nota.numeroNota}`}
                        onClick={() => props.onRemoverNota(nota.id)}
                        className="rounded-md p-1.5 text-[#5b625f] hover:bg-[#f4f5f4]"
                      >
                        <X className="size-4" />
                      </button>
                    ) : null}
                  </div>
                </article>
              )
            })}
            {incluirAberto ? (
              <div className="rounded-2xl border border-[#e3e6e4] bg-white p-2 shadow-sm">
                {props.disponiveis.length === 0 ? (
                  <p className="px-2 py-3 text-sm text-[#5b625f]">Não há outra nota autorizada deste produtor.</p>
                ) : (
                  props.disponiveis.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        props.onIncluirNota(item)
                        setIncluirAberto(false)
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm hover:bg-[#f4f5f4]"
                    >
                      <span>Nota {item.numeroNota}</span>
                      <span>{formatCurrency(item.total)}</span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>
        ) : null}

        {passo === 'carga' ? (
          <div className="p-4">
            <div className="rounded-2xl border border-[#e3e6e4] bg-white p-4 shadow-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3">
                <OutlinedInput label="Peso bruto total" value={props.peso} onChange={props.onPeso} inputMode="decimal" />
                <OutlinedInput label="Unidade" value="Kg" readOnly />
              </div>
              <div className="mt-4">
                <OutlinedInput label="Valor total da carga" value={formatCurrency(props.valorCarga)} readOnly />
              </div>
            </div>
          </div>
        ) : null}

        {passo === 'viagem' ? (
          <div className="space-y-3 p-4">
            <div className="rounded-2xl border border-[#e3e6e4] bg-white p-4 shadow-sm">
              <BuscaMunicipio label="Cidade de origem" value={props.cidadeOrigem} onChange={props.onOrigem} />
              <div className="mt-4">
                <BuscaMunicipio label="Cidade de destino" value={props.cidadeDestino} onChange={props.onDestino} />
              </div>
            </div>
          </div>
        ) : null}

        {passo === 'percurso' ? (
          <div className="space-y-4 p-4">
            <p className="text-sm text-[#2b2f2d]">
              Selecione os <strong>Estados na Ordem</strong> que serão percorridos.
            </p>
            <div>
              <p className="text-sm font-semibold text-[#1d201f]">Percurso sugerido:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(percursoSugerido.length ? percursoSugerido : [ufOrigem, ufDestino].filter(Boolean)).map((uf, i) => (
                  <span
                    key={`${uf}-${i}`}
                    className="inline-flex min-w-10 items-center justify-center rounded-md bg-primary px-2.5 py-1.5 text-sm font-bold text-white"
                  >
                    {uf}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {UFS_BRASIL.filter((uf) => uf !== ufOrigem && uf !== ufDestino).map((uf) => {
                const ativo = props.ufsPercurso.includes(uf)
                return (
                  <button
                    key={uf}
                    type="button"
                    onClick={() =>
                      props.onPercurso(
                        ativo ? props.ufsPercurso.filter((item) => item !== uf) : [...props.ufsPercurso, uf],
                      )
                    }
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-bold ${
                      ativo
                        ? 'border-primary bg-[#e8f5ef] text-primary'
                        : 'border-[#d8dbd8] bg-white text-[#3d4441]'
                    }`}
                  >
                    {uf}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                if (ufOrigem && ufDestino) props.onPercurso([])
              }}
              className="h-12 w-full rounded-xl border-2 border-[#1d201f] bg-white text-sm font-bold text-[#1d201f]"
            >
              Montar percurso
            </button>
          </div>
        ) : null}

        {passo === 'veiculo' ? (
          <>
            <SelecaoLista
              busca={busca}
              onBusca={setBusca}
              actionLabel="+ Novo veículo"
              onAction={() => props.onCadastrar('tracao')}
            >
              {filtrar(props.tracao, busca).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    props.onVeiculo(item.id)
                    props.onErro('')
                  }}
                  className={`mb-2 w-full rounded-2xl border bg-white px-4 py-3 text-left shadow-sm ${
                    props.veiculoId === item.id ? 'border-primary ring-2 ring-primary/20' : 'border-[#e3e6e4]'
                  }`}
                >
                  <p className="text-sm font-bold text-[#1d201f]">{item.placa}</p>
                  <p className="mt-0.5 text-xs text-[#5b625f]">
                    {rotuloTipoVeiculo(item)} - {item.uf}
                  </p>
                </button>
              ))}
            </SelecaoLista>
            {veiculo ? (
              <div className="px-4 pb-4">
                <OutlinedInput
                  label={`Tara de ${veiculo.placa} (kg)`}
                  value={props.taraTracao}
                  onChange={props.onTaraTracao}
                  inputMode="decimal"
                />
              </div>
            ) : null}
          </>
        ) : null}

        {passo === 'reboque' ? (
          <div className="flex min-h-full flex-col">
            <SelecaoLista
              busca={busca}
              onBusca={setBusca}
              actionLabel="+ Novo reboque"
              onAction={() => props.onCadastrar('reboque')}
            >
              {filtrar(props.reboques, busca).map((item) => {
                const marcado = props.reboqueIds.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (marcado) {
                        props.onReboques(props.reboqueIds.filter((id) => id !== item.id))
                        return
                      }
                      if (props.reboqueIds.length >= 3) {
                        props.onLimiteReboque()
                        return
                      }
                      props.onReboques([...props.reboqueIds, item.id])
                      if (item.capKg && !props.capsReboque[item.id]) {
                        props.onCapReboque(item.id, String(item.capKg).replace('.', ','))
                      }
                    }}
                    className={`mb-2 flex w-full items-center gap-3 rounded-2xl border bg-white px-4 py-3 text-left shadow-sm ${
                      marcado ? 'border-primary ring-2 ring-primary/20' : 'border-[#e3e6e4]'
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#1d201f]">{item.placa}</p>
                      <p className="mt-0.5 text-xs text-[#5b625f]">{item.uf}</p>
                    </span>
                    <span
                      className={`inline-flex size-5 items-center justify-center rounded border ${
                        marcado ? 'border-primary bg-primary text-white' : 'border-[#b6bbb8]'
                      }`}
                      aria-hidden
                    >
                      {marcado ? '✓' : null}
                    </span>
                  </button>
                )
              })}
            </SelecaoLista>
            {reboquesSel.length > 0 ? (
              <div className="space-y-3 px-4 pb-4">
                {reboquesSel.map((item) => (
                  <div key={item.id} className="space-y-3">
                    <OutlinedInput
                      label={`Tara de ${item.placa} (kg)`}
                      value={props.tarasReboque[item.id] ?? (item.taraKg ? String(item.taraKg).replace('.', ',') : '')}
                      onChange={(v) => props.onTaraReboque(item.id, v)}
                      inputMode="decimal"
                    />
                    <OutlinedInput
                      label={`Capacidade de ${item.placa} (kg)`}
                      value={props.capsReboque[item.id] ?? (item.capKg ? String(item.capKg).replace('.', ',') : '')}
                      onChange={(v) => props.onCapReboque(item.id, v)}
                      inputMode="decimal"
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {passo === 'motorista' ? (
          <SelecaoLista
            busca={busca}
            onBusca={setBusca}
            actionLabel="+ Novo motorista"
            onAction={() => props.onCadastrar('motorista')}
          >
            {filtrar(
              props.motoristas.map((m) => ({ ...m, placa: undefined })),
              busca,
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  props.onMotorista(item.id)
                  props.onErro('')
                  setPasso('resumo')
                }}
                className={`mb-2 w-full rounded-2xl border bg-white px-4 py-3 text-left shadow-sm ${
                  props.motoristaId === item.id ? 'border-primary ring-2 ring-primary/20' : 'border-[#e3e6e4]'
                }`}
              >
                <p className="text-sm font-bold uppercase text-[#1d201f]">{item.nome}</p>
                <p className="mt-0.5 text-xs text-[#5b625f]">{formatarCpf(item.cpf)}</p>
              </button>
            ))}
          </SelecaoLista>
        ) : null}

        {passo === 'resumo' ? (
          <div className="space-y-3 p-4 pb-4">
            <Accordion
              title="Nota Fiscal transportadora"
              open={accordion.notas}
              onToggle={() => setAccordion((a) => ({ ...a, notas: !a.notas }))}
            >
              {props.notas.map((nota) => {
                const locais = locaisDaNota(nota, props.produtores, props.propriedades, props.clientes)
                return (
                  <div key={nota.id} className="rounded-xl border border-[#e3e6e4] bg-[#f7f9f8] p-3">
                    <p className="text-sm font-bold uppercase">{locais.emitente}</p>
                    <p className="mt-1 text-xs text-[#5b625f]">Nº {nota.numeroNota}</p>
                    <p className="text-xs text-[#5b625f]">
                      {locais.cidadeInicial} - {locais.cidadeFinal}
                    </p>
                    <p className="mt-1 text-sm font-bold">{formatCurrency(nota.total)}</p>
                  </div>
                )
              })}
            </Accordion>
            <Accordion
              title="Dados da carga"
              open={accordion.carga}
              onToggle={() => setAccordion((a) => ({ ...a, carga: !a.carga }))}
            >
              <LinhaResumo label="Peso bruto total" value={`${props.peso} Kg`} />
              <LinhaResumo label="Valor total da carga" value={formatCurrency(props.valorCarga)} />
            </Accordion>
            <Accordion
              title="Dados da viagem"
              open={accordion.viagem}
              onToggle={() => setAccordion((a) => ({ ...a, viagem: !a.viagem }))}
            >
              <LinhaResumo label="Cidade de origem" value={rotuloCidade(props.cidadeOrigem)} />
              <LinhaResumo label="Cidade de destino" value={rotuloCidade(props.cidadeDestino)} />
              {precisaPercurso ? (
                <LinhaResumo
                  label="Percurso"
                  value={[ufOrigem, ...props.ufsPercurso, ufDestino].filter(Boolean).join(' → ')}
                />
              ) : null}
            </Accordion>
            <Accordion
              title="Dados do veículo e motorista"
              open={accordion.frota}
              onToggle={() => setAccordion((a) => ({ ...a, frota: !a.frota }))}
            >
              <LinhaResumo
                label="Veículo tração"
                value={veiculo ? `${veiculo.placa}/${veiculo.uf} (${rotuloTipoVeiculo(veiculo)})` : '—'}
              />
              <LinhaResumo
                label="Reboque"
                value={
                  reboquesSel.length
                    ? reboquesSel.map((r) => `${r.placa}/${r.uf}`).join(', ')
                    : '—'
                }
              />
              <LinhaResumo
                label="Motorista"
                value={motorista ? `${motorista.nome} - ${formatarCpf(motorista.cpf)}` : '—'}
              />
            </Accordion>
          </div>
        ) : null}
      </div>

      {props.erro ? <p className="shrink-0 px-4 pb-2 text-sm font-medium text-[#8a1f15]">{props.erro}</p> : null}

      <FooterBar>
        {passo === 'notas' ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setIncluirAberto((v) => !v)}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-primary text-sm font-bold text-primary"
            >
              <Plus className="size-4" />
              Incluir mais notas
            </button>
            <button
              type="button"
              onClick={confirmarNotas}
              className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white"
            >
              Confirmar notas para transportar
            </button>
          </div>
        ) : null}
        {passo === 'carga' ? (
          <button
            type="button"
            onClick={confirmarCarga}
            className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white"
          >
            Incluir informações no MDFe
          </button>
        ) : null}
        {passo === 'viagem' ? (
          <button
            type="button"
            onClick={confirmarViagem}
            className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white"
          >
            Continuar
          </button>
        ) : null}
        {passo === 'percurso' ? (
          <button
            type="button"
            onClick={confirmarPercurso}
            className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white"
          >
            Incluir percurso no MDFe
          </button>
        ) : null}
        {passo === 'veiculo' ? (
          <button
            type="button"
            onClick={confirmarVeiculo}
            className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white"
          >
            Confirmar veículo
          </button>
        ) : null}
        {passo === 'reboque' ? (
          <button
            type="button"
            onClick={confirmarReboque}
            className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white"
          >
            Confirmar reboque
          </button>
        ) : null}
        {passo === 'motorista' ? (
          <button
            type="button"
            onClick={confirmarMotorista}
            className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white"
          >
            Confirmar motorista
          </button>
        ) : null}
        {passo === 'resumo' ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={props.enviando}
              onClick={props.onTransmitir}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-white disabled:opacity-50"
            >
              {props.enviando ? <Loader2 className="size-4 animate-spin" /> : null}
              Emitir MDFe
            </button>
            <button
              type="button"
              disabled={props.enviando}
              onClick={props.onSalvarRascunho}
              className="h-11 w-full rounded-full border border-[#d9dddb] text-sm font-semibold text-[#2b2f2d] disabled:opacity-50"
            >
              Salvar em rascunho
            </button>
          </div>
        ) : null}
      </FooterBar>
    </div>
  )
}

function FooterBar({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="shrink-0 border-t border-[#e3e6e4] bg-white px-4 pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      {children}
    </div>
  )
}

function SelecaoLista({
  busca,
  onBusca,
  actionLabel,
  onAction,
  children,
}: {
  busca: string
  onBusca: (v: string) => void
  actionLabel: string
  onAction: () => void
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-full flex-col gap-3 p-4">
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#5b625f]" />
        <input
          value={busca}
          onChange={(e) => onBusca(e.target.value)}
          placeholder="Buscar"
          className="h-12 w-full rounded-xl border border-[#d9dddb] bg-white pr-3 pl-10 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
        />
      </label>
      <div className="min-h-0 flex-1">{children}</div>
      <button
        type="button"
        onClick={onAction}
        className="mt-auto inline-flex h-12 w-full items-center justify-center rounded-full border border-[#c5cac7] text-sm font-semibold text-[#5b625f]"
      >
        {actionLabel}
      </button>
    </div>
  )
}

function OutlinedInput({
  label,
  value,
  onChange,
  readOnly,
  inputMode,
}: {
  label: string
  value: string
  onChange?: (v: string) => void
  readOnly?: boolean
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
}) {
  return (
    <label className="relative block pt-2">
      <span className="absolute -top-0 left-3 z-10 bg-white px-1 text-xs font-semibold text-[#5b625f]">{label}</span>
      <input
        value={value}
        readOnly={readOnly}
        inputMode={inputMode}
        onChange={(e) => onChange?.(e.target.value)}
        className={`h-12 w-full rounded-xl border border-[#d9dddb] px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 ${
          readOnly ? 'bg-[#f4f5f4] text-[#5b625f]' : 'bg-white text-[#1d201f]'
        }`}
      />
    </label>
  )
}

function Accordion({
  title,
  open,
  onToggle,
  children,
}: {
  title: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#e3e6e4] bg-white shadow-sm">
      <button type="button" onClick={onToggle} className="flex w-full items-center justify-between gap-2 px-4 py-3.5 text-left">
        <span className="text-sm font-bold text-[#1d201f]">{title}</span>
        <ChevronDown className={`size-4 text-[#5b625f] transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? <div className="space-y-2 border-t border-[#eef1ef] px-4 py-3">{children}</div> : null}
    </section>
  )
}

function LinhaResumo({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-sm">
      <p className="font-bold text-[#1d201f]">{label}</p>
      <p className="text-[#3c4240]">{value}</p>
    </div>
  )
}

function locaisDaNota(
  nota: NotaFiscalEmitida,
  produtores: ProdutorCadastro[],
  propriedades: PropriedadeCadastro[],
  clientes: ClienteCadastro[],
) {
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  const propriedade = propriedades.find((item) => item.id === nota.propriedadeId)
  const cliente = clientes.find((item) => item.id === nota.clienteId)
  return {
    emitente: cliente?.nome || produtor?.nome || '—',
    cidadeInicial: propriedade?.municipioUf || produtor?.municipio || '—',
    cidadeFinal: cliente?.municipioUf || '—',
  }
}

function rotuloTipoVeiculo(item: VeiculoCadastro) {
  if (item.tipo === 'reboque') return 'Reboque'
  return item.tpRod === '01' ? 'Cavalo (2-3 eixos e acopla carroceria)' : 'Veículo tração'
}

function rotuloCidade(valor: string) {
  const { municipio, uf } = partirCidade(valor)
  if (!municipio) return '—'
  return uf ? `${municipio.toUpperCase()}/${uf}` : municipio.toUpperCase()
}

function partirCidade(valor: string) {
  const barra = valor.lastIndexOf('|')
  if (barra < 0) return { municipio: valor, uf: '' }
  return { municipio: valor.slice(0, barra), uf: valor.slice(barra + 1) }
}

function formatarCpf(cpf: string) {
  const d = cpf.replace(/\D/g, '').padStart(11, '0').slice(-11)
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

function lerNumero(valor: string) {
  const limpo = valor.trim().replace(/\./g, '').replace(',', '.')
  const numero = Number(limpo)
  return Number.isFinite(numero) ? numero : 0
}
