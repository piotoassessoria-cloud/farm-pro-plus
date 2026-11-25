'use client'

import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { MEIOS_PAGAMENTO, MODALIDADES_FRETE, OBSERVACOES_FISCAIS_PADRAO, opcoesAcervo } from '@/lib/acervo-agricola'
import { textoFunrural } from '@/lib/funrural'
import { FieldSelect } from './field-select'
import { formatCurrency, type Option } from './types'

const modalidadesFrete: Option[] = opcoesAcervo(MODALIDADES_FRETE)
const meiosPagamento: Option[] = opcoesAcervo(MEIOS_PAGAMENTO)

export type TransporteNota = {
  frete: string
  placa: string
  ufPlaca: string
  volumes: string
  especie: string
  pesoBruto: string
  pesoLiquido: string
  complementares: string
  pagamento: string
}


const condicoesPagamento: Option[] = [
  { value: 'avista', label: 'À vista' },
  { value: 'aprazo', label: 'A prazo' },
]

export function AdditionalInfoDialog({
  totalNota,
  value,
  onChange,
}: {
  totalNota: number
  value: TransporteNota
  onChange: (info: TransporteNota) => void
}) {
  const [saida, setSaida] = useState(false)
  const [frasesAbertas, setFrasesAbertas] = useState(false)
  const [condicao, setCondicao] = useState<string | null>('avista')

  function atualizar(patch: Partial<TransporteNota>) {
    const proximo = { ...value, ...patch }
    // Sem ocorrência de transporte: limpa placa/UF para não gerar <transporta>/<veicTransp>
    if (proximo.frete === '9') {
      proximo.placa = ''
      proximo.ufPlaca = ''
    }
    onChange(proximo)
  }

  const semOcorrencia = value.frete === '9'

  return (
    <Dialog>
      <DialogTrigger render={<Button variant="secondary" />}>
        <Plus />
        Informações adicionais
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Adicionar informações</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="complementares" className="mt-4 gap-0">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-2 rounded-none bg-transparent p-0">
            <TabsTrigger value="complementares" className="h-auto rounded-t-md border-t-2 border-transparent bg-secondary px-2 py-3 text-center text-xs font-bold whitespace-normal text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-card data-[state=active]:text-primary">
              Informações complementares
            </TabsTrigger>
            <TabsTrigger value="transporte" className="h-auto rounded-t-md border-t-2 border-transparent bg-secondary px-2 py-3 text-center text-xs font-bold whitespace-normal text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-card data-[state=active]:text-primary">
              Transporte e volumes transportados
            </TabsTrigger>
            <TabsTrigger value="pagamento" className="h-auto rounded-t-md border-t-2 border-transparent bg-secondary px-2 py-3 text-center text-xs font-bold text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-card data-[state=active]:text-primary">
              Pagamento
            </TabsTrigger>
          </TabsList>

          <TabsContent value="complementares" className="flex flex-col gap-3 border-t border-[#f0f2f1] pt-4">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="info-complementares">Informações complementares</Label>
              <button type="button" className="text-sm font-bold text-[#1a8f40] hover:underline" onClick={() => setFrasesAbertas((atual) => !atual)}>
                Inserir frase padrão
              </button>
            </div>
            {frasesAbertas && (
              <ul className="max-h-40 overflow-auto rounded-lg border border-[#e4e6e4]">
                {OBSERVACOES_FISCAIS_PADRAO.map((frase) => (
                  <li key={frase}>
                    <button
                      type="button"
                      className="block w-full px-3 py-2 text-left text-sm hover:bg-[#f4f5f4]"
                      onClick={() => {
                        atualizar({
                          complementares: value.complementares.includes(frase)
                            ? value.complementares
                            : `${value.complementares}${value.complementares.trim() ? ' ' : ''}${frase}`.trim(),
                        })
                        setFrasesAbertas(false)
                      }}
                    >
                      {frase}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Textarea
              id="info-complementares"
              rows={5}
              className="min-h-28 resize-none"
              value={value.complementares}
              onChange={(e) => atualizar({ complementares: e.target.value })}
            />
            <div className="flex gap-3 rounded-lg bg-[#f4f5f4] px-3 py-3 text-sm text-[#3c4240]">
              <Pencil className="mt-0.5 size-4 shrink-0" />
              <p>
                {textoFunrural(totalNota)}
              </p>
            </div>
            <label className="flex items-center gap-3 text-sm font-semibold">
              <button type="button" role="switch" aria-checked={saida} onClick={() => setSaida((atual) => !atual)} className={`relative h-6 w-11 rounded-full ${saida ? 'bg-primary' : 'bg-[#d7dbd8]'}`}>
                <span className={`absolute top-0.5 size-5 rounded-full bg-white ${saida ? 'left-5' : 'left-0.5'}`} />
              </button>
              Informar data e hora de saída
            </label>
          </TabsContent>

          <TabsContent value="transporte" className="grid gap-4 border-t border-[#f0f2f1] pt-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FieldSelect
                id="modalidade-frete"
                label="Responsável pela contratação do transporte"
                placeholder="Selecione"
                options={modalidadesFrete}
                value={value.frete}
                onChange={(frete) => atualizar({ frete: frete ?? '9' })}
                required
              />
              {semOcorrencia ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Sem ocorrência de transporte: a NF-e não inclui transportador nem placa. Volumes e
                  pesos podem ser informados só para o DANFE.
                </p>
              ) : null}
            </div>
            {!semOcorrencia ? (
              <>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="placa">Placa do veículo</Label>
                  <Input
                    id="placa"
                    value={value.placa}
                    onChange={(e) => atualizar({ placa: e.target.value.toUpperCase() })}
                    placeholder="ABC1D23"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="uf-placa">UF da placa</Label>
                  <Input
                    id="uf-placa"
                    value={value.ufPlaca}
                    maxLength={2}
                    onChange={(e) => atualizar({ ufPlaca: e.target.value.toUpperCase() })}
                    placeholder="PR"
                  />
                </div>
              </>
            ) : null}
            <NumberField id="volumes" label="Quantidade dos produtos transportados" value={value.volumes} onChange={(volumes) => atualizar({ volumes })} placeholder="0" />
            <div className="flex flex-col gap-2">
              <Label htmlFor="especie">Espécie dos produtos transportados</Label>
              <Input id="especie" value={value.especie} onChange={(e) => atualizar({ especie: e.target.value })} placeholder="GRANEL" />
            </div>
            <NumberField id="peso-bruto" label="Peso bruto (kg)" value={value.pesoBruto} onChange={(pesoBruto) => atualizar({ pesoBruto })} />
            <NumberField id="peso-liquido" label="Peso líquido (kg)" value={value.pesoLiquido} onChange={(pesoLiquido) => atualizar({ pesoLiquido })} />
          </TabsContent>

          <TabsContent value="pagamento" className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FieldSelect
                id="forma-pagamento"
                label="Meio de pagamento"
                placeholder="Selecione o meio"
                options={meiosPagamento}
                value={value.pagamento}
                onChange={(pagamento) => atualizar({ pagamento: pagamento ?? '99' })}
              />
              <FieldSelect
                id="condicao-pagamento"
                label="Condição"
                placeholder="Selecione"
                options={condicoesPagamento}
                value={condicao}
                onChange={setCondicao}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg bg-muted px-4 py-3">
              <span className="text-sm text-muted-foreground">Valor a receber</span>
              <span className="font-semibold tabular-nums">{formatCurrency(totalNota)}</span>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Cancelar</DialogClose>
          <DialogClose render={<Button />}>Salvar</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function NumberField({
  id,
  label,
  value,
  onChange,
  placeholder = '0,000',
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        className="h-10 tabular-nums"
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
