'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { naturezasRecomendadas, TIPOS_NOTA_FISCAL, TIPOS_OPERACAO, type CfopAcervo } from '@/lib/acervo-agricola'
import { carregarConfiguracoes } from '@/lib/configuracoes-client'
import { carregarNaturezasApi } from '@/lib/naturezas'
import { lerContigencia, tpEmisDoModo } from '@/lib/contigencia'
import { alinharCadastroCache } from '@/lib/dados-locais'
import { montarChaveAcesso, type DanfeParte } from '@/lib/danfe-pdf'
import { documentoFiscalValido, serieDoEmitente } from '@/lib/nfe/chave'
import { cfopDevolucao, operacaoDevolucao } from '@/lib/nfe/devolucao'
import { totalItemFiscal } from '@/lib/nfe/valores-comerciais'
import { completarTransporte } from '@/lib/nfe/transporte'
import { lerNotaContraPorChaveApi } from '@/lib/notas-contra'
import { lerDadosXmlNfe } from '@/lib/nfe/xml-nfe-leitura'
import { digitosIe, opcoesIeNota } from '@/lib/ie-emitente'
import { reservarNumeroNfe } from '@/lib/numeracao'
import { dispararEmailAutomaticoPosAutorizacao } from './email-automatico-pos-autorizacao'
import { pdfDaNota } from './pdf-da-nota'
import {
  gravarAvisoPosTransmissao,
  gravarNota,
  lerNotasEmitidas,
  mensagemSefaz,
  prepararNota,
  transmitirNotaComRetryDuplicidade,
} from './transmitir'
import type { TransporteNota } from './additional-info-dialog'
import {
  CAD_CLIENTES_KEY,
  CAD_PRODUTORES_KEY,
  CAD_PROPRIEDADES_KEY,
  clientesIniciais,
  clientesParaOpcoes,
  loadCadastro,
  saveCadastro,
  produtoresIniciais,
  produtoresParaOpcoes,
  propriedadesIniciais,
  propriedadesParaOpcoes,
  type ClienteCadastro,
  type NotaFiscalEmitida,
  type Produto,
  type ProdutorCadastro,
  type PropriedadeCadastro,
  type SelectOption,
  type StatusNota,
} from './types'

export const tiposNotaOpcoes = TIPOS_NOTA_FISCAL.map((item) => ({ value: item.codigo, label: item.descricao }))
export const tiposOperacaoOpcoes = TIPOS_OPERACAO.map((item) => ({ value: item.codigo, label: item.descricao }))

function listaDeApi<T>(json: unknown): T[] {
  if (Array.isArray(json)) return json as T[]
  if (json && typeof json === 'object') {
    const obj = json as { itens?: unknown; produtores?: unknown; clientes?: unknown }
    if (Array.isArray(obj.itens)) return obj.itens as T[]
    if (Array.isArray(obj.produtores)) return obj.produtores as T[]
    if (Array.isArray(obj.clientes)) return obj.clientes as T[]
  }
  return []
}

const transporteVazio: TransporteNota = {
  frete: '9',
  placa: '',
  ufPlaca: '',
  volumes: '',
  especie: '',
  pesoBruto: '',
  pesoLiquido: '',
  complementares: '',
  pagamento: '99',
}

