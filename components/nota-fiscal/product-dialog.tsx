'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cfopsPorTipo, opcoesAcervo, PRODUTOS_RECOMENDADOS, UNIDADES_MEDIDA, type ProdutoRecomendado } from '@/lib/acervo-agricola'
import { ncmFiscal } from '@/lib/nfe/ncm'
import { BuscaNcm } from './busca-ncm'
import { formatCurrency, garantirProdutosRecomendados, parseDecimal, type Produto } from './types'
import { Textarea } from '@/components/ui/textarea'

const csts = [
  { value: '41', label: '41 - Não tributada' },
  { value: '40', label: '40 - Isenta' },
  { value: '50', label: '50 - Suspensão' },
  { value: '00', label: '00 - Tributada integralmente' },
  { value: '20', label: '20 - Com redução de base de cálculo' },
  { value: '51', label: '51 - Diferimento' },
  { value: '60', label: '60 - ICMS cobrado anteriormente por ST' },
  { value: '90', label: '90 - Outras' },
]

const ibs = [
  { value: '410014', label: '410014 - Fornecimento de produtor rural não contribuinte' },
  { value: '000001', label: '000001 - Tributação integral' },
]

type ProductDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  produto: Produto | null
  tipoNota: string | null
  cfopNota: string | null
  onSave: (produto: Produto) => void
}

