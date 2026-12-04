'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { GhostButton, PageShell, PageTitle, Panel, PrimaryButton, Toast } from '@/components/cadastro-ui'
import { CategoriaRapidoModal, EstoqueRapidoModal, VeiculoRapidoModal } from '@/components/cadastro-rapido-modals'
import { SelectComMais } from '@/components/select-com-mais'
import { InputDataBR, LancamentoFormGrid } from '@/components/padrao'
import { ArquivoLocalMultiField } from '@/components/transportes/arquivo-local'
import { buscarSessao } from '@/lib/auth-client'
import { formatBRL } from '@/lib/invoices'
import { formatNumeroBr, numeroBr } from '@/lib/plantio'
import {
  listarCategoriasDespesaAgrupadas,
  listarCategoriasDespesaTodas,
  STATUS_PAGAMENTO_CUSTO,
  TIPOS_MANUTENCAO,
  type CategoriaDespesaOpcao,
  type StatusPagamentoCusto,
  type VeiculoDto,
} from '@/lib/transportes'
import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'

type Destino = 'FAZENDA' | 'TRANSPORTE' | ''
type ItemEstoqueOpt = { id: string; nome: string; categoria: string }

export default function CompraAvulsoPage() {
  const router = useRouter()
  const [destino, setDestino] = useState<Destino>('')
  const [salvando, setSalvando] = useState(false)
  const [toast, setToast] = useState({ text: '', tick: 0 })
  const [estoque, setEstoque] = useState<ItemEstoqueOpt[]>([])
  const [veiculos, setVeiculos] = useState<VeiculoDto[]>([])

  const [data, setData] = useState(() => {
    const n = new Date()
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
  })
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [valorUnitario, setValorUnitario] = useState('')
  const [qtd, setQtd] = useState('1')
  const [criarItem, setCriarItem] = useState(true)
  const [itemEstoqueId, setItemEstoqueId] = useState('')
  const [categoriaItem, setCategoriaItem] = useState('INSUMO')

  const [placa, setPlaca] = useState('')
  const [categoria, setCategoria] = useState('RODAGEM')
  const [tipoManutencao, setTipoManutencao] = useState('CORRETIVA')
  const [hodometro, setHodometro] = useState('')
  const [codigoViagem, setCodigoViagem] = useState('')
  const [comprovante, setComprovante] = useState<string[]>([])
  const [reciboArquivo, setReciboArquivo] = useState<string[]>([])
  const [ordemServicoArquivo, setOrdemServicoArquivo] = useState<string[]>([])
  const [statusPagamento, setStatusPagamento] = useState<StatusPagamentoCusto>('A_PAGAR')
  const [modalEstoque, setModalEstoque] = useState(false)
  const [modalVeiculo, setModalVeiculo] = useState(false)
  const [modalCategoria, setModalCategoria] = useState(false)
  const [contaId, setContaId] = useState('default')
  const [categorias, setCategorias] = useState<CategoriaDespesaOpcao[]>(() =>
    listarCategoriasDespesaTodas(undefined, 'todas'),
  )

  const avisar = useCallback((text: string) => setToast({ text, tick: Date.now() }), [])

  const categoriasAgrupadas = useMemo(() => {
    const modulo = destino === 'FAZENDA' ? 'fazenda' : destino === 'TRANSPORTE' ? 'frota' : 'todas'
    return listarCategoriasDespesaAgrupadas(contaId, modulo)
  }, [contaId, categorias, destino])

  useEffect(() => {
    void (async () => {
      const sessao = await buscarSessao()
      const cid = sessao?.contaId || 'default'
      setContaId(cid)
      setCategorias(listarCategoriasDespesaTodas(cid, 'todas'))
    })()
  }, [])

  useEffect(() => {
  void (async () => {
    try {
      const [resE, resV] = await Promise.all([
        fetch('/api/estoque', { cache: 'no-store' }),
        fetch('/api/transportes/veiculos', { cache: 'no-store' }),
      ])
      if (!resE.ok) throw new Error(await mensagemErroResposta(resE, 'Não foi possível carregar o estoque.'))
      const e = (await resE.json()) as { ok?: boolean; itens?: ItemEstoqueOpt[] }
      if (e.ok === false) throw new Error(mensagemDePayload(e) || 'Não foi possível carregar o estoque.')
      setEstoque(e.itens || [])
      if (!resV.ok) throw new Error(await mensagemErroResposta(resV, 'Não foi possível carregar veículos.'))
      const v = (await resV.json()) as { ok?: boolean; veiculos?: VeiculoDto[] }
      if (v.ok === false) throw new Error(mensagemDePayload(v) || 'Não foi possível carregar veículos.')
      setVeiculos(v.veiculos || [])
      if (v.veiculos?.[0]) {
        setPlaca(v.veiculos[0].placa)
        setHodometro(String(v.veiculos[0].hodometroAtual || ''))
      }
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao carregar listas.'))
    }
  })()
  }, [avisar])

  async function salvar() {
    if (!destino) {
      avisar('Escolha o destino: fazenda ou transportes.')
      return
    }
    const qtdNum = numeroBr(qtd) || 1
    const unitNum = numeroBr(valorUnitario) || 0
    let valorNum = numeroBr(valor) || 0
    if (destino === 'TRANSPORTE' && categoria === 'MILHO' && unitNum > 0 && !(valorNum > 0)) {
      valorNum = qtdNum * unitNum
    }
    if (!descricao.trim() || !(valorNum > 0)) {
      avisar('Informe descrição e valor.')
      return
    }
    if (salvando) return
    setSalvando(true)
    try {
      if (destino === 'FAZENDA') {
        const res = await fetch('/api/compras/avulso', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            destino: 'FAZENDA',
            data,
            descricao,
            quantidade: qtdNum,
            valorTotal: valorNum,
            criarItem,
            itemEstoqueId: criarItem ? null : itemEstoqueId || null,
            categoriaItem,
            nomeItem: descricao,
            statusPagamento,
          }),
        })
        const json = (await res.json()) as { ok?: boolean; erro?: string }
        if (!res.ok) throw new Error(await mensagemErroResposta(res, 'Falha ao lançar.'))
        if (json.ok === false) throw new Error(mensagemDePayload(json) || 'Falha ao lançar.')
        avisar(
          `Lançamento avulso da fazenda · Financeiro ${statusPagamento === 'PAGO' ? 'Pago' : 'A pagar'}.`,
        )
        router.push('/estoque')
        return
      }

      if (!placa) throw new Error('Informe a placa.')
      const res = await fetch('/api/compras/avulso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destino: 'TRANSPORTE',
          data,
          detalheDespesa: descricao,
          valor: valorNum,
          quantidade: qtdNum,
          valorLitro: categoria === 'MILHO' && unitNum > 0 ? unitNum : null,
          veiculoPlaca: placa,
          categoria,
          tipoManutencao: categoria === 'MANUTENCAO' ? tipoManutencao : null,
          hodometroKm: hodometro === '' ? null : numeroBr(hodometro),
          codigoViagem: codigoViagem || null,
          tanqueCheio: categoria === 'DIESEL',
          statusPagamento,
          comprovante: comprovante.length ? comprovante : null,
          reciboArquivo: reciboArquivo.length ? reciboArquivo : null,
          ordemServicoArquivo: ordemServicoArquivo.length ? ordemServicoArquivo : null,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; erro?: string }
      if (!res.ok) throw new Error(await mensagemErroResposta(res, 'Falha ao lançar.'))
      if (json.ok === false) throw new Error(mensagemDePayload(json) || 'Falha ao lançar.')
      avisar(
        `Lançamento avulso da frota · Financeiro ${statusPagamento === 'PAGO' ? 'Pago' : 'A pagar'}.`,
      )
      router.push('/transportes/custos')
    } catch (error) {
      avisar(mensagemErroCatch(error, 'Falha ao lançar.'))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <PageShell>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <GhostButton onClick={() => router.push('/compras')}>
          <ArrowLeft className="mr-1 inline size-4" />
          Compras
        </GhostButton>
        <PageTitle>Lançamento avulso</PageTitle>
      </div>

      <Panel>
        <p className="text-sm text-muted-foreground">
          Para serviços e compras sem NF-e (ou notas que não entraram pela SEFAZ). Escolha o destino e
          grave — você será direcionado ao módulo correspondente.
        </p>

        <h2 className="mt-6 text-base font-bold">1. Destino da despesa</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${
              destino === 'FAZENDA' ? 'border-primary bg-primary/5' : 'border-input'
            }`}
          >
            <input
              type="radio"
              name="destino"
              className="mt-1"
              checked={destino === 'FAZENDA'}
              onChange={() => setDestino('FAZENDA')}
            />
            <span>
              <span className="block font-bold">Despesa da fazenda</span>
              <span className="text-xs text-muted-foreground">
                Estoque / almoxarifado + contas a pagar (CUSTO_FAZENDA)
              </span>
            </span>
          </label>
          <label
            className={`flex cursor-pointer gap-3 rounded-xl border p-4 ${
              destino === 'TRANSPORTE' ? 'border-primary bg-primary/5' : 'border-input'
            }`}
          >
            <input
              type="radio"
              name="destino"
              className="mt-1"
              checked={destino === 'TRANSPORTE'}
              onChange={() => setDestino('TRANSPORTE')}
            />
            <span>
              <span className="block font-bold">Despesa de transportes</span>
              <span className="text-xs text-muted-foreground">
                Custos da frota + contas a pagar (CUSTO_FROTA)
              </span>
            </span>
          </label>
        </div>

        {destino ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <h2 className="text-base font-bold sm:col-span-2">2. Dados do lançamento</h2>
            <label className="block text-sm">
              <span className="font-semibold">Data</span>
              <InputDataBR value={data} onChange={setData} className="mt-1.5" />
            </label>
            <label className="block text-sm sm:col-span-2">
              <span className="font-semibold">Descrição / serviço</span>
              <input
                className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder={
                  destino === 'FAZENDA'
                    ? 'Ex.: Serviço de topografia, compra de sementes…'
                    : destino === 'TRANSPORTE' && categoria === 'MILHO'
                      ? 'Ex.: Compra de milho · lote / NF…'
                      : 'Ex.: Pedágio, lavagem, serviço de borracharia…'
                }
              />
            </label>

            {destino === 'FAZENDA' ? (
              <>
                <label className="flex items-center gap-2 text-sm sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={criarItem}
                    onChange={(e) => setCriarItem(e.target.checked)}
                  />
                  Criar item novo no estoque
                </label>
                {criarItem ? (
                  <label className="block text-sm">
                    <span className="font-semibold">Categoria estoque</span>
                    <select
                      className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                      value={categoriaItem}
                      onChange={(e) => setCategoriaItem(e.target.value)}
                    >
                      <option value="INSUMO">Insumo</option>
                      <option value="SEMENTE">Semente</option>
                      <option value="ADUBO">Adubo</option>
                      <option value="DEFENSIVO">Defensivo</option>
                      <option value="PECA">Peça</option>
                      <option value="SERVICO">Serviço</option>
                      <option value="OUTRO">Outro</option>
                    </select>
                  </label>
                ) : (
                  <div className="sm:col-span-2">
                    <SelectComMais
                      label="Item de estoque"
                      value={itemEstoqueId}
                      onChange={setItemEstoqueId}
                      options={estoque.map((e) => ({ value: e.id, label: e.nome }))}
                      placeholder="Selecione…"
                      onNovo={() => setModalEstoque(true)}
                      novoLabel="Cadastrar item"
                    />
                  </div>
                )}
              </>
            ) : (
              <>
                <SelectComMais
                  label="Veículo"
                  value={placa}
                  onChange={(valorPlaca) => {
                    setPlaca(valorPlaca)
                    const v = veiculos.find((x) => x.placa === valorPlaca)
                    if (v) setHodometro(String(v.hodometroAtual || ''))
                  }}
                  options={veiculos.map((v) => ({ value: v.placa, label: v.placa }))}
                  onNovo={() => setModalVeiculo(true)}
                  novoLabel="Cadastrar veículo"
                />
                <SelectComMais
                  label="Categoria"
                  required
                  value={categoria}
                  onChange={(cat) => {
                    setCategoria(cat)
                    if (cat !== 'MILHO') setValorUnitario('')
                  }}
                  groups={categoriasAgrupadas.map((g) => ({ label: g.label, options: g.opcoes }))}
                  onNovo={() => setModalCategoria(true)}
                  novoLabel="Cadastrar categoria"
                />
                {categoria === 'MANUTENCAO' ? (
                  <label className="block text-sm">
                    <span className="font-semibold">Tipo manutenção</span>
                    <select
                      className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                      value={tipoManutencao}
                      onChange={(e) => setTipoManutencao(e.target.value)}
                    >
                      {TIPOS_MANUTENCAO.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <label className="block text-sm">
                  <span className="font-semibold">Hodômetro</span>
                  <input
                    className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                    value={hodometro}
                    onChange={(e) => setHodometro(e.target.value)}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-semibold">Cód. viagem</span>
                  <input
                    className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                    value={codigoViagem}
                    onChange={(e) => setCodigoViagem(e.target.value)}
                  />
                </label>
                <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3 sm:col-span-2">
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
                    values={comprovante}
                    onChange={setComprovante}
                    metaDocumentos={() => {
                      const veiculo = veiculos.find((v) => v.placa === placa)
                      const tituloDesc = descricao.trim() || 'Comprovante'
                      return {
                        titulo: `${data} · ${placa || 'SEM-PLACA'} · ${tituloDesc}`.slice(0, 180),
                        dataEmissao: data,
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
                    values={reciboArquivo}
                    onChange={setReciboArquivo}
                    metaDocumentos={() => {
                      const veiculo = veiculos.find((v) => v.placa === placa)
                      const tituloDesc = descricao.trim() || 'Recibo'
                      return {
                        titulo: `${data} · ${placa || 'SEM-PLACA'} · ${tituloDesc}`.slice(0, 180),
                        dataEmissao: data,
                        veiculoId: veiculo?.id,
                        categoria: 'COMPROVANTES',
                        subcategoria: 'Recibos',
                      }
                    }}
                  />
                  <ArquivoLocalMultiField
                    label={
                      categoria === 'MANUTENCAO' || categoria === 'PNEUS'
                        ? 'Ordem de serviço'
                        : 'Ordem de serviço (opcional)'
                    }
                    pasta="comprovantes"
                    botaoTexto="Anexar OS"
                    values={ordemServicoArquivo}
                    onChange={setOrdemServicoArquivo}
                    metaDocumentos={() => {
                      const veiculo = veiculos.find((v) => v.placa === placa)
                      const tituloDesc = descricao.trim() || 'OS'
                      return {
                        titulo: `OS · ${data} · ${placa || 'SEM-PLACA'} · ${tituloDesc}`.slice(0, 180),
                        dataEmissao: data,
                        veiculoId: veiculo?.id,
                        categoria: 'COMPROVANTES',
                        subcategoria: 'Ordens de serviço',
                      }
                    }}
                  />
                </div>
              </>
            )}

            <label className="block text-sm">
              <span className="font-semibold">
                {destino === 'TRANSPORTE' && categoria === 'MILHO' ? 'Quantidade (sc / kg)' : 'Quantidade'}
              </span>
              <input
                className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                value={qtd}
                onChange={(e) => {
                  const next = e.target.value
                  setQtd(next)
                  if (destino === 'TRANSPORTE' && categoria === 'MILHO') {
                    const q = numeroBr(next) || 0
                    const u = numeroBr(valorUnitario) || 0
                    if (q > 0 && u > 0) setValor(formatNumeroBr(q * u))
                  }
                }}
                inputMode="decimal"
                placeholder={destino === 'TRANSPORTE' && categoria === 'MILHO' ? '0,000' : undefined}
              />
            </label>
            {destino === 'TRANSPORTE' && categoria === 'MILHO' ? (
              <label className="block text-sm">
                <span className="font-semibold">Valor unitário (R$)</span>
                <input
                  className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                  value={valorUnitario}
                  onChange={(e) => {
                    const next = e.target.value
                    setValorUnitario(next)
                    const q = numeroBr(qtd) || 0
                    const u = numeroBr(next) || 0
                    if (q > 0 && u > 0) setValor(formatNumeroBr(q * u))
                  }}
                  inputMode="decimal"
                  placeholder="0,00"
                />
              </label>
            ) : null}
            <label className="block text-sm">
              <span className="font-semibold">Valor total (R$)</span>
              <input
                className="mt-1.5 h-11 w-full rounded-lg border border-input px-3 text-sm"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                inputMode="decimal"
                placeholder="0,00"
              />
            </label>

            <label className="block text-sm sm:col-span-2">
              <span className="font-semibold">Pagamento → Financeiro</span>
              <select
                className="mt-1.5 h-11 w-full max-w-sm rounded-lg border border-input px-3 text-sm font-semibold"
                value={statusPagamento}
                onChange={(e) => setStatusPagamento(e.target.value as StatusPagamentoCusto)}
              >
                {STATUS_PAGAMENTO_CUSTO.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>
            </label>

            {valor && numeroBr(valor) > 0 ? (
              <p className="text-sm text-muted-foreground sm:col-span-2">
                Total: <strong>{formatBRL(numeroBr(valor))}</strong>
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-8 flex flex-wrap justify-end gap-3">
          <GhostButton onClick={() => router.push('/compras')}>Cancelar</GhostButton>
          <PrimaryButton onClick={() => void salvar()} disabled={salvando || !destino}>
            {salvando ? (
              <>
                <Loader2 className="mr-2 inline size-4 animate-spin" />
                Salvando…
              </>
            ) : destino === 'FAZENDA' ? (
              'Lançar e ir ao Estoque'
            ) : destino === 'TRANSPORTE' ? (
              'Lançar e ir aos Custos'
            ) : (
              'Continuar'
            )}
          </PrimaryButton>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          Preferir NF-e da SEFAZ?{' '}
          <Link href="/" className="font-semibold text-primary underline-offset-2 hover:underline">
            Notas emitidas contra o produtor
          </Link>
        </p>
      </Panel>
      <EstoqueRapidoModal
        open={modalEstoque}
        onClose={() => setModalEstoque(false)}
        onCriado={(item) => {
          setEstoque((atual) => [...atual.filter((e) => e.id !== item.id), item])
          setItemEstoqueId(item.id)
          setCriarItem(false)
        }}
      />
      <VeiculoRapidoModal
        open={modalVeiculo}
        onClose={() => setModalVeiculo(false)}
        onCriado={(item) => {
          setVeiculos((atual) => [...atual.filter((v) => v.id !== item.id), item as VeiculoDto])
          setPlaca(item.placa)
          setHodometro(String(item.hodometroAtual || ''))
        }}
      />
      <CategoriaRapidoModal
        open={modalCategoria}
        onClose={() => setModalCategoria(false)}
        contaId={contaId}
        onCriado={(item) => {
          setCategorias(listarCategoriasDespesaTodas(contaId, 'todas'))
          setCategoria(item.value)
        }}
      />
      <Toast message={toast.text} tick={toast.tick} />
    </PageShell>
  )
}
