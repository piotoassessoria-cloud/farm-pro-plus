'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Download, FileText, Loader2, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  clientes,
  formatCurrency,
  nomeCadastro,
  produtores,
  type ClienteCadastro,
  type NotaFiscalEmitida,
  type ProdutorCadastro,
} from '@/components/nota-fiscal/types'
import { formatDataBr } from '@/lib/plantio'
import { mensagemErroResposta } from '@/lib/api-cliente'

export default function HistoricoPage() {
  const [notas, setNotas] = useState<NotaFiscalEmitida[]>([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [clientesCadastrados, setClientesCadastrados] = useState<ClienteCadastro[]>([])
  const [produtoresCadastrados, setProdutoresCadastrados] = useState<ProdutorCadastro[]>([])

  const carregarNotas = useCallback(async () => {
    setCarregando(true)
    try {
      const [resNotas, resClientes, resProdutores] = await Promise.all([
        fetch('/api/notas', { cache: 'no-store' }),
        fetch('/api/cadastros/clientes', { cache: 'no-store' }),
        fetch('/api/cadastros/produtores', { cache: 'no-store' }),
      ])
      if (!resNotas.ok) throw new Error(await mensagemErroResposta(resNotas, 'Falha ao carregar notas.'))
      if (!resClientes.ok) {
        throw new Error(await mensagemErroResposta(resClientes, 'Falha ao carregar clientes.'))
      }
      if (!resProdutores.ok) {
        throw new Error(await mensagemErroResposta(resProdutores, 'Falha ao carregar produtores.'))
      }
      const lista = (await resNotas.json()) as Array<
        NotaFiscalEmitida & { origemNota?: string }
      >
      const emitidas = (Array.isArray(lista) ? lista : []).filter(
        (nota) => String(nota.origemNota || 'EMITIDA') !== 'RECEBIDA_CONTRA',
      )
      setNotas(emitidas)
      const clientesJson = (await resClientes.json()) as ClienteCadastro[] | { itens?: ClienteCadastro[] }
      const produtoresJson = (await resProdutores.json()) as
        | ProdutorCadastro[]
        | { itens?: ProdutorCadastro[] }
      setClientesCadastrados(Array.isArray(clientesJson) ? clientesJson : clientesJson.itens || [])
      setProdutoresCadastrados(
        Array.isArray(produtoresJson) ? produtoresJson : produtoresJson.itens || [],
      )
    } catch {
      setNotas([])
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregarNotas()
  }, [carregarNotas])

  const notasFiltradas = notas.filter((nota) => {
    const termo = busca.toLowerCase()
    const nomeCliente = nomeCadastro(nota.clienteId, clientesCadastrados, clientes)
    const nomeProdutor = nomeCadastro(nota.produtorId, produtoresCadastrados, produtores)

    return (
      nota.numeroNota.toString().includes(termo) ||
      nota.chaveAcesso.toLowerCase().includes(termo) ||
      nomeCliente.toLowerCase().includes(termo) ||
      nomeProdutor.toLowerCase().includes(termo)
    )
  })

  function baixarXml(nota: NotaFiscalEmitida) {
    const xmlContent =
      nota.xmlAutorizado ||
      `<?xml version="1.0" encoding="UTF-8"?><NFe><infNFe Id="NFe${nota.chaveAcesso}"><ide><nNF>${nota.numeroNota}</nNF><dhEmi>${nota.dataEmissao}</dhEmi></ide><total><vNF>${nota.total}</vNF></total></infNFe></NFe>`
    const blob = new Blob([xmlContent], { type: 'application/xml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `NFe-${nota.numeroNota}.xml`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-dvh bg-[#f4f6f5] sm:bg-background">
      <main className="mx-auto flex w-full max-w-none flex-col gap-4 px-3 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-6 sm:px-3 sm:py-8 md:px-4 md:py-10">
        <div className="flex flex-col gap-2">
          <nav aria-label="Breadcrumb" className="hidden sm:block">
            <ol className="flex items-center gap-1 text-sm text-muted-foreground">
              <li>Notas fiscais</li>
              <li aria-hidden="true">
                <ChevronRight className="size-3.5" />
              </li>
              <li className="font-medium text-foreground" aria-current="page">
                Histórico
              </li>
            </ol>
          </nav>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-balance text-[#1d201f] sm:text-2xl md:text-3xl">
                Histórico de Notas Emitidas
              </h1>
              <p className="text-muted-foreground text-pretty">
                Consulte as NF-e do SQLite local e descarregue os arquivos XML gerados.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => void carregarNotas()}
              className="w-fit gap-2"
              disabled={carregando}
            >
              {carregando ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Atualizar
            </Button>
          </div>
        </div>

        <Card className="shadow-sm ring-1 ring-foreground/5">
          <CardHeader className="border-b px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Pesquisar por número, cliente, produtor ou chave de acesso..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {carregando ? (
              <div className="flex items-center justify-center gap-2 p-12 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
                Carregando histórico…
              </div>
            ) : notasFiltradas.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 text-center">
                <FileText className="mb-3 size-10 text-muted-foreground/50" />
                <p className="font-medium text-foreground">Nenhuma nota fiscal encontrada</p>
                <p className="text-sm text-muted-foreground">
                  {notas.length === 0
                    ? 'Emita a sua primeira nota na página /emitir para alimentar este histórico.'
                    : 'Nenhum resultado corresponde à sua pesquisa.'}
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Número / Série</TableHead>
                    <TableHead>Data de Emissão</TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Valor Total</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {notasFiltradas.map((nota) => {
                    const nomeCliente = nomeCadastro(nota.clienteId, clientesCadastrados, clientes)

                    return (
                      <TableRow key={nota.id}>
                        <TableCell className="font-medium">
                          <div>Nº {nota.numeroNota}</div>
                          <div className="text-xs text-muted-foreground">Série {nota.serie}</div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDataBr(nota.dataEmissao)}
                        </TableCell>
                        <TableCell className="font-medium">{nomeCliente}</TableCell>
                        <TableCell className="font-semibold tabular-nums">
                          {formatCurrency(nota.total)}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${nota.status === 'RASCUNHO' ? 'bg-[#e7e9e8] text-[#5b625f]' : 'border border-emerald-500/20 bg-emerald-500/10 text-emerald-400'}`}
                          >
                            {nota.status === 'RASCUNHO'
                              ? 'Não enviada'
                              : nota.status === 'AUTORIZADA'
                                ? (nota.cartasCorrecao?.length || 0) > 0
                                  ? 'Autorizada/CC'
                                  : 'Autorizada'
                                : nota.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => baixarXml(nota)}
                            title="Descarregar ficheiro XML"
                            className="gap-1.5"
                          >
                            <Download className="size-3.5" />
                            XML
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