export function ProductDialog({ open, onOpenChange, produto, tipoNota, cfopNota, onSave }: ProductDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-xl" mobileChrome="none">
        {open && (
          <ProductWizard
            key={produto?.id ?? 'novo'}
            produto={produto}
            tipoNota={tipoNota}
            cfopNota={cfopNota}
            onCancel={() => onOpenChange(false)}
            onSave={onSave}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ProductWizard({
  produto,
  tipoNota,
  cfopNota,
  onCancel,
  onSave,
}: {
  produto: Produto | null
  tipoNota: string | null
  cfopNota: string | null
  onCancel: () => void
  onSave: (produto: Produto) => void
}) {
  const cfopsDoTipo = opcoesAcervo(cfopsPorTipo(tipoNota))
  const cfopInicial = produto?.cfop ?? cfopNota ?? cfopsDoTipo[0]?.value ?? '5101'
  const cfops = cfopsDoTipo.some((item) => item.value === cfopInicial) ? cfopsDoTipo : [{ value: cfopInicial, label: cfopInicial }, ...cfopsDoTipo]
  const [passo, setPasso] = useState<1 | 2>(1)
  const [descricao, setDescricao] = useState(produto?.descricao ?? '')
  const [novoNome, setNovoNome] = useState<string | null>(null)
  const catalogo = useMemo(() => catalogoDeProdutos(), [])
  const [ncm, setNcm] = useState(ncmFiscal(produto?.descricao ?? '', produto?.ncm ?? ''))
  const [erroNcm, setErroNcm] = useState(false)
  const [unidade, setUnidade] = useState(produto?.unidade ?? 'KG')
  const [quantidade, setQuantidade] = useState(produto ? String(produto.quantidade).replace('.', ',') : '')
  const [valorUnitario, setValorUnitario] = useState(produto ? String(produto.valorUnitario).replace('.', ',') : '')
  const [incluirDescricao, setIncluirDescricao] = useState(Boolean(produto?.incluirDescricao))
  const [numeroSerie, setNumeroSerie] = useState(produto?.numeroSerie ?? '')
  const [descricaoAdicional, setDescricaoAdicional] = useState(produto?.descricaoAdicional ?? '')
  const [cfop, setCfop] = useState(cfops.some((item) => item.value === cfopInicial) ? cfopInicial : (cfops[0]?.value ?? cfopInicial))
  const [cst, setCst] = useState(produto?.cst ?? '41')
  const [aliquotaIcms, setAliquotaIcms] = useState(produto?.aliquotaIcms ? String(produto.aliquotaIcms).replace('.', ',') : '')
  const [reducaoIcms, setReducaoIcms] = useState(produto?.reducaoIcms ? String(produto.reducaoIcms).replace('.', ',') : '')
  const [diferimentoIcms, setDiferimentoIcms] = useState(produto?.diferimentoIcms != null ? String(produto.diferimentoIcms).replace('.', ',') : '100')
  const [baseStRetido, setBaseStRetido] = useState(produto?.baseStRetido != null ? String(produto.baseStRetido).replace('.', ',') : '')
  const [aliquotaSt, setAliquotaSt] = useState(produto?.aliquotaSt != null ? String(produto.aliquotaSt).replace('.', ',') : '')
  const [icmsStRetido, setIcmsStRetido] = useState(produto?.icmsStRetido != null ? String(produto.icmsStRetido).replace('.', ',') : '')
  const [icmsSubstituto, setIcmsSubstituto] = useState(produto?.icmsSubstituto != null ? String(produto.icmsSubstituto).replace('.', ',') : '')
  const [aliquotaFcp, setAliquotaFcp] = useState(produto?.aliquotaFcp != null ? String(produto.aliquotaFcp).replace('.', ',') : '')
  const [erroTributo, setErroTributo] = useState('')
  const [ibsCbs, setIbsCbs] = useState(produto?.ibsCbs ?? '410014')
  const [icmsDesonerado, setIcmsDesonerado] = useState(Boolean(produto?.icmsDesonerado))

  const qtd = parseDecimal(quantidade)
  const valor = parseDecimal(valorUnitario)
  const total = qtd * valor

  function ncmPronto() {
    const codigo = ncmFiscal(descricao, ncm)
    if (codigo.length === 8) return codigo
    setErroNcm(true)
    return null
  }

  function salvar() {
    const codigo = ncmPronto()
    if (!descricao.trim() || qtd <= 0 || !codigo) return
    const destaca = cst === '00' || cst === '20' || cst === '51'
    const precisaAliquotaDeson = icmsDesonerado && ['40', '41', '50'].includes(cst)
    const aliquota = parseDecimal(aliquotaIcms)
    const reducao = parseDecimal(reducaoIcms)
    const diferimento = parseDecimal(diferimentoIcms)
    const baseSt = parseDecimal(baseStRetido)
    const pSt = parseDecimal(aliquotaSt)
    const vSt = parseDecimal(icmsStRetido)
    const vSubstituto = parseDecimal(icmsSubstituto)
    const pFcp = parseDecimal(aliquotaFcp)
    if ((destaca || precisaAliquotaDeson) && (!(aliquota > 0) || aliquota > 100)) {
      setErroTributo('Informe a alíquota de ICMS, maior que zero e até 100.')
      return
    }
    if (cst === '90' && aliquota > 100) {
      setErroTributo('A alíquota de ICMS do CST 90 precisa ser até 100 (deixe vazio se não houver ICMS).')
      return
    }
    if (cst === '20' && (!(reducao > 0) || reducao >= 100)) {
      setErroTributo('Informe a redução da base de ICMS, maior que zero e menor que 100.')
      return
    }
    if (cst === '51' && (!(diferimento >= 0) || diferimento > 100)) {
      setErroTributo('Informe o percentual de diferimento entre 0 e 100.')
      return
    }
    if (cst === '60' && (baseSt < 0 || pSt < 0 || pSt > 100 || vSt < 0 || vSubstituto < 0)) {
      setErroTributo('Informe os valores de ICMS ST retido corretamente.')
      return
    }
    if (['00', '20', '51', '90'].includes(cst) && pFcp > 0 && pFcp > 100) {
      setErroTributo('A alíquota de FCP precisa ser até 100.')
      return
    }
    setErroTributo('')
    onSave({
      id: produto?.id ?? crypto.randomUUID(),
      descricao: descricao.trim(),
      ncm: ncmFiscal(descricao, ncm),
      unidade,
      quantidade: qtd,
      valorUnitario: valor,
      cfop,
      cst,
      aliquotaIcms:
        destaca || precisaAliquotaDeson || (cst === '90' && aliquota > 0) ? aliquota : undefined,
      reducaoIcms: cst === '20' ? reducao : undefined,
      diferimentoIcms: cst === '51' ? diferimento : undefined,
      aliquotaFcp: ['00', '20', '51', '90'].includes(cst) && pFcp > 0 ? pFcp : undefined,
      baseStRetido: cst === '60' ? baseSt : undefined,
      aliquotaSt: cst === '60' ? pSt : undefined,
      icmsStRetido: cst === '60' ? vSt : undefined,
      icmsSubstituto: cst === '60' ? (vSubstituto > 0 ? vSubstituto : vSt) : undefined,
      ibsCbs,
      icmsDesonerado: ['40', '41', '50'].includes(cst) ? icmsDesonerado : false,
      incluirDescricao,
      numeroSerie: incluirDescricao ? numeroSerie.trim() || undefined : undefined,
      descricaoAdicional: incluirDescricao ? descricaoAdicional.trim() || undefined : undefined,
      ativo: true,
    })
  }

  return (
    <div
      className="grid min-h-0 w-full overflow-hidden"
      style={{ maxHeight: '100%', height: '100%', gridTemplateRows: 'auto minmax(0, 1fr) auto' }}
    >
      <div className="border-b border-border px-6 pt-6 pr-12 pb-3">
        <DialogTitle>
          {passo === 1
            ? produto
              ? 'Editar produto da nota fiscal'
              : 'Adicionar produto da nota fiscal'
            : 'Confirme a tributação do produto:'}
        </DialogTitle>
        <Stepper passo={passo} />
      </div>

      <div className="min-h-0 overflow-y-auto overscroll-contain px-6 py-4">
      {passo === 1 ? (
        <div className="grid gap-4">
          <BuscaProduto
            value={descricao}
            opcoes={catalogo}
            onChange={(valor) => {
              setDescricao(valor)
              setNcm((atual) => (atual.replace(/\D/g, '').length === 8 ? atual : ncmFiscal(valor, atual)))
            }}
            onEscolher={(item) => {
              setDescricao(item.descricao)
              setUnidade(item.unidade)
              setNcm(item.ncm)
              setErroNcm(false)
            }}
            onNovo={() => setNovoNome('')}
          />
          {novoNome !== null && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4">
              <div className="w-full max-w-md rounded-2xl bg-card p-6 shadow-2xl">
                <div className="mb-4 flex items-start justify-between">
                  <h3 className="text-xl font-bold">Novo Produto</h3>
                  <button type="button" aria-label="Fechar" onClick={() => setNovoNome(null)} className="rounded-md p-1 text-muted-foreground hover:bg-muted">
                    <X className="size-5" />
                  </button>
                </div>
                <label className="block text-sm font-semibold">
                  Nome do produto <span className="text-destructive">*</span>
                  <input
                    value={novoNome}
                    placeholder="Digite o nome do produto"
                    onChange={(event) => setNovoNome(event.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-primary bg-card px-3 text-sm font-normal outline-none"
                  />
                </label>
                <div className="mt-6 flex justify-end gap-3">
                  <Button type="button" variant="secondary" onClick={() => setNovoNome(null)}>
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    disabled={!novoNome.trim()}
                    onClick={() => {
                      setDescricao(novoNome.trim())
                      setNovoNome(null)
                    }}
                  >
                    Salvar
                  </Button>
                </div>
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <BuscaNcm
              value={ncm}
              erro={erroNcm}
              onChange={(codigo) => {
                setErroNcm(false)
                setNcm(codigo)
              }}
            />
            <NumberField label="Quantidade" required value={quantidade} onChange={setQuantidade} />
            <label className="block text-sm font-semibold">
              Unidade <span className="text-destructive">*</span>
              <select value={unidade} onChange={(event) => setUnidade(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] bg-[#f4f5f4] px-3 text-sm font-normal">
                {UNIDADES_MEDIDA.map((item) => (
                  <option key={item.codigo} value={item.codigo}>
                    {item.codigo} — {item.descricao}
                  </option>
                ))}
              </select>
            </label>
            <NumberField label="Valor unitário" required value={valorUnitario} onChange={setValorUnitario} prefix="R$" />
            <label className="block text-sm font-semibold">
              Valor total <span className="text-destructive">*</span>
              <Input readOnly value={formatCurrency(total)} className="mt-1.5 border-[#e4e6e4] bg-[#f4f5f4]" />
            </label>
          </div>
          <Toggle
            checked={incluirDescricao}
            onChange={(ligado) => {
              setIncluirDescricao(ligado)
              if (!ligado) {
                setNumeroSerie('')
                setDescricaoAdicional('')
              }
            }}
            label="Incluir descrição deste produto"
          />
          {incluirDescricao ? (
            <div className="grid gap-3 rounded-xl border border-[#d7e8dc] bg-[#f7fbf8] p-3">
              <label className="block text-sm font-semibold">
                Número de série
                <Input
                  value={numeroSerie}
                  onChange={(event) => setNumeroSerie(event.target.value)}
                  placeholder="Ex.: SA5000-24L-001234"
                  className="mt-1.5 border-[#e4e6e4] bg-white"
                  maxLength={120}
                />
              </label>
              <label className="block text-sm font-semibold">
                Descrição adicional
                <Textarea
                  value={descricaoAdicional}
                  onChange={(event) => setDescricaoAdicional(event.target.value)}
                  placeholder="Cor, ano, observações do bem…"
                  className="mt-1.5 min-h-20 border-[#e4e6e4] bg-white"
                  maxLength={400}
                />
              </label>
              <p className="text-xs text-[#5b625f]">
                Vai para a tag <code className="rounded bg-white px-1">infAdProd</code> da NF-e (DANFE) sem alterar o nome comercial do produto.
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-4">
          <div className="rounded-lg bg-[#f4f5f4] px-4 py-3 text-sm font-semibold">
            <p>{descricao || 'Produto'}</p>
            {incluirDescricao && (numeroSerie.trim() || descricaoAdicional.trim()) ? (
              <p className="mt-1 text-xs font-normal text-[#5b625f]">
                {[numeroSerie.trim() ? `Nº série ${numeroSerie.trim()}` : null, descricaoAdicional.trim() || null]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
          </div>
          <SelectField label="CFOP" required value={cfop} onChange={setCfop} options={cfops} />
          <SelectField label="Situação Tributária (CST)" required value={cst} onChange={(valor) => { setCst(valor); setErroTributo('') }} options={csts} />
          {(cst === '00' || cst === '20' || cst === '51' || (icmsDesonerado && ['40', '41', '50'].includes(cst))) && (
            <NumberField label="Alíquota de ICMS (%)" required value={aliquotaIcms} onChange={setAliquotaIcms} />
          )}
          {cst === '90' && (
            <>
              <NumberField
                label="Alíquota de ICMS (%) — opcional"
                value={aliquotaIcms}
                onChange={setAliquotaIcms}
              />
              <p className="text-xs text-[#5b625f]">
                CST 90 (Outras): deixe a alíquota vazia se não houver ICMS (comum em transferência de ativo).
              </p>
            </>
          )}
          {cst === '20' && (
            <NumberField label="Redução da base de ICMS (%)" required value={reducaoIcms} onChange={setReducaoIcms} />
          )}
          {cst === '51' && (
            <NumberField label="Diferimento do ICMS (%)" required value={diferimentoIcms} onChange={setDiferimentoIcms} />
          )}
          {(cst === '00' || cst === '20' || cst === '51' || cst === '90') && (
            <NumberField label="Alíquota FCP (%)" value={aliquotaFcp} onChange={setAliquotaFcp} />
          )}
          {cst === '60' && (
            <>
              <NumberField label="Base ICMS ST retido (R$)" value={baseStRetido} onChange={setBaseStRetido} prefix="R$" />
              <NumberField label="Alíquota ST (%)" value={aliquotaSt} onChange={setAliquotaSt} />
              <NumberField label="ICMS ST retido (R$)" value={icmsStRetido} onChange={setIcmsStRetido} prefix="R$" />
              <NumberField label="ICMS substituto (R$)" value={icmsSubstituto} onChange={setIcmsSubstituto} prefix="R$" />
            </>
          )}
          {erroTributo && <p className="text-sm text-destructive">{erroTributo}</p>}
          {['40', '41', '50'].includes(cst) && (
            <Toggle checked={icmsDesonerado} onChange={setIcmsDesonerado} label="ICMS desonerado (motivo agropecuário)" />
          )}
          <SelectField
            label="Classificação Tributária (IBS e CBS) - Reforma tributária"
            required
            accent
            value={ibsCbs}
            onChange={setIbsCbs}
            options={ibs}
          />
          <p className="text-sm text-muted-foreground">Produtor não contribuinte de IBS e CBS</p>
          <p className="rounded-lg bg-[#e8f6ff] px-3 py-2 text-sm text-[#1d6f9a]">Com dúvidas sobre a reforma? Clique aqui</p>
        </div>
      )}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-3 border-t border-border bg-card px-6 py-4">
        <Button type="button" variant="secondary" onClick={passo === 1 ? onCancel : () => setPasso(1)}>
          {passo === 1 ? 'Cancelar' : 'Voltar'}
        </Button>
        <Button
          type="button"
          onClick={() => {
            if (passo === 1) {
              if (!ncmPronto()) return
              setPasso(2)
              return
            }
            salvar()
          }}
          disabled={passo === 1 && (!descricao.trim() || qtd <= 0)}
        >
          {passo === 1 ? 'Próximo' : 'Salvar'}
        </Button>
      </div>
    </div>
  )
}

function catalogoDeProdutos(): ProdutoRecomendado[] {
  const salvos = garantirProdutosRecomendados()
  const nomes = new Set(PRODUTOS_RECOMENDADOS.map((item) => semAcento(item.descricao)))
  const extras = salvos
    .filter((item) => item.ativo !== false && !nomes.has(semAcento(item.descricao)))
    .map((item) => ({ descricao: item.descricao, unidade: (item.unidade || 'UN').toUpperCase(), ncm: item.ncm.replace(/\D/g, '') }))
  return [...PRODUTOS_RECOMENDADOS, ...extras]
}

function semAcento(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function ncmMascarado(codigo: string) {
  const digitos = codigo.replace(/\D/g, '')
  if (digitos.length !== 8) return codigo
  return `${digitos.slice(0, 4)}.${digitos.slice(4, 6)}.${digitos.slice(6)}`
}

function coincideProduto(item: ProdutoRecomendado, termoBruto: string) {
  const termo = semAcento(termoBruto.trim())
  if (!termo) return true
  const digitos = termoBruto.replace(/\D/g, '')
  const hay = `${semAcento(item.descricao)} ${item.ncm} ${semAcento(item.unidade)}`
  if (digitos.length >= 2 && item.ncm.includes(digitos)) return true
  return termo.split(/\s+/).filter(Boolean).every((parte) => hay.includes(parte))
}

function BuscaProduto({
  value,
  opcoes,
  onChange,
  onEscolher,
  onNovo,
}: {
  value: string
  opcoes: ProdutoRecomendado[]
  onChange: (valor: string) => void
  onEscolher: (item: ProdutoRecomendado) => void
  onNovo: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState(value)
  const blurTimer = useRef<number>(0)

  useEffect(() => {
    if (!aberto) setBusca(value)
  }, [value, aberto])

  const sugestoes = useMemo(() => {
    const filtrados = opcoes.filter((item) => coincideProduto(item, busca))
    const termo = semAcento(busca.trim())
    return filtrados.sort((a, b) => {
      const na = semAcento(a.descricao).startsWith(termo) ? 0 : 1
      const nb = semAcento(b.descricao).startsWith(termo) ? 0 : 1
      if (na !== nb) return na - nb
      return a.descricao.localeCompare(b.descricao, 'pt-BR', { sensitivity: 'base' })
    })
  }, [busca, opcoes])

  function atualizar(texto: string) {
    window.clearTimeout(blurTimer.current)
    setBusca(texto)
    onChange(texto)
    setAberto(true)
  }

  return (
    <div className={`relative block text-sm font-semibold ${aberto ? 'z-30' : ''}`}>
      <span>
        Produto <span className="text-destructive">*</span>
      </span>
      <span className="mt-1.5 flex h-11 items-center rounded-lg border border-primary bg-card px-3">
        <input
          value={aberto ? busca : value}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder='Digite para buscar ou pressione em "+" para cadastrar'
          onFocus={() => {
            window.clearTimeout(blurTimer.current)
            setBusca(value)
            setAberto(true)
          }}
          onClick={() => setAberto(true)}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setAberto(false), 120)
          }}
          onInput={(event) => atualizar(event.currentTarget.value)}
          onChange={(event) => atualizar(event.currentTarget.value)}
          className="min-w-0 flex-1 bg-transparent text-sm font-normal outline-none"
        />
        {(aberto ? busca : value) ? (
          <button
            type="button"
            aria-label="Limpar produto"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => atualizar('')}
            className="text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        ) : null}
        <ChevronDown className="ml-2 size-4 text-muted-foreground" />
        <button type="button" aria-label="Cadastrar produto" onMouseDown={(event) => event.preventDefault()} onClick={onNovo} className="ml-2 text-foreground">
          <Plus className="size-4" />
        </button>
      </span>
      {aberto ? (
        <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-64 overflow-auto rounded-lg bg-card shadow-lg ring-1 ring-black/10">
          <p className="bg-[#e7f6ec] px-3 py-2 text-sm font-semibold text-[#1a7a38]">
            {busca.trim() ? 'Produtos encontrados' : 'Recomendações de produtos'}
          </p>
          {sugestoes.length === 0 ? (
            <p className="px-3 py-3 text-sm font-normal text-muted-foreground">
              Nenhum produto encontrado para “{busca.trim()}”. Use + para cadastrar.
            </p>
          ) : (
            sugestoes.map((item) => (
              <button
                key={`${item.descricao}-${item.ncm}`}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  window.clearTimeout(blurTimer.current)
                  setBusca(item.descricao)
                  setAberto(false)
                  onEscolher(item)
                }}
                className="block w-full px-3 py-2 text-left hover:bg-[#e7f6ec]"
              >
                <span className="block text-sm font-semibold">{item.descricao}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  UNI: {item.unidade.toLowerCase()} - NCM: {ncmMascarado(item.ncm)}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}

function Stepper({ passo }: { passo: 1 | 2 }) {
  return (
    <div className="mt-5 flex items-start justify-center gap-3 text-xs font-bold">
      <span className="flex w-16 flex-col items-center gap-2 text-foreground">
        <span className="flex size-5 items-center justify-center">
          {passo === 2 ? <Check className="size-4 text-primary" /> : <span className="size-2.5 rounded-full bg-primary" />}
        </span>
        Produto
      </span>
      <span className={`mt-2 h-0.5 w-28 ${passo === 2 ? 'bg-primary' : 'bg-[#e4e6e4]'}`} />
      <span className={`flex w-16 flex-col items-center gap-2 ${passo === 2 ? 'text-foreground' : 'text-muted-foreground'}`}>
        <span className="flex size-5 items-center justify-center">
          <span className={`size-2.5 rounded-full ${passo === 2 ? 'bg-primary' : 'bg-[#d7dbd8]'}`} />
        </span>
        Tributação
      </span>
    </div>
  )
}

function NumberField({ label, value, onChange, required, prefix }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; prefix?: string }) {
  return (
    <label className="block text-sm font-semibold">
      {label} {required && <span className="text-destructive">*</span>}
      <span className="mt-1.5 flex h-11 items-center rounded-lg border border-[#e4e6e4] bg-card px-3">
        {prefix && <span className="mr-1 text-sm font-normal text-muted-foreground">{prefix}</span>}
        <input value={value} onChange={(event) => onChange(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm font-normal outline-none" />
      </span>
    </label>
  )
}

function SelectField({
  label,
  value,
  onChange,
  options,
  required,
  accent,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
  required?: boolean
  accent?: boolean
}) {
  return (
    <label className="block text-sm font-semibold">
      <span className={accent ? 'text-primary' : undefined}>
        {label} {required && <span className="text-destructive">*</span>}
      </span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] bg-[#f4f5f4] px-3 text-sm font-normal text-foreground">
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-3 text-sm font-semibold">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-6 w-11 rounded-full ${checked ? 'bg-primary' : 'bg-[#d7dbd8]'}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-transform ${checked ? 'left-5' : 'left-0.5'}`} />
      </button>
      {label}
    </label>
  )
}