export function useEmissaoNota() {
  const router = useRouter()
  const [propriedade, setPropriedade] = useState<string | null>(null)
  const [produtor, setProdutor] = useState<string | null>(null)
  const [ieNota, setIeNota] = useState<string | null>(null)
  const [tipoNota, setTipoNota] = useState('venda')
  const [operacao, setOperacao] = useState('saida')
  const [natureza, setNatureza] = useState<string | null>('5101')
  const [destinoPropriedade, setDestinoPropriedade] = useState<string | null>(null)
  const [transferenciaAberta, setTransferenciaAberta] = useState(false)
  const [cliente, setCliente] = useState<string | null>(null)
  const [opcoesPropriedades, setOpcoesPropriedades] = useState<SelectOption[]>([])
  const [opcoesProdutores, setOpcoesProdutores] = useState<SelectOption[]>([])
  const [opcoesClientes, setOpcoesClientes] = useState<SelectOption[]>([])
  const [opcoesNaturezas, setOpcoesNaturezas] = useState<CfopAcervo[]>(naturezasRecomendadas('venda', 'saida'))
  const [cadPropriedades, setCadPropriedades] = useState<PropriedadeCadastro[]>(propriedadesIniciais)
  const [cadProdutores, setCadProdutores] = useState<ProdutorCadastro[]>(produtoresIniciais)
  const [cadClientes, setCadClientes] = useState<ClienteCadastro[]>(clientesIniciais)
  const [produtos, setProdutos] = useState<Produto[]>([])
  const [desconto, setDesconto] = useState(0)
  const [transporteNota, setTransporteNota] = useState<TransporteNota>(transporteVazio)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [clienteRapidoAberto, setClienteRapidoAberto] = useState(false)
  const [editing, setEditing] = useState<Produto | null>(null)
  const [menuAberto, setMenuAberto] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [emitindo, setEmitindo] = useState(false)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [erroEmissao, setErroEmissao] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ url: string; nota: NotaFiscalEmitida } | null>(null)
  const [notaBase, setNotaBase] = useState<Pick<NotaFiscalEmitida, 'id' | 'numeroNota' | 'serie' | 'chaveAcesso' | 'dataEmissao'> | null>(null)
  const [origemDevolucao, setOrigemDevolucao] = useState<{ chave: string; serie: number; numero: number } | null>(null)
  const [origemComplemento, setOrigemComplemento] = useState<string | null>(null)
  const [notaClonada, setNotaClonada] = useState<{ serie: number; numero: number } | null>(null)
  const [notasRecentes, setNotasRecentes] = useState<NotaFiscalEmitida[]>([])
  const parametros = useSearchParams()
  const notaId = parametros.get('id')
  const devolucaoId = parametros.get('devolucao')
  const devolucaoContra = parametros.get('devolucaoContra')
  const contranotaChave = parametros.get('contranota')
  const clonarId = parametros.get('clonar')

  useEffect(() => {
    let vivo = true
    async function carregarCadastrosDaConta() {
      try {
        const [propsRes, prodRes, cliRes] = await Promise.all([
          fetch('/api/cadastros/propriedades', { cache: 'no-store' }),
          fetch('/api/cadastros/produtores', { cache: 'no-store' }),
          fetch('/api/cadastros/clientes', { cache: 'no-store' }),
        ])
        const [propsJson, prodJson, cliJson] = await Promise.all([
          propsRes.json().catch(() => []),
          prodRes.json().catch(() => []),
          cliRes.json().catch(() => []),
        ])
        if (!vivo) return
        const propsTodos = listaDeApi<PropriedadeCadastro>(propsJson).filter((item) => item?.id)
        const prodsTodos = listaDeApi<ProdutorCadastro>(prodJson).filter((item) => item?.id)
        const clisTodos = listaDeApi<ClienteCadastro>(cliJson).filter((item) => item?.id)
        // Mantém loadCadastro/prepararNota alinhados ao GET (sem PUT filtrado).
        if (propsTodos.length) alinharCadastroCache(CAD_PROPRIEDADES_KEY, propsTodos)
        if (prodsTodos.length) alinharCadastroCache(CAD_PRODUTORES_KEY, prodsTodos)
        if (clisTodos.length) alinharCadastroCache(CAD_CLIENTES_KEY, clisTodos)
        const props = propsTodos
          .filter((item) => item.ativo !== false)
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }))
        const prods = prodsTodos.filter((item) => item.ativo !== false)
        const clis = clisTodos.filter((item) => item.ativo !== false)
        setCadPropriedades(props)
        setOpcoesPropriedades(propriedadesParaOpcoes(props))
        if (prods.length) {
          setCadProdutores(prods)
          setOpcoesProdutores(produtoresParaOpcoes(prods))
        }
        if (clis.length) {
          setCadClientes(clis)
          setOpcoesClientes(clientesParaOpcoes(clis))
        }
      } catch {
        // mantém o que já veio do cache
      }
    }
    void carregarCadastrosDaConta()
    window.addEventListener('farmpro:notas-atualizadas', carregarCadastrosDaConta)
    window.addEventListener('farmpro:conta-ativa', carregarCadastrosDaConta)
    return () => {
      vivo = false
      window.removeEventListener('farmpro:notas-atualizadas', carregarCadastrosDaConta)
      window.removeEventListener('farmpro:conta-ativa', carregarCadastrosDaConta)
    }
  }, [])

  useEffect(() => {
    const itensPropriedades = loadCadastro(CAD_PROPRIEDADES_KEY, propriedadesIniciais)
    const opcoesPropriedadesLocal = propriedadesParaOpcoes(itensPropriedades)
    const itensProdutores = loadCadastro(CAD_PRODUTORES_KEY, produtoresIniciais)
    const opcoesProdutoresLocal = produtoresParaOpcoes(itensProdutores)
    let clientes = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
    setCadPropriedades(itensPropriedades)
    setOpcoesPropriedades(opcoesPropriedadesLocal)
    setCadProdutores(itensProdutores)
    setOpcoesProdutores(opcoesProdutoresLocal)
    setCadClientes(clientes)
    setOpcoesClientes(clientesParaOpcoes(clientes))
    void carregarConfiguracoes().catch(() => null)
    void carregarNaturezasApi()
      .then((lista) => {
        const cadastradas: CfopAcervo[] = lista
          .filter((n) => n.situacao !== 'inativa')
          .map((n) => ({
            codigo: n.cfop,
            descricao: n.descricao,
            tipo:
              n.cfop.startsWith('5') || n.cfop.startsWith('6') || n.cfop.startsWith('7')
                ? ('Saída' as const)
                : ('Entrada' as const),
          }))
        const base = naturezasRecomendadas('venda', 'saida')
        const vistos = new Set(cadastradas.map((c) => c.codigo))
        setOpcoesNaturezas([...cadastradas, ...base.filter((b) => !vistos.has(b.codigo))])
      })
      .catch(() => null)
    const salvas = lerNotasEmitidas()
    setNotasRecentes(
      [...salvas]
        .sort((a, b) => new Date(b.dataEmissao).getTime() - new Date(a.dataEmissao).getTime())
        .slice(0, 20),
    )

    if ((devolucaoContra || contranotaChave) && !notaId) {
      const chave = (devolucaoContra || contranotaChave || '').replace(/\D/g, '')
      void (async () => {
        const contra = await lerNotaContraPorChaveApi(chave)
        if (!contra?.payloadXml || chave.length !== 44) {
          setAviso({ tipo: 'erro', texto: 'A SEFAZ enviou só o resumo desta nota. O XML completo ainda não veio na distribuição.' })
          return
        }
        if (contra.cancelada) {
          setAviso({ tipo: 'erro', texto: 'Nota cancelada não pode ser usada nesta emissão.' })
          return
        }
        const xml = lerDadosXmlNfe(contra.payloadXml)
        if (!xml || xml.produtosCadastro.length === 0) {
          setAviso({ tipo: 'erro', texto: 'Não consegui ler os produtos do XML desta nota.' })
          return
        }
        const produtorId = contra.produtorId || contra.produtor?.id || ''
        const produtorOrigem = itensProdutores.find((item) => item.id === produtorId)
        const propriedadeOrigem = itensPropriedades.find((item) => item.ativo !== false) || itensPropriedades[0]
        if (!produtorOrigem || !propriedadeOrigem) {
          setAviso({ tipo: 'erro', texto: 'Cadastre o produtor e a propriedade antes de emitir a partir desta nota.' })
          return
        }
        const clienteId = garantirClienteDoEmitente(clientes, {
          nome: xml.emitente.nome || contra.nomeEmitente,
          documento: xml.emitente.documento || contra.cnpjEmitente,
          inscricaoEstadual: xml.emitente.inscricaoEstadual || contra.ieEmitente,
          municipioUf: [xml.emitente.municipio, xml.emitente.uf].filter(Boolean).join('/'),
          endereco: [xml.emitente.endereco, xml.emitente.bairro].filter(Boolean).join(' — '),
        })
        clientes = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
        setCadClientes(clientes)
        setOpcoesClientes(clientesParaOpcoes(clientes))
        const ufEmit = (produtorOrigem.uf || separarLocal(propriedadeOrigem.municipioUf || '').uf).toUpperCase()
        const ufDest = (xml.emitente.uf || separarLocal([xml.emitente.municipio, xml.emitente.uf].filter(Boolean).join('/')).uf).toUpperCase()
        const mesmaUf = ufEmit && ufDest ? ufEmit === ufDest : true
        const cfopOrigem = xml.produtos[0]?.cfop || ''

        if (devolucaoContra) {
          const cfop = cfopDevolucao(cfopOrigem, mesmaUf)
          const direcao = operacaoDevolucao(cfop)
          const lista = naturezasRecomendadas('devolucao', direcao)
          setOpcoesNaturezas(lista.some((item) => item.codigo === cfop) ? lista : [{ codigo: cfop, descricao: cfop, tipo: direcao === 'entrada' ? 'Entrada' : 'Saída' }, ...lista])
          setPropriedade(propriedadeOrigem.id)
          setProdutor(produtorId)
          setIeNota(contra.ieDestinatario || null)
          setTipoNota('devolucao')
          setOperacao(direcao)
          setDestinoPropriedade(null)
          setNatureza(cfop)
          setCliente(clienteId)
          setProdutos(xml.produtosCadastro.map((item) => ({ ...item, id: crypto.randomUUID(), cfop })))
          setDesconto(xml.desconto)
          setTransporteNota({
            frete: xml.frete || '9',
            placa: xml.placa || '',
            ufPlaca: xml.ufPlaca || '',
            volumes: xml.volumes || '',
            especie: xml.especie || '',
            pesoBruto: xml.pesoBruto || '',
            pesoLiquido: xml.pesoLiquido || '',
            complementares: `Devolucao da NF-e ${xml.serie}/${xml.numero} emitida por ${xml.emitente.nome}.`,
            pagamento: '90',
          })
          setNotaBase(null)
          setOrigemDevolucao({ chave, serie: xml.serie, numero: xml.numero })
          setOrigemComplemento(null)
          setNotaClonada(null)
          setAviso(null)
          return
        }

        const cfop = cfopEntradaCompra(cfopOrigem, mesmaUf)
        const lista = naturezasRecomendadas('compra', 'entrada')
        setOpcoesNaturezas(lista.some((item) => item.codigo === cfop) ? lista : [{ codigo: cfop, descricao: cfop, tipo: 'Entrada' }, ...lista])
        setPropriedade(propriedadeOrigem.id)
        setProdutor(produtorId)
        setIeNota(contra.ieDestinatario || null)
        setTipoNota('compra')
        setOperacao('entrada')
        setDestinoPropriedade(null)
        setNatureza(cfop)
        setCliente(clienteId)
        setProdutos(xml.produtosCadastro.map((item) => ({ ...item, id: crypto.randomUUID(), cfop })))
        setDesconto(xml.desconto)
        setTransporteNota({
          frete: xml.frete || '9',
          placa: xml.placa || '',
          ufPlaca: xml.ufPlaca || '',
          volumes: xml.volumes || '',
          especie: xml.especie || '',
          pesoBruto: xml.pesoBruto || '',
          pesoLiquido: xml.pesoLiquido || '',
          complementares: `Contranota da NF-e ${xml.serie}/${xml.numero} emitida por ${xml.emitente.nome}. Chave ${chave}.`,
          pagamento: '90',
        })
        setNotaBase(null)
        setOrigemDevolucao(null)
        setOrigemComplemento(chave)
        setNotaClonada(null)
        setAviso(null)
      })()
      return
    }

    if (devolucaoId && !notaId) {
      const origem = salvas.find((item) => item.id === devolucaoId)
      const chave = origem?.chaveAcesso.replace(/\D/g, '') || ''
      if (!origem || origem.status !== 'AUTORIZADA' || !origem.protocolo || chave.length !== 44) {
        setAviso({ tipo: 'erro', texto: 'Só uma nota autorizada pela SEFAZ pode ser devolvida.' })
        return
      }
      const produtorOrigem = itensProdutores.find((item) => item.id === origem.produtorId)
      const propriedadeOrigem = itensPropriedades.find((item) => item.id === origem.propriedadeId)
      const clienteOrigem = clientes.find((item) => item.id === origem.clienteId)
      const ufEmit = (produtorOrigem?.uf || separarLocal(propriedadeOrigem?.municipioUf || '').uf).toUpperCase()
      const ufDest = separarLocal(clienteOrigem?.municipioUf || '').uf.toUpperCase()
      const cfopInformado = origem.naturezaId.replace(/\D/g, '').length === 4 ? origem.naturezaId : (origem.produtos.find((item) => (item.cfop || '').replace(/\D/g, '').length === 4)?.cfop || origem.naturezaId)
      const mesmaUf = ufEmit && ufDest ? ufEmit === ufDest : !['2', '6'].includes(cfopInformado.replace(/\D/g, '')[0] || '')
      const cfop = cfopDevolucao(cfopInformado, mesmaUf)
      const direcao = operacaoDevolucao(cfop)
      const lista = naturezasRecomendadas('devolucao', direcao)
      setOpcoesNaturezas(lista.some((item) => item.codigo === cfop) ? lista : [{ codigo: cfop, descricao: cfop, tipo: direcao === 'entrada' ? 'Entrada' : 'Saída' }, ...lista])
      setPropriedade(origem.propriedadeId)
      setProdutor(origem.produtorId)
      setIeNota(origem.ieEmitente || null)
      setTipoNota('devolucao')
      setOperacao(direcao)
      setDestinoPropriedade(null)
      setNatureza(cfop)
      setCliente(origem.clienteId)
      setProdutos(origem.produtos.map((item) => ({ ...item, id: crypto.randomUUID(), cfop })))
      setDesconto(origem.desconto)
      setTransporteNota({
        frete: origem.frete || '9',
        placa: origem.placaVeiculo || '',
        ufPlaca: origem.ufPlaca || '',
        volumes: origem.volumes || '',
        especie: origem.especie || '',
        pesoBruto: origem.pesoBruto || '',
        pesoLiquido: origem.pesoLiquido || '',
        complementares: [`Devolucao da NF-e ${origem.serie}/${origem.numeroNota}.`, origem.observacoes || ''].filter(Boolean).join(' '),
        pagamento: '90',
      })
      setNotaBase(null)
      setOrigemDevolucao({ chave, serie: origem.serie, numero: origem.numeroNota })
      setOrigemComplemento(null)
      setNotaClonada(null)
      setAviso(null)
      return
    }
    if (clonarId && !notaId) {
      aplicarClone(salvas.find((item) => item.id === clonarId) || null)
      return
    }
    if (!notaId) {
      const lista = naturezasRecomendadas('venda', 'saida')
      setOpcoesNaturezas(lista)
      setPropriedade(opcoesPropriedadesLocal[0]?.value ?? null)
      setProdutor(opcoesProdutoresLocal[0]?.value ?? null)
      setIeNota(null)
      if (lista[0]) setNatureza(lista[0].codigo)
      setOrigemDevolucao(null)
      setOrigemComplemento(null)
      setNotaClonada(null)
      return
    }
    const nota = salvas.find((item) => item.id === notaId)
    if (!nota) return
    const documento = nota.tipoDocumento || (nota.tipo === 'entrada' ? 'compra' : 'venda')
    const direcao = nota.tipo === 'entrada' ? 'entrada' : 'saida'
    const lista = naturezasRecomendadas(documento, direcao)
    setOpcoesNaturezas(lista.some((item) => item.codigo === nota.naturezaId) ? lista : [{ codigo: nota.naturezaId, descricao: nota.naturezaId, tipo: direcao === 'entrada' ? 'Entrada' : 'Saída' }, ...lista])
    setPropriedade(nota.propriedadeId)
    setProdutor(nota.produtorId)
    setIeNota(nota.ieEmitente || null)
    setTipoNota(documento)
    setOperacao(direcao)
    setDestinoPropriedade(nota.destinoPropriedadeId || null)
    setNatureza(nota.naturezaId)
    setCliente(nota.clienteId)
    setProdutos(nota.produtos)
    setDesconto(nota.desconto)
    setTransporteNota({
      frete: nota.frete || '9',
      placa: nota.placaVeiculo || '',
      ufPlaca: nota.ufPlaca || '',
      volumes: nota.volumes || '',
      especie: nota.especie || '',
      pesoBruto: nota.pesoBruto || '',
      pesoLiquido: nota.pesoLiquido || '',
      complementares: nota.observacoes || '',
      pagamento: nota.pagamento || '99',
    })
    setNotaBase({
      id: nota.id,
      numeroNota: nota.numeroNota,
      serie: nota.serie,
      chaveAcesso: nota.chaveAcesso,
      dataEmissao: nota.dataEmissao,
    })
    const chaveOrigem = nota.chaveReferenciada?.replace(/\D/g, '') || ''
    const notaOrigem = chaveOrigem ? salvas.find((item) => item.chaveAcesso.replace(/\D/g, '') === chaveOrigem) : undefined
    setOrigemDevolucao(nota.finalidade === 'devolucao' && chaveOrigem.length === 44 ? { chave: chaveOrigem, serie: notaOrigem?.serie || 0, numero: notaOrigem?.numeroNota || 0 } : null)
    setOrigemComplemento(nota.finalidade === 'complementar' && chaveOrigem.length === 44 ? chaveOrigem : null)
    setNotaClonada(null)
  }, [notaId, devolucaoId, devolucaoContra, contranotaChave, clonarId])

  useEffect(() => {
    setTransporteNota((atual) => {
      const proximo = completarTransporte({ ...atual, produtos })
      if (
        atual.pesoBruto === proximo.pesoBruto
        && atual.pesoLiquido === proximo.pesoLiquido
        && atual.volumes === proximo.volumes
        && atual.especie === proximo.especie
        && atual.frete === proximo.frete
        && atual.placa === proximo.placa
        && atual.ufPlaca === proximo.ufPlaca
      ) {
        return atual
      }
      return {
        ...atual,
        frete: proximo.frete,
        placa: proximo.placa,
        ufPlaca: proximo.ufPlaca,
        volumes: proximo.volumes,
        especie: proximo.especie,
        pesoBruto: proximo.pesoBruto,
        pesoLiquido: proximo.pesoLiquido,
      }
    })
  }, [produtos])

  useEffect(() => {
    if (!menuAberto) return
    function fechar(event: MouseEvent) {
      const alvo = event.target as HTMLElement
      if (alvo.closest('[data-menu-nota]')) return
      setMenuAberto(false)
    }
    function tecla(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuAberto(false)
    }
    document.addEventListener('mousedown', fechar)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('mousedown', fechar)
      document.removeEventListener('keydown', tecla)
    }
  }, [menuAberto])

  useEffect(() => {
    if (!produtor) return
    const pessoa = cadProdutores.find((item) => item.id === produtor)
    const lugar = cadPropriedades.find((item) => item.id === propriedade)
    const opcoes = opcoesIeNota(pessoa, lugar)
    setIeNota(() => {
      const ieProp = (lugar?.inscricaoEstadual || '').trim()
      if (ieProp) return ieProp
      return opcoes[0]?.ie || null
    })
  }, [produtor, propriedade, cadProdutores, cadPropriedades])

  // Transferência: destinatário = próprio emitente na IE de destino.
  useEffect(() => {
    if (tipoNota !== 'transferencia' || !destinoPropriedade || !produtor) return
    const emitente = cadProdutores.find((item) => item.id === produtor)
    const destino = cadPropriedades.find((item) => item.id === destinoPropriedade)
    if (!emitente || !destino) return
    const clienteId = garantirDestinatarioTransferencia({
      produtor: emitente,
      destino,
      clientes: cadClientes,
    })
    if (cliente === clienteId) return
    const atualizados = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
    setCadClientes(atualizados)
    setOpcoesClientes(clientesParaOpcoes(atualizados))
    setCliente(clienteId)
  }, [tipoNota, destinoPropriedade, produtor, cadProdutores, cadPropriedades, cadClientes, cliente])

  function aplicarClone(origem: NotaFiscalEmitida | null) {
    if (!origem) {
      setAviso({ tipo: 'erro', texto: 'Não encontrei a nota para clonar.' })
      return
    }
    const documento = origem.tipoDocumento || (origem.tipo === 'entrada' ? 'compra' : 'venda')
    const tipoClone = documento === 'devolucao' || origem.finalidade === 'complementar' ? (origem.tipo === 'entrada' ? 'compra' : 'venda') : documento
    const direcao = origem.tipo === 'entrada' ? 'entrada' : 'saida'
    const lista = naturezasRecomendadas(tipoClone, direcao)
    setOpcoesNaturezas(lista.some((item) => item.codigo === origem.naturezaId) ? lista : [{ codigo: origem.naturezaId, descricao: origem.naturezaId, tipo: direcao === 'entrada' ? 'Entrada' : 'Saída' }, ...lista])
    setPropriedade(origem.propriedadeId)
    setProdutor(origem.produtorId)
    setIeNota(origem.ieEmitente || null)
    setTipoNota(tipoClone)
    setOperacao(direcao)
    setDestinoPropriedade(origem.destinoPropriedadeId || null)
    setNatureza(origem.naturezaId)
    setCliente(origem.clienteId)
    setProdutos(origem.produtos.map((item) => ({ ...item, id: crypto.randomUUID() })))
    setDesconto(origem.desconto)
    setTransporteNota({
      frete: origem.frete || '9',
      placa: origem.placaVeiculo || '',
      ufPlaca: origem.ufPlaca || '',
      volumes: origem.volumes || '',
      especie: origem.especie || '',
      pesoBruto: origem.pesoBruto || '',
      pesoLiquido: origem.pesoLiquido || '',
      complementares: origem.finalidade === 'complementar' || origem.finalidade === 'devolucao' ? '' : (origem.observacoes || ''),
      pagamento: origem.pagamento || '99',
    })
    setNotaBase(null)
    setOrigemDevolucao(null)
    setOrigemComplemento(null)
    setNotaClonada({ serie: origem.serie, numero: origem.numeroNota })
    setAviso(null)
  }

  function iniciarNotaEmBranco() {
    const lista = naturezasRecomendadas('venda', 'saida')
    setOpcoesNaturezas(lista)
    setPropriedade(opcoesPropriedades[0]?.value ?? null)
    setProdutor(opcoesProdutores[0]?.value ?? null)
    setIeNota(null)
    setTipoNota('venda')
    setOperacao('saida')
    setDestinoPropriedade(null)
    setNatureza(lista[0]?.codigo ?? '5101')
    setCliente(null)
    setProdutos([])
    setDesconto(0)
    setTransporteNota(transporteVazio)
    setNotaBase(null)
    setOrigemDevolucao(null)
    setOrigemComplemento(null)
    setNotaClonada(null)
    setAviso(null)
  }

  const subtotal = produtos.reduce((acc, item) => acc + totalItemFiscal(item.quantidade, item.valorUnitario), 0)
  const descontoAplicado = Math.min(desconto, subtotal)
  const total = subtotal - descontoAplicado
  const canSubmit = Boolean(propriedade && produtor && operacao && natureza && cliente && (tipoNota !== 'transferencia' || destinoPropriedade)) && produtos.length > 0 && !isSubmitting
  const canAvancarDados = Boolean(propriedade && produtor && operacao && natureza && cliente && (tipoNota !== 'transferencia' || destinoPropriedade))

  function escolherDocumento(valor: string) {
    const padrao = TIPOS_NOTA_FISCAL.find((item) => item.codigo === valor)?.operacao ?? 'saida'
    setTipoNota(valor)
    setOperacao(padrao)
    const lista = naturezasRecomendadas(valor, padrao)
    setOpcoesNaturezas(lista)
    setNatureza((atual) => (lista.some((item) => item.codigo === atual) ? atual : (lista[0]?.codigo ?? null)))
    if (valor === 'transferencia') setTransferenciaAberta(true)
  }

  function escolherOperacao(valor: string) {
    setOperacao(valor)
    const lista = naturezasRecomendadas(tipoNota, valor)
    setOpcoesNaturezas(lista)
    const proxima = lista.some((item) => item.codigo === natureza) ? natureza : (lista[0]?.codigo ?? null)
    setNatureza(proxima)
    if (tipoNota === 'devolucao' && proxima) setProdutos((atual) => atual.map((item) => ({ ...item, cfop: proxima })))
  }

  function openNewProduct() {
    setEditing(null)
    setDialogOpen(true)
  }

  function saveProduct(produto: Produto) {
    setProdutos((current) => (current.some((item) => item.id === produto.id) ? current.map((item) => (item.id === produto.id ? produto : item)) : [...current, produto]))
    setDialogOpen(false)
  }

  function atualizarProduto(id: string, patch: Partial<Produto>) {
    setProdutos((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }

  function removerProduto(id: string) {
    setProdutos((current) => current.filter((item) => item.id !== id))
  }

  const pessoaEmitente = cadProdutores.find((item) => item.id === produtor)
  const lugarEmitente = cadPropriedades.find((item) => item.id === propriedade)
  const opcoesIe = opcoesIeNota(pessoaEmitente, lugarEmitente)
  const clienteSelecionado = cadClientes.find((item) => item.id === cliente)

  function parteEmitente(): DanfeParte {
    const pessoa = pessoaEmitente
    const lugar = lugarEmitente
    const local = separarLocal(lugar?.municipioUf || '')
    const ie = opcoesIe.find((item) => item.digitos === digitosIe(ieNota || ''))?.ie || opcoesIe[0]?.ie || ''
    const logradouro = [pessoa?.endereco, pessoa?.numero].filter(Boolean).join(', ')
    return {
      nome: pessoa?.nome || rotulo(opcoesProdutores, produtor),
      documento: pessoa?.documento || '',
      inscricaoEstadual: ie,
      endereco: logradouro || lugar?.nome || '',
      bairro: pessoa?.bairro || 'ZONA RURAL',
      municipio: pessoa?.municipio || local.municipio,
      uf: pessoa?.uf || local.uf,
      cep: pessoa?.cep || '',
      telefone: pessoa?.telefone || '',
    }
  }

  async function criarNota(status: StatusNota): Promise<NotaFiscalEmitida> {
    const emitente = parteEmitente()
    const documentoEmitente = documentoFiscalValido(emitente.documento)
    if (!documentoEmitente) {
      throw new Error(
        'CPF/CNPJ do emitente incompleto. Abra Cadastros → Produtores e confira o documento do emitente selecionado.',
      )
    }
    // prepararNota lê loadCadastro; alinha o emitente do formulário para não perder o CPF/CNPJ.
    if (pessoaEmitente && produtor) {
      const cache = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
      const idx = cache.findIndex((item) => item.id === produtor)
      const alinhado = { ...pessoaEmitente, documento: documentoEmitente }
      alinharCadastroCache(
        CAD_PRODUTORES_KEY,
        idx >= 0 ? cache.map((item, i) => (i === idx ? { ...item, ...alinhado } : item)) : [...cache, alinhado],
      )
    }
    const agora = new Date()
    const seriePreferida = serieDoEmitente(documentoEmitente)
    const reservado = notaBase ? null : await reservarNumeroNfe(documentoEmitente, seriePreferida)
    const numeroNota = notaBase?.numeroNota ?? reservado!.numero
    const serie = notaBase?.serie ?? reservado!.serie
    const dataEmissao = notaBase?.dataEmissao ?? agora.toISOString()
    const transporte = completarTransporte({
      ...transporteNota,
      ufPlaca: transporteNota.ufPlaca || emitente.uf,
      produtos,
    })
    return {
      id: notaBase?.id ?? crypto.randomUUID(),
      numeroNota,
      serie,
      chaveAcesso: notaBase?.chaveAcesso ?? montarChaveAcesso({
        uf: emitente.uf || 'PA',
        data: new Date(dataEmissao),
        documento: documentoEmitente,
        serie,
        numero: numeroNota,
        codigo: String(Math.floor(Math.random() * 100_000_000)).padStart(8, '0'),
        tpEmis: tpEmisDoModo(lerContigencia().modo),
      }),
      dataEmissao,
      propriedadeId: propriedade!,
      produtorId: produtor!,
      ieEmitente: emitente.inscricaoEstadual || undefined,
      tipo: operacao,
      tipoDocumento: tipoNota,
      destinoPropriedadeId: destinoPropriedade || undefined,
      naturezaId: natureza!,
      clienteId: cliente!,
      produtos,
      subtotal,
      desconto: descontoAplicado,
      total,
      observacoes: transporteNota.complementares,
      placaVeiculo: transporte.placa,
      frete: transporte.frete,
      ufPlaca: transporte.ufPlaca,
      volumes: transporte.volumes,
      especie: transporte.especie,
      pesoBruto: transporte.pesoBruto,
      pesoLiquido: transporte.pesoLiquido,
      pagamento: transporteNota.pagamento,
      status,
      finalidade: tipoNota === 'devolucao' && origemDevolucao ? 'devolucao' : origemComplemento && tipoNota !== 'compra' ? 'complementar' : undefined,
      chaveReferenciada: tipoNota === 'devolucao' ? origemDevolucao?.chave : origemComplemento || undefined,
    }
  }

  async function abrirPdf(nota: NotaFiscalEmitida) {
    try {
      const arquivo = await pdfDaNota(nota)
      setPreview((atual) => {
        if (atual) URL.revokeObjectURL(atual.url)
        return { url: URL.createObjectURL(arquivo), nota }
      })
    } catch (falha) {
      setAviso({ tipo: 'erro', texto: falha instanceof Error ? falha.message : 'Não foi possível abrir o DANFE em PDF.' })
    }
  }

  async function salvar(status: StatusNota) {
    if (!canSubmit) return
    setMenuAberto(false)
    setIsSubmitting(true)
    setAviso(null)
    try {
      const novaNota = prepararNota(await criarNota('RASCUNHO'))
      if (!notaBase) {
        setNotaBase({
          id: novaNota.id,
          numeroNota: novaNota.numeroNota,
          serie: novaNota.serie,
          chaveAcesso: novaNota.chaveAcesso,
          dataEmissao: novaNota.dataEmissao,
        })
      }
      gravarNota(novaNota)

      if (status === 'RASCUNHO') {
        await abrirPdf(novaNota)
        return
      }

      const { nota: atualizada, retorno } = await transmitirNotaComRetryDuplicidade(novaNota)
      gravarNota(atualizada)
      let texto = mensagemSefaz(atualizada.numeroNota, retorno, atualizada.ambiente ?? 'homologacao')
      if (retorno.autorizado && atualizada.ambiente === 'producao') {
        const email = await dispararEmailAutomaticoPosAutorizacao(atualizada)
        if (email.enviado) texto += ` E-mail enviado para ${email.destino?.join(', ')}.`
        else if (email.aviso) texto += ` ${email.aviso}`
      }
      if (retorno.autorizado) {
        gravarAvisoPosTransmissao(texto)
        router.push('/')
        return
      }
      setAviso({ tipo: 'erro', texto })
    } catch (falha) {
      setAviso({
        tipo: 'erro',
        texto: falha instanceof Error ? falha.message : 'Não foi possível salvar a nota.',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  async function emitirRascunho() {
    if (!preview) return
    setEmitindo(true)
    setErroEmissao(null)
    try {
      const { nota: atualizada, retorno } = await transmitirNotaComRetryDuplicidade(preview.nota)
      gravarNota(atualizada)
      if (!retorno.autorizado) {
        setErroEmissao(
          mensagemSefaz(atualizada.numeroNota, retorno, atualizada.ambiente ?? 'homologacao'),
        )
        return
      }
      let texto = mensagemSefaz(atualizada.numeroNota, retorno, atualizada.ambiente ?? 'homologacao')
      if (atualizada.ambiente === 'producao') {
        const email = await dispararEmailAutomaticoPosAutorizacao(atualizada)
        if (email.enviado) texto += ` E-mail enviado para ${email.destino?.join(', ')}.`
        else if (email.aviso) texto += ` ${email.aviso}`
      }
      if (preview.url) URL.revokeObjectURL(preview.url)
      setPreview(null)
      gravarAvisoPosTransmissao(texto)
      router.push('/')
    } catch (falha) {
      setErroEmissao(falha instanceof Error ? falha.message : 'Não foi possível transmitir a nota.')
    } finally {
      setEmitindo(false)
    }
  }

  function onClienteCriado(novo: ClienteCadastro) {
    setCadClientes((atual) => [novo, ...atual])
    setOpcoesClientes((atual) => [{ value: novo.id, label: `${novo.nome} (CPF/CNPJ: ${novo.documento})` }, ...atual])
    setCliente(novo.id)
  }

  const modoEspecialMobile = Boolean(notaId || devolucaoId || devolucaoContra || contranotaChave)

  return {
    propriedade, setPropriedade,
    produtor, setProdutor,
    ieNota, setIeNota,
    tipoNota, setTipoNota,
    operacao, setOperacao,
    natureza, setNatureza,
    destinoPropriedade, setDestinoPropriedade,
    transferenciaAberta, setTransferenciaAberta,
    cliente, setCliente,
    opcoesPropriedades, opcoesProdutores, opcoesClientes, opcoesNaturezas, setOpcoesNaturezas,
    cadPropriedades, cadProdutores, cadClientes, setCadClientes,
    setOpcoesClientes,
    produtos, setProdutos,
    desconto, setDesconto,
    transporteNota, setTransporteNota,
    dialogOpen, setDialogOpen,
    clienteRapidoAberto, setClienteRapidoAberto,
    editing, setEditing,
    menuAberto, setMenuAberto,
    isSubmitting, emitindo, aviso, setAviso, erroEmissao, setErroEmissao,
    preview, setPreview,
    notaBase, origemDevolucao, origemComplemento, notaClonada,
    notasRecentes,
    subtotal, descontoAplicado, total, canSubmit, canAvancarDados,
    opcoesIe, pessoaEmitente, lugarEmitente, clienteSelecionado,
    escolherDocumento, escolherOperacao,
    openNewProduct, saveProduct, atualizarProduto, removerProduto,
    salvar, emitirRascunho, onClienteCriado,
    aplicarClone, iniciarNotaEmBranco,
    modoEspecialMobile,
    clonarId, notaId,
  }
}

export type EmissaoNotaApi = ReturnType<typeof useEmissaoNota>

function rotulo(opcoes: SelectOption[], valor: string | null): string {
  return opcoes.find((item) => item.value === valor)?.label.split('(')[0]?.trim() || ''
}

function separarLocal(valor: string): { municipio: string; uf: string } {
  const partes = valor.split(/[/|-]/).map((item) => item.trim()).filter(Boolean)
  if (partes.length >= 2) return { municipio: partes[0] ?? '', uf: partes[partes.length - 1] ?? '' }
  return { municipio: valor, uf: '' }
}

function cfopEntradaCompra(cfopOriginal: string, mesmaUf: boolean): string {
  const original = cfopOriginal.replace(/\D/g, '')
  if (original.startsWith('5') && original.length === 4) return mesmaUf ? `1${original.slice(1)}` : `2${original.slice(1)}`
  if (original.startsWith('6') && original.length === 4) return mesmaUf ? `1${original.slice(1)}` : `2${original.slice(1)}`
  if (original.startsWith('1') || original.startsWith('2')) return original
  return mesmaUf ? '1102' : '2102'
}

function digitosDoc(valor: string) {
  return String(valor || '').replace(/\D/g, '')
}

function garantirClienteDoEmitente(
  clientes: ClienteCadastro[],
  dados: {
    nome: string
    documento: string
    inscricaoEstadual: string
    municipioUf: string
    endereco: string
    municipio?: string
    uf?: string
    bairro?: string
    cep?: string
    telefone?: string
  },
): string {
  const documento = digitosDoc(dados.documento)
  const ie = digitosIe(dados.inscricaoEstadual)
  const existente =
    clientes.find(
      (item) => digitosDoc(item.documento) === documento && digitosIe(item.inscricaoEstadual) === ie && ie.length >= 2,
    ) ||
    (ie.length < 2
      ? clientes.find((item) => digitosDoc(item.documento) === documento)
      : undefined)

  if (existente) {
    const atualizado: ClienteCadastro = {
      ...existente,
      nome: dados.nome || existente.nome,
      inscricaoEstadual: dados.inscricaoEstadual || existente.inscricaoEstadual,
      municipioUf: dados.municipioUf || existente.municipioUf,
      endereco: dados.endereco || existente.endereco,
      municipio: dados.municipio || existente.municipio,
      uf: dados.uf || existente.uf,
      bairro: dados.bairro || existente.bairro,
      cep: dados.cep || existente.cep,
      telefone: dados.telefone || existente.telefone,
      indicadorIe: ie.length >= 2 ? '1' : existente.indicadorIe || '9',
      ativo: true,
    }
    saveCadastro(
      CAD_CLIENTES_KEY,
      clientes.map((item) => (item.id === existente.id ? atualizado : item)),
    )
    return existente.id
  }

  const novo: ClienteCadastro = {
    id: crypto.randomUUID(),
    nome: dados.nome || 'Emitente da nota',
    documento: dados.documento,
    inscricaoEstadual: dados.inscricaoEstadual || 'ISENTO',
    municipioUf: dados.municipioUf || 'Não informado',
    endereco: dados.endereco || 'Não informado',
    municipio: dados.municipio,
    uf: dados.uf,
    bairro: dados.bairro || 'ZONA RURAL',
    cep: dados.cep,
    telefone: dados.telefone,
    email: '',
    indicadorIe: ie.length >= 2 ? '1' : '9',
    ativo: true,
  }
  saveCadastro(CAD_CLIENTES_KEY, [novo, ...clientes])
  return novo.id
}

/** Destinatário = próprio emitente em outra propriedade (transferência entre IEs). */
export function garantirDestinatarioTransferencia(opcoes: {
  produtor: ProdutorCadastro
  destino: PropriedadeCadastro
  clientes: ClienteCadastro[]
}): string {
  const local = separarLocal(opcoes.destino.municipioUf || '')
  const ie = digitosIe(opcoes.destino.inscricaoEstadual)
  return garantirClienteDoEmitente(opcoes.clientes, {
    nome: opcoes.produtor.nome,
    documento: opcoes.produtor.documento,
    inscricaoEstadual: ie || opcoes.destino.inscricaoEstadual || '',
    municipioUf: opcoes.destino.municipioUf || [opcoes.produtor.municipio, opcoes.produtor.uf].filter(Boolean).join('/'),
    endereco: opcoes.destino.nome || opcoes.produtor.endereco || 'ZONA RURAL',
    municipio: local.municipio || opcoes.produtor.municipio,
    uf: local.uf || opcoes.produtor.uf,
    bairro: opcoes.produtor.bairro || 'ZONA RURAL',
    cep: opcoes.produtor.cep,
    telefone: opcoes.produtor.telefone,
  })
}
