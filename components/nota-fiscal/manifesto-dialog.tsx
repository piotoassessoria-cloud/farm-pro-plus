'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, Loader2, Pencil, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { ambienteDe } from '@/lib/ambiente'
import { ieDaNota } from '@/lib/ie-emitente'
import { avancarNumeracaoDuplicidadeApi } from '@/lib/configuracoes-client'
import { codigoAleatorioDaChave, ehDuplicidadeMdfe } from '@/lib/mdfe/duplicidade'
import { reservarNumeroMdfe } from '@/lib/numeracao'
import { buscarMunicipio } from '@/lib/nfe/municipios'
import { lerDadosXmlNfe } from '@/lib/nfe/xml-nfe-leitura'
import { BuscaMunicipio } from './busca-municipio'
import type { RetornoSefaz } from '@/lib/nfe/tipos'
import {
  motoristaApiParaMdfe,
  veiculoApiParaMdfe,
  veiculoMdfeParaApi,
} from '@/lib/mdfe-frota'
import type { MotoristaDto, VeiculoDto } from '@/lib/transportes'
import { gravarNota, lerNotasEmitidas } from './transmitir'
import { VeiculoDialog, type VeiculoCadastro } from './veiculo-dialog'
import { ManifestoMobileWizard } from './mobile/manifesto-mobile-wizard'
import {
  CAD_CLIENTES_KEY,
  CAD_PRODUTORES_KEY,
  CAD_PROPRIEDADES_KEY,
  clientesIniciais,
  formatCurrency,
  loadCadastro,
  produtoresIniciais,
  propriedadesIniciais,
  type ClienteCadastro,
  type NotaFiscalEmitida,
  type ProdutorCadastro,
  type PropriedadeCadastro,
} from './types'

type MotoristaCadastro = { id: string; nome: string; cpf: string }
type CadastroAberto = 'tracao' | 'reboque' | 'motorista' | null

export function ManifestoDialog({
  nota,
  onOpenChange,
  onConcluido,
}: {
  nota: NotaFiscalEmitida | null
  onOpenChange: (aberto: boolean) => void
  onConcluido: (texto: string, erro: boolean) => void
}) {
  return (
    <Dialog open={nota !== null} onOpenChange={onOpenChange}>
      <DialogContent
        mobileChrome="none"
        className="p-0 sm:max-w-5xl sm:p-6"
        contentClassName="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f4f6f5] p-0 sm:overflow-y-auto sm:bg-transparent"
      >
        {nota && (
          <Formulario
            key={nota.id}
            nota={nota}
            onCancel={() => onOpenChange(false)}
            onConcluido={(texto, erro) => {
              onOpenChange(false)
              onConcluido(texto, erro)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function Formulario({
  nota,
  onCancel,
  onConcluido,
}: {
  nota: NotaFiscalEmitida
  onCancel: () => void
  onConcluido: (texto: string, erro: boolean) => void
}) {
  const produtores = loadCadastro<ProdutorCadastro>(CAD_PRODUTORES_KEY, produtoresIniciais)
  const propriedades = loadCadastro<PropriedadeCadastro>(CAD_PROPRIEDADES_KEY, propriedadesIniciais)
  const clientes = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  const propriedade = propriedades.find((item) => item.id === nota.propriedadeId)
  const cliente = clientes.find((item) => item.id === nota.clienteId)
  const locaisNota = cidadesMdfeDaNota(nota, propriedade, produtor, cliente)
  const salvo = rascunhoDe(nota)
  // Em rejeição/recusa, repuxa cidades da NF-e (evita rascunho com UF duplicada)
  const reaproveitarCidades =
    Boolean(salvo) &&
    nota.manifesto?.status !== 'RECUSADO' &&
    nota.manifesto?.status !== 'REJEITADO'
  const [etapa, setEtapa] = useState<1 | 2>(1)
  const [notas, setNotas] = useState<NotaFiscalEmitida[]>(() => notasDoRascunho(nota))
  const [peso, setPeso] = useState(salvo?.peso || pesoInicial(nota))
  const [cidadeOrigem, setCidadeOrigem] = useState(
    (reaproveitarCidades ? cidadeValorCorrigido(salvo?.cidadeOrigem) : '') ||
      cidadeValor(locaisNota.origem.municipio, locaisNota.origem.uf),
  )
  const [cidadeDestino, setCidadeDestino] = useState(
    (reaproveitarCidades ? cidadeValorCorrigido(salvo?.cidadeDestino) : '') ||
      cidadeValor(locaisNota.destino.municipio, locaisNota.destino.uf),
  )
  const [ufsPercurso, setUfsPercurso] = useState<string[]>(() => salvo?.ufsPercurso || [])
  const [veiculos, setVeiculos] = useState<VeiculoCadastro[]>([])
  const [motoristas, setMotoristas] = useState<MotoristaCadastro[]>([])
  const [veiculoId, setVeiculoId] = useState(salvo?.veiculoId || '')
  const [reboqueIds, setReboqueIds] = useState<string[]>(() => idsReboque(salvo))
  const [capsReboque, setCapsReboque] = useState<Record<string, string>>(() => capsIniciais(salvo))
  const [taraTracao, setTaraTracao] = useState('')
  const [tarasReboque, setTarasReboque] = useState<Record<string, string>>({})
  const [motoristaId, setMotoristaId] = useState(salvo?.motoristaId || '')
  const [infoAberta, setInfoAberta] = useState(Boolean(salvo?.seguradora || salvo?.apolice))
  const [seguradora, setSeguradora] = useState(salvo?.seguradora || '')
  const [apolice, setApolice] = useState(salvo?.apolice || '')
  const [adicionarNotas, setAdicionarNotas] = useState(false)
  const [menuEmitir, setMenuEmitir] = useState(false)
  const [cadastro, setCadastro] = useState<CadastroAberto>(null)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  async function carregarFrota() {
    try {
      const [resV, resM] = await Promise.all([
        fetch('/api/transportes/veiculos', { cache: 'no-store' }),
        fetch('/api/transportes/motoristas', { cache: 'no-store' }),
      ])
      const jsonV = (await resV.json()) as { veiculos?: Array<VeiculoDto & { mdfeJson?: string | null }> }
      const jsonM = (await resM.json()) as { motoristas?: MotoristaDto[] }
      setVeiculos((jsonV.veiculos || []).filter((v) => v.ativo !== false).map(veiculoApiParaMdfe))
      setMotoristas((jsonM.motoristas || []).filter((m) => m.ativo !== false).map(motoristaApiParaMdfe))
    } catch {
      setErro('Não foi possível carregar a frota de Transportes.')
    }
  }

  useEffect(() => {
    void carregarFrota()
  }, [])

  useEffect(() => {
    if (!menuEmitir && !adicionarNotas && !cadastro) return
    function tecla(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setMenuEmitir(false)
      setAdicionarNotas(false)
      if (cadastro === 'tracao' || cadastro === 'reboque') return
      setCadastro(null)
    }
    function fora(event: MouseEvent) {
      const alvo = event.target as HTMLElement
      if (menuEmitir && !alvo.closest('[data-menu-emitir]')) setMenuEmitir(false)
      if (adicionarNotas && !alvo.closest('[data-adicionar-notas]')) setAdicionarNotas(false)
    }
    document.addEventListener('keydown', tecla)
    document.addEventListener('mousedown', fora)
    return () => {
      document.removeEventListener('keydown', tecla)
      document.removeEventListener('mousedown', fora)
    }
  }, [menuEmitir, adicionarNotas, cadastro])

  const valorCarga = notas.reduce((soma, item) => soma + item.total, 0)
  const salvas = lerNotasEmitidas()
  const disponiveis = salvas.filter((item) => item.produtorId === nota.produtorId && item.status === 'AUTORIZADA' && item.protocolo && item.chaveAcesso.replace(/\D/g, '').length === 44 && item.manifesto?.status !== 'AUTORIZADO' && !notas.some((atual) => atual.id === item.id))
  const tracao = veiculos.filter((item) => item.tipo === 'tracao')
  const reboques = veiculos.filter((item) => item.tipo === 'reboque')

  function avancar() {
    if (!(lerNumero(peso) > 0)) {
      setErro('Informe o peso bruto dos produtos.')
      return
    }
    setErro('')
    setEtapa(2)
  }

  async function transmitir() {
    const veiculo = tracao.find((item) => item.id === veiculoId)
    const escolhidos = reboqueIds.map((id) => reboques.find((item) => item.id === id)).filter((item): item is VeiculoCadastro => Boolean(item))
    const motorista = motoristas.find((item) => item.id === motoristaId)
    const origem = partirCidade(cidadeOrigem)
    const destino = partirCidade(cidadeDestino)
    const cnpj = seguradora.replace(/\D/g, '')
    const apoliceLimpa = apolice.trim()
    if (!origem.municipio || !origem.uf || !destino.municipio || !destino.uf) {
      setErro('Informe a cidade de origem e a cidade de destino.')
      return
    }
    const percurso = ufsPercurso.filter((uf) => uf !== origem.uf && uf !== destino.uf)
    if (!veiculo) {
      setErro('Selecione o veículo de tração.')
      return
    }
    if (escolhidos.length === 0) {
      setErro('Selecione o reboque.')
      return
    }
    if (escolhidos.length > 3) {
      setErro('O manifesto aceita até 3 reboques.')
      return
    }
    if (!motorista) {
      setErro('Selecione o motorista.')
      return
    }
    const semCapacidade = escolhidos.find((item) => {
      const capKg = lerNumero(capsReboque[item.id] || (item.capKg ? String(item.capKg) : ''))
      return !(capKg > 0) || capKg > 999_999
    })
    if (semCapacidade) {
      setErro(`Informe a capacidade de carga do reboque ${semCapacidade.placa} em quilos, até 999.999.`)
      return
    }
    const taraKg = lerNumero(taraTracao) || veiculo.taraKg
    if (!(taraKg > 0)) {
      setErro('Informe a tara do veículo de tração em quilos.')
      return
    }
    const semTaraReboque = escolhidos.find((item) => {
      const tara = lerNumero(tarasReboque[item.id] || (item.taraKg ? String(item.taraKg) : ''))
      return !(tara > 0)
    })
    if (semTaraReboque) {
      setErro(`Informe a tara do reboque ${semTaraReboque.placa} em quilos.`)
      return
    }
    if ((cnpj || apoliceLimpa) && (cnpj.length !== 14 || !apoliceLimpa)) {
      setErro('Informe o CNPJ da seguradora e o número da apólice, ou deixe os dois em branco.')
      return
    }
    if (!produtor?.certificadoPfx || !produtor.certificadoSenha) {
      onConcluido('Cadastre o certificado A1 e a senha do produtor antes de emitir o manifesto.', true)
      return
    }
    const veiculosAtualizados = veiculos.map((item) => {
      if (item.id === veiculo.id) {
        return item.taraKg === taraKg ? item : { ...item, taraKg }
      }
      if (!escolhidos.some((reboque) => reboque.id === item.id)) return item
      const capKg = lerNumero(capsReboque[item.id] || (item.capKg ? String(item.capKg) : ''))
      const taraReboque = lerNumero(tarasReboque[item.id] || (item.taraKg ? String(item.taraKg) : ''))
      if (item.capKg === capKg && item.taraKg === taraReboque) return item
      return { ...item, capKg, taraKg: taraReboque }
    })
    if (veiculosAtualizados.some((item, indice) => item !== veiculos[indice])) {
      setVeiculos(veiculosAtualizados)
      for (const item of veiculosAtualizados) {
        if (item.id !== veiculo.id && !escolhidos.some((r) => r.id === item.id)) continue
        void fetch('/api/transportes/veiculos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(veiculoMdfeParaApi(item)),
        }).catch(() => null)
      }
    }
    setErro('')
    setEnviando(true)
    setMenuEmitir(false)
    const manifestoAtual = nota.manifesto
    const reutiliza = Boolean(
      manifestoAtual &&
        manifestoAtual.status !== 'AUTORIZADO' &&
        manifestoAtual.status !== 'ENCERRADO' &&
        manifestoAtual.status !== 'CANCELADO',
    )
    const temNumero = Number(manifestoAtual?.numero) >= 1
    let numero: number
    let serie: number
    try {
      if (reutiliza && temNumero) {
        numero = manifestoAtual!.numero
        serie =
          manifestoAtual?.serie ||
          ((produtor.documento || '').replace(/\D/g, '').length === 11 ? 920 : 1)
      } else {
        const reservado = await reservarNumeroMdfe(produtor.documento)
        numero = reservado.numero
        serie = reservado.serie
      }
    } catch (error) {
      setEnviando(false)
      onConcluido(
        error instanceof Error ? error.message : 'Não foi possível reservar o número do MDF-e.',
        true,
      )
      return
    }
    const chaveAnterior = (manifestoAtual?.chave || '').replace(/\D/g, '')
    const mesmaNumeracao =
      temNumero && chaveAnterior.length === 44 && Number(chaveAnterior.slice(25, 34)) === numero
    const pedido = {
      certificadoPfx: produtor.certificadoPfx,
      certificadoSenha: produtor.certificadoSenha,
      emitente: {
        nome: produtor.nome,
        documento: produtor.documento,
        inscricaoEstadual: ieDaNota(nota, produtor, propriedade),
        logradouro: produtor.endereco || 'ZONA RURAL',
        numero: produtor.numero || 'SN',
        bairro: produtor.bairro || 'ZONA RURAL',
        municipio: produtor.municipio || origem.municipio,
        uf: produtor.uf || origem.uf,
        cep: produtor.cep || '',
        telefone: produtor.telefone,
      },
      chaveNfe: notas[0]?.chaveAcesso || nota.chaveAcesso,
      chavesNfe: notas.map((item) => item.chaveAcesso),
      valorCarga,
      pesoKg: lerNumero(peso),
      ufIni: origem.uf,
      ufFim: destino.uf,
      ufsPercurso: percurso,
      municipioCarrega: origem.municipio,
      municipioDescarga: destino.municipio,
      placa: veiculo.placa,
      ufVeiculo: veiculo.uf,
      taraKg,
      tpRod: veiculo.tpRod,
      tpCar: veiculo.tpCar,
      proprietario: donoDe(veiculo),
      condutorNome: motorista.nome,
      condutorCpf: motorista.cpf,
      serie,
      numero,
      cMDFe: mesmaNumeracao ? codigoAleatorioDaChave(chaveAnterior) : undefined,
      reboques: escolhidos.map((item) => ({
        placa: item.placa,
        uf: item.uf,
        taraKg: lerNumero(tarasReboque[item.id] || (item.taraKg ? String(item.taraKg) : '')),
        capKg: lerNumero(capsReboque[item.id] || String(item.capKg || '')),
        tpCar: item.tpCar,
        proprietario: donoDe(item),
      })),
      seguradoraCnpj: cnpj,
      apolice: apoliceLimpa,
      ambiente: ambienteDe(nota.ambiente),
    }
    try {
      const resposta = await fetch('/api/mdfe/autorizar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pedido),
      })
      const retorno = (await resposta.json()) as RetornoSefaz & {
        chave?: string
        numero?: number
        serie?: number
        duplicidade?: boolean
      }
      const duplicidade = Boolean(retorno.duplicidade || ehDuplicidadeMdfe(retorno.cStat))
      const statusManifesto = retorno.autorizado
        ? ('AUTORIZADO' as const)
        : duplicidade
          ? ('REJEITADO' as const)
          : ('RECUSADO' as const)
      const manifesto = {
        // Nunca grave chave/protocolo/dh vindos de mensagem de rejeição
        chave: retorno.autorizado ? retorno.chave || '' : '',
        numero: retorno.numero || numero,
        serie: retorno.serie || serie,
        status: statusManifesto,
        protocolo: retorno.autorizado ? retorno.protocolo : undefined,
        cStat: retorno.cStat,
        motivo: retorno.xMotivo,
        dhAutorizacao: retorno.autorizado ? retorno.dhRecbto : undefined,
        xml: retorno.autorizado ? retorno.xml : undefined,
        ambiente: ambienteDe(nota.ambiente),
        rascunho: foto(),
      }
      for (const item of notas) gravarNota({ ...item, manifesto })

      if (duplicidade) {
        const proximoSugerido = (retorno.numero || numero) + 1
        const avancar = window.confirm(
          `${retorno.xMotivo || 'Duplicidade na SEFAZ.'}\n\n` +
            `Marcar o nº ${retorno.numero || numero} (série ${retorno.serie || serie}) como já usado ` +
            `e liberar o próximo (${proximoSugerido}) para retransmitir?`,
        )
        if (avancar) {
          try {
            const { proximo } = await avancarNumeracaoDuplicidadeApi({
              tipo: 'mdfe',
              serie: retorno.serie || serie,
              numero: retorno.numero || numero,
            })
            onConcluido(
              `MDF-e rejeitado por duplicidade. Numeração avançada — próximo será ${proximo}. ` +
                `Exclua o manifesto rejeitado na lista e emita novamente.`,
              true,
            )
          } catch (error) {
            onConcluido(
              error instanceof Error
                ? error.message
                : 'Duplicidade registrada, mas falhou ao avançar a numeração. Ajuste em Configurações → Numeração.',
              true,
            )
          }
        } else {
          onConcluido(
            `${retorno.cStat ? `${retorno.cStat} ` : ''}${retorno.xMotivo || 'Duplicidade na SEFAZ.'} ` +
              `Ajuste o último nº MDF-e em Configurações → Numeração e retransmita.`,
            true,
          )
        }
        return
      }

      const protocolo = retorno.autorizado && retorno.protocolo ? ` Protocolo ${retorno.protocolo}.` : ''
      onConcluido(
        `${retorno.cStat ? `${retorno.cStat} ` : ''}${retorno.xMotivo || 'A SEFAZ não respondeu.'}${protocolo}`,
        !retorno.autorizado,
      )
    } catch {
      onConcluido('Não foi possível falar com o serviço do manifesto.', true)
    } finally {
      setEnviando(false)
    }
  }

  function foto() {
    return {
      peso,
      cidadeOrigem,
      cidadeDestino,
      ufsPercurso,
      veiculoId,
      reboqueIds,
      reboqueId: reboqueIds[0] || '',
      capReboques: capsReboque,
      capReboque: capsReboque[reboqueIds[0]] || '',
      motoristaId,
      seguradora,
      apolice,
      notaIds: notas.map((item) => item.id),
    }
  }

  function salvarRascunho() {
    setMenuEmitir(false)
    const documento = produtor?.documento || ''
    // Não reserva número na SEFAZ/config ao salvar rascunho — a reserva ocorre na transmissão
    const manifesto = {
      chave: '',
      numero: Number(nota.manifesto?.numero) >= 1 ? nota.manifesto!.numero : 0,
      serie: nota.manifesto?.serie || (documento.replace(/\D/g, '').length === 11 ? 920 : 1),
      status: 'RASCUNHO' as const,
      rascunho: foto(),
    }
    for (const item of notas) gravarNota({ ...item, manifesto })
    onConcluido('Manifesto salvo. Ele fica na nota como não enviado.', false)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ManifestoMobileWizard
        notas={notas}
        disponiveis={disponiveis}
        produtores={produtores}
        propriedades={propriedades}
        clientes={clientes}
        peso={peso}
        onPeso={setPeso}
        valorCarga={valorCarga}
        cidadeOrigem={cidadeOrigem}
        cidadeDestino={cidadeDestino}
        onOrigem={setCidadeOrigem}
        onDestino={setCidadeDestino}
        ufsPercurso={ufsPercurso}
        onPercurso={setUfsPercurso}
        tracao={tracao}
        reboques={reboques}
        motoristas={motoristas}
        veiculoId={veiculoId}
        reboqueIds={reboqueIds}
        capsReboque={capsReboque}
        taraTracao={taraTracao}
        tarasReboque={tarasReboque}
        motoristaId={motoristaId}
        onVeiculo={(id) => {
          setVeiculoId(id)
          const item = tracao.find((v) => v.id === id)
          setTaraTracao(item?.taraKg ? String(item.taraKg).replace('.', ',') : '')
        }}
        onReboques={(ids) => {
          setErro('')
          setReboqueIds(ids)
          setCapsReboque((atual) => {
            const next = { ...atual }
            for (const id of ids) {
              if (next[id]) continue
              const item = reboques.find((atualItem) => atualItem.id === id)
              if (item?.capKg) next[id] = String(item.capKg).replace('.', ',')
            }
            return next
          })
          setTarasReboque((atual) => {
            const next = { ...atual }
            for (const id of ids) {
              if (next[id]) continue
              const item = reboques.find((atualItem) => atualItem.id === id)
              if (item?.taraKg) next[id] = String(item.taraKg).replace('.', ',')
            }
            return next
          })
        }}
        onCapReboque={(id, valor) => setCapsReboque((atual) => ({ ...atual, [id]: valor }))}
        onTaraTracao={setTaraTracao}
        onTaraReboque={(id, valor) => setTarasReboque((atual) => ({ ...atual, [id]: valor }))}
        onLimiteReboque={() => setErro('O manifesto aceita até 3 reboques.')}
        onMotorista={setMotoristaId}
        onIncluirNota={(item) => setNotas((atual) => [...atual, item])}
        onRemoverNota={(id) => setNotas((atual) => atual.filter((item) => item.id !== id))}
        onCadastrar={(tipo) => {
          setEditandoId(null)
          setCadastro(tipo)
        }}
        onTransmitir={() => void transmitir()}
        onSalvarRascunho={salvarRascunho}
        onCancel={onCancel}
        enviando={enviando}
        erro={erro}
        onErro={setErro}
      />

      <div className="hidden min-h-0 flex-1 overflow-y-auto p-4 sm:block sm:p-0">
      <DialogTitle className="pr-8 text-[1.35rem] font-semibold">Emitir Manifesto (MDFe)</DialogTitle>
      {etapa === 1 ? (
        <EtapaNotas
          notas={notas}
          produtores={produtores}
          propriedades={propriedades}
          clientes={clientes}
          adicionarNotas={adicionarNotas}
          disponiveis={disponiveis}
          onAlternarNotas={() => setAdicionarNotas((atual) => !atual)}
          onIncluir={(item) => {
            setNotas((atual) => [...atual, item])
            setAdicionarNotas(false)
          }}
          onRemover={(id) => setNotas((atual) => atual.filter((item) => item.id !== id))}
        />
      ) : (
        <EtapaTransporte
          cidadeOrigem={cidadeOrigem}
          cidadeDestino={cidadeDestino}
          onOrigem={setCidadeOrigem}
          onDestino={setCidadeDestino}
          ufsPercurso={ufsPercurso}
          onPercurso={setUfsPercurso}
          tracao={tracao}
          reboques={reboques}
          motoristas={motoristas}
          veiculoId={veiculoId}
          reboqueIds={reboqueIds}
          capsReboque={capsReboque}
          taraTracao={taraTracao}
          tarasReboque={tarasReboque}
          motoristaId={motoristaId}
          onVeiculo={(id) => {
            setVeiculoId(id)
            const item = tracao.find((v) => v.id === id)
            setTaraTracao(item?.taraKg ? String(item.taraKg).replace('.', ',') : '')
          }}
          onReboques={(ids) => {
            setErro('')
            setReboqueIds(ids)
            setCapsReboque((atual) => {
              const next = { ...atual }
              for (const id of ids) {
                if (next[id]) continue
                const item = reboques.find((atualItem) => atualItem.id === id)
                if (item?.capKg) next[id] = String(item.capKg).replace('.', ',')
              }
              return next
            })
            setTarasReboque((atual) => {
              const next = { ...atual }
              for (const id of ids) {
                if (next[id]) continue
                const item = reboques.find((atualItem) => atualItem.id === id)
                if (item?.taraKg) next[id] = String(item.taraKg).replace('.', ',')
              }
              return next
            })
          }}
          onCapReboque={(id, valor) => setCapsReboque((atual) => ({ ...atual, [id]: valor }))}
          onTaraTracao={setTaraTracao}
          onTaraReboque={(id, valor) => setTarasReboque((atual) => ({ ...atual, [id]: valor }))}
          onLimiteReboque={() => setErro('O manifesto aceita até 3 reboques.')}
          onMotorista={setMotoristaId}
          onCadastrar={(tipo) => {
            setEditandoId(null)
            setCadastro(tipo)
          }}
          onEditar={(tipo) => {
            const id = tipo === 'tracao' ? veiculoId : tipo === 'reboque' ? reboqueIds.at(-1) : motoristaId
            if (!id) return
            setEditandoId(id)
            setCadastro(tipo)
          }}
        />
      )}
      {etapa === 1 && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Campo label="Valor da carga" required value={formatCurrency(valorCarga)} readOnly />
          <CampoPeso value={peso} onChange={setPeso} />
        </div>
      )}
      {infoAberta && (
        <div className="mt-4 grid gap-4 rounded-xl border border-[#e4e6e4] p-4 sm:grid-cols-2">
          <Campo label="CNPJ da seguradora" value={seguradora} onChange={setSeguradora} />
          <Campo label="Apólice" value={apolice} onChange={setApolice} />
        </div>
      )}
      {erro && <p className="mt-4 text-sm font-medium text-[#8a1f15]">{erro}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setInfoAberta((atual) => !atual)} className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#d9dddb] bg-white px-4 text-sm font-semibold text-[#2b2f2d]">
          <Plus className="size-4" />
          Adicionar informações
        </button>
        <div className="ml-auto flex items-center gap-3">
          {etapa === 1 ? (
            <>
              <Button type="button" variant="secondary" onClick={onCancel}>Cancelar</Button>
              <Button type="button" onClick={avancar}>Próximo</Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" onClick={() => { setErro(''); setEtapa(1) }}>Voltar</Button>
              <div className="relative flex" data-menu-emitir>
                <button type="button" disabled={enviando} onClick={() => void transmitir()} className="h-11 rounded-l-lg bg-primary px-4 text-sm font-bold text-white hover:bg-primary-hover disabled:opacity-50">
                  {enviando ? <Loader2 className="size-4 animate-spin" /> : 'Salvar e emitir'}
                </button>
                <button type="button" aria-label="Outras ações do manifesto" aria-expanded={menuEmitir} disabled={enviando} onClick={() => setMenuEmitir((atual) => !atual)} className="h-11 rounded-r-lg border-l border-white/30 bg-primary px-2 text-white hover:bg-primary-hover disabled:opacity-50">
                  <ChevronDown className="size-4" />
                </button>
                {menuEmitir && (
                  <button type="button" onClick={salvarRascunho} className="absolute right-0 bottom-full z-20 mb-1 w-44 rounded-lg bg-white px-4 py-3 text-left text-sm font-semibold text-[#2b2f2d] shadow-lg ring-1 ring-black/10">
                    Salvar em rascunho
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      </div>
      {cadastro === 'motorista' && (
        <CadastroRapido
          inicial={editandoId ? motoristas.find((item) => item.id === editandoId) : undefined}
          onClose={() => setCadastro(null)}
          onSalvar={(item) => {
            void (async () => {
              try {
                const res = await fetch('/api/transportes/motoristas', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    id: item.id,
                    nome: item.nome,
                    cpf: item.cpf,
                    ativo: true,
                  }),
                })
                const json = (await res.json()) as { ok?: boolean; item?: MotoristaDto; erro?: string }
                if (!res.ok || !json.ok || !json.item) throw new Error(json.erro || 'Falha ao salvar motorista.')
                const salvoMotorista = motoristaApiParaMdfe(json.item)
                setMotoristas((atual) =>
                  atual.some((m) => m.id === salvoMotorista.id)
                    ? atual.map((m) => (m.id === salvoMotorista.id ? salvoMotorista : m))
                    : [...atual, salvoMotorista],
                )
                setMotoristaId(salvoMotorista.id)
                setCadastro(null)
              } catch (error) {
                setErro(error instanceof Error ? error.message : 'Falha ao salvar motorista.')
              }
            })()
          }}
        />
      )}
      {(cadastro === 'tracao' || cadastro === 'reboque') && (
        <VeiculoDialog
          tipo={cadastro}
          inicial={editandoId ? veiculos.find((item) => item.id === editandoId) : undefined}
          produtores={produtores}
          clientes={clientes}
          onClose={() => setCadastro(null)}
          onSalvar={(item) => {
            void (async () => {
              try {
                const res = await fetch('/api/transportes/veiculos', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(veiculoMdfeParaApi(item)),
                })
                const json = (await res.json()) as {
                  ok?: boolean
                  item?: VeiculoDto & { mdfeJson?: string | null }
                  erro?: string
                }
                if (!res.ok || !json.ok || !json.item) throw new Error(json.erro || 'Falha ao salvar veículo.')
                const salvoVeiculo = veiculoApiParaMdfe(json.item)
                setVeiculos((atual) =>
                  atual.some((v) => v.id === salvoVeiculo.id)
                    ? atual.map((v) => (v.id === salvoVeiculo.id ? salvoVeiculo : v))
                    : [...atual, salvoVeiculo],
                )
                if (salvoVeiculo.tipo === 'tracao') setVeiculoId(salvoVeiculo.id)
                else {
                  if (!reboqueIds.includes(salvoVeiculo.id) && reboqueIds.length >= 3) {
                    setErro('O manifesto aceita até 3 reboques.')
                  } else {
                    setReboqueIds((atual) =>
                      atual.includes(salvoVeiculo.id) ? atual : [...atual, salvoVeiculo.id],
                    )
                  }
                  if (salvoVeiculo.capKg) {
                    setCapsReboque((atual) => ({
                      ...atual,
                      [salvoVeiculo.id]: String(salvoVeiculo.capKg).replace('.', ','),
                    }))
                  }
                }
                setCadastro(null)
              } catch (error) {
                setErro(error instanceof Error ? error.message : 'Falha ao salvar veículo.')
              }
            })()
          }}
        />
      )}
    </div>
  )
}

function EtapaNotas({
  notas,
  produtores,
  propriedades,
  clientes,
  adicionarNotas,
  disponiveis,
  onAlternarNotas,
  onIncluir,
  onRemover,
}: {
  notas: NotaFiscalEmitida[]
  produtores: ProdutorCadastro[]
  propriedades: PropriedadeCadastro[]
  clientes: ClienteCadastro[]
  adicionarNotas: boolean
  disponiveis: NotaFiscalEmitida[]
  onAlternarNotas: () => void
  onIncluir: (nota: NotaFiscalEmitida) => void
  onRemover: (id: string) => void
}) {
  return (
    <div className="mt-5 rounded-xl border border-[#e4e6e4] p-3">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#e4e6e4] text-left text-[13px] font-bold text-[#2b2f2d]">
              <th className="w-12 px-2 py-3" />
              <th className="px-2 py-3">Nº NFe</th>
              <th className="px-2 py-3">Origem</th>
              <th className="px-2 py-3">Emitente</th>
              <th className="px-2 py-3">Cidade Inicial</th>
              <th className="px-2 py-3">Cidade final</th>
              <th className="px-2 py-3 text-right">Valor total</th>
            </tr>
          </thead>
          <tbody>
            {notas.map((item, indice) => {
              const locais = locaisDaNota(item, produtores, propriedades, clientes)
              return (
                <tr key={item.id} className="border-b border-[#f0f1f0]">
                  <td className="px-2 py-3">
                    <span className="inline-flex size-7 items-center justify-center rounded-md border border-[#e4e6e4] text-sm">{indice + 1}</span>
                  </td>
                  <td className="px-2 py-3 font-medium">{item.numeroNota}</td>
                  <td className="px-2 py-3">
                    <span className="inline-flex rounded-full border border-[#d5dbd7] px-2.5 py-0.5 text-xs">Emitida</span>
                  </td>
                  <td className="max-w-40 truncate px-2 py-3 uppercase">{locais.emitente}</td>
                  <td className="max-w-36 truncate px-2 py-3">{locais.cidadeInicial}</td>
                  <td className="px-2 py-3 whitespace-nowrap">{locais.cidadeFinal}</td>
                  <td className="px-2 py-3 text-right whitespace-nowrap">
                    {formatCurrency(item.total)}
                    {notas.length > 1 && (
                      <button type="button" aria-label={`Remover nota ${item.numeroNota}`} onClick={() => onRemover(item.id)} className="ml-2 inline-flex size-7 items-center justify-center rounded-md text-[#5b625f] hover:bg-[#f4f5f4]">
                        <X className="size-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="relative mt-3" data-adicionar-notas>
        <button type="button" aria-expanded={adicionarNotas} onClick={onAlternarNotas} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#b7e0c2] text-sm font-semibold text-primary">
          <Plus className="size-4" />
          Adicionar mais notas
        </button>
        {adicionarNotas && (
          <div className="absolute top-full right-0 left-0 z-20 mt-1 max-h-48 overflow-auto rounded-lg border border-[#e4e6e4] bg-white shadow-lg">
            {disponiveis.length === 0 ? (
              <p className="px-3 py-3 text-sm text-[#5b625f]">Não há outra nota autorizada deste produtor para incluir.</p>
            ) : (
              disponiveis.map((item) => (
                <button key={item.id} type="button" onClick={() => onIncluir(item)} className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-[#f4f5f4]">
                  <span>Nota {item.numeroNota}</span>
                  <span>{formatCurrency(item.total)}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function EtapaTransporte({
  cidadeOrigem,
  cidadeDestino,
  onOrigem,
  onDestino,
  ufsPercurso,
  onPercurso,
  tracao,
  reboques,
  motoristas,
  veiculoId,
  reboqueIds,
  capsReboque,
  taraTracao,
  tarasReboque,
  motoristaId,
  onVeiculo,
  onReboques,
  onCapReboque,
  onTaraTracao,
  onTaraReboque,
  onLimiteReboque,
  onMotorista,
  onCadastrar,
  onEditar,
}: {
  cidadeOrigem: string
  cidadeDestino: string
  onOrigem: (valor: string) => void
  onDestino: (valor: string) => void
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
  onVeiculo: (valor: string) => void
  onReboques: (ids: string[]) => void
  onCapReboque: (id: string, valor: string) => void
  onTaraTracao: (valor: string) => void
  onTaraReboque: (id: string, valor: string) => void
  onLimiteReboque: () => void
  onMotorista: (valor: string) => void
  onCadastrar: (tipo: CadastroAberto) => void
  onEditar: (tipo: CadastroAberto) => void
}) {
  const ufOrigem = partirCidade(cidadeOrigem).uf
  const ufDestino = partirCidade(cidadeDestino).uf
  const mostraPercurso = Boolean(ufOrigem && ufDestino && ufOrigem !== ufDestino)
  const ufsDisponiveis = UFS_BRASIL.filter((uf) => uf !== ufOrigem && uf !== ufDestino)

  function alternarUf(uf: string) {
    onPercurso(ufsPercurso.includes(uf) ? ufsPercurso.filter((item) => item !== uf) : [...ufsPercurso, uf])
  }

  return (
    <div className="mt-5 rounded-xl border border-[#e4e6e4] p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <BuscaMunicipio label="Cidade origem" value={cidadeOrigem} onChange={onOrigem} />
        <BuscaMunicipio label="Cidade destino" value={cidadeDestino} onChange={onDestino} />
      </div>
      {mostraPercurso ? (
        <div className="mt-4">
          <p className="text-sm font-medium text-[#1f2421]">UFs de percurso</p>
          <p className="mt-1 text-xs text-[#5b625f]">Marque as UFs intermediárias entre {ufOrigem} e {ufDestino}, se houver.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {ufsDisponiveis.map((uf) => {
              const ativo = ufsPercurso.includes(uf)
              return (
                <button
                  key={uf}
                  type="button"
                  onClick={() => alternarUf(uf)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    ativo ? 'border-[#1f6b4a] bg-[#e8f5ef] text-[#1f6b4a]' : 'border-[#d8dbd8] bg-white text-[#3d4441] hover:bg-[#f4f5f4]'
                  }`}
                >
                  {uf}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <SelecaoComMais label="Veículo tração" obrigatorio value={veiculoId} onChange={onVeiculo} onAdd={() => onCadastrar('tracao')} onEdit={() => onEditar('tracao')} opcoes={tracao.map((item) => ({ value: item.id, label: `${item.placa} - ${item.uf}` }))} />
        <SelecaoComMais label="Reboque" obrigatorio valores={reboqueIds} maximo={3} onValores={onReboques} onLimite={onLimiteReboque} onAdd={() => onCadastrar('reboque')} onEdit={() => onEditar('reboque')} opcoes={reboques.map((item) => ({ value: item.id, label: `${item.placa} - ${item.uf}` }))} />
        <SelecaoComMais label="Motorista" obrigatorio value={motoristaId} onChange={onMotorista} onAdd={() => onCadastrar('motorista')} onEdit={() => onEditar('motorista')} opcoes={motoristas.map((item) => ({ value: item.id, label: item.nome }))} />
      </div>
      {veiculoId ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <CampoKg
            label={`Tara de ${tracao.find((item) => item.id === veiculoId)?.placa || 'tração'}`}
            value={taraTracao}
            onChange={onTaraTracao}
          />
        </div>
      ) : null}
      {reboqueIds.length > 0 && (
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {reboqueIds.map((id) => {
            const item = reboques.find((reboque) => reboque.id === id)
            if (!item) return null
            const valor = capsReboque[id] ?? (item.capKg ? String(item.capKg).replace('.', ',') : '')
            const tara = tarasReboque[id] ?? (item.taraKg ? String(item.taraKg).replace('.', ',') : '')
            return (
              <div key={id} className="contents">
                <CampoKg label={`Tara de ${item.placa}`} value={tara} onChange={(valorTara) => onTaraReboque(id, valorTara)} />
                <CampoKg label={`Capacidade de ${item.placa}`} value={valor} onChange={(cap) => onCapReboque(id, cap)} />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function CadastroRapido({
  inicial,
  onClose,
  onSalvar,
}: {
  inicial?: MotoristaCadastro
  onClose: () => void
  onSalvar: (item: MotoristaCadastro) => void
}) {
  const [nome, setNome] = useState(inicial?.nome || '')
  const [cpf, setCpf] = useState(inicial?.cpf || '')
  const [erro, setErro] = useState('')

  function salvar() {
    const documento = cpf.replace(/\D/g, '')
    if (nome.trim().length < 2) {
      setErro('Informe o nome do motorista.')
      return
    }
    if (documento.length !== 11) {
      setErro('Informe o CPF do motorista com 11 dígitos.')
      return
    }
    onSalvar({ id: inicial?.id || '', nome: nome.trim(), cpf: documento })
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4" onMouseDown={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-label="Novo motorista" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold">{inicial ? 'Editar motorista' : 'Novo motorista'}</h3>
          <button type="button" aria-label="Fechar cadastro" onClick={onClose} className="rounded-sm opacity-70 hover:opacity-100">
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-4 grid gap-4">
          <Campo label="Nome" required value={nome} onChange={setNome} />
          <Campo label="CPF" required value={cpf} onChange={setCpf} />
        </div>
        {erro && <p className="mt-3 text-sm font-medium text-[#8a1f15]">{erro}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="button" onClick={salvar}>Salvar</Button>
        </div>
      </div>
    </div>
  )
}

function donoDe(veiculo: VeiculoCadastro) {
  if (!veiculo.proprietarioDocumento) return undefined
  return {
    documento: veiculo.proprietarioDocumento,
    nome: veiculo.proprietarioNome,
    rntrc: veiculo.proprietarioRntrc,
    tpProp: veiculo.proprietarioTpProp,
    uf: veiculo.proprietarioUf,
    ie: veiculo.proprietarioIe,
  }
}

function SelecaoComMais({
  label,
  obrigatorio,
  value = '',
  valores,
  maximo,
  onChange,
  onValores,
  onLimite,
  onAdd,
  onEdit,
  opcoes,
}: {
  label: string
  obrigatorio?: boolean
  value?: string
  valores?: string[]
  maximo?: number
  onChange?: (valor: string) => void
  onValores?: (ids: string[]) => void
  onLimite?: () => void
  onAdd: () => void
  onEdit: () => void
  opcoes: { value: string; label: string }[]
}) {
  const [aberto, setAberto] = useState(false)
  const varios = Array.isArray(valores)
  const ids = varios ? valores : value ? [value] : []
  const escolhidas = ids.map((id) => opcoes.find((item) => item.value === id)).filter((item): item is { value: string; label: string } => Boolean(item))
  const restantes = opcoes.filter((item) => !ids.includes(item.value))
  useEffect(() => {
    if (!aberto) return
    function fechar(event: MouseEvent) {
      const alvo = event.target as HTMLElement
      if (!alvo.closest('[data-selecao]')) setAberto(false)
    }
    document.addEventListener('mousedown', fechar)
    return () => document.removeEventListener('mousedown', fechar)
  }, [aberto])

  function escolher(id: string) {
    if (!varios) {
      onChange?.(id)
      setAberto(false)
      return
    }
    if (ids.includes(id)) {
      setAberto(false)
      return
    }
    if (maximo && ids.length >= maximo) {
      onLimite?.()
      setAberto(false)
      return
    }
    onValores?.([...ids, id])
    setAberto(false)
  }

  function remover(id: string) {
    if (!varios) onChange?.('')
    else onValores?.(ids.filter((item) => item !== id))
  }

  return (
    <div data-selecao>
      <span className="text-sm font-semibold">
        {label}
        {obrigatorio ? <span className="text-destructive"> *</span> : null}
      </span>
      <div className="mt-1.5 flex items-start gap-2">
        <div className="relative min-w-0 flex-1">
          <div className="flex min-h-11 flex-wrap items-center gap-1 rounded-lg border border-[#e4e6e4] bg-white px-2 py-1">
            {escolhidas.map((item) => (
              <span key={item.value} className="inline-flex max-w-full items-center gap-1 rounded-md bg-[#eceeed] px-2 py-1 text-sm font-normal text-[#2b2f2d]">
                <span className="truncate">{item.label}</span>
                <button type="button" aria-label={`Remover ${item.label}`} onClick={() => remover(item.value)} className="text-[#5b625f]">
                  <X className="size-3.5" />
                </button>
              </span>
            ))}
            <button type="button" aria-label={`Escolher ${label}`} aria-expanded={aberto} onClick={() => setAberto((atual) => !atual)} className="ml-auto inline-flex size-8 items-center justify-center text-[#5b625f]">
              <ChevronDown className="size-4" />
            </button>
          </div>
          {aberto && (
            <div className="absolute top-full right-0 left-0 z-20 mt-1 max-h-48 overflow-auto rounded-lg border border-[#e4e6e4] bg-white py-1 shadow-lg">
              {restantes.length === 0 ? (
                <p className="px-3 py-2 text-sm text-[#5b625f]">{opcoes.length === 0 ? 'Nenhum cadastro.' : varios ? 'Todos os reboques cadastrados já foram incluídos.' : 'Nenhum outro cadastro.'}</p>
              ) : restantes.map((opcao) => (
                <button key={opcao.value} type="button" onClick={() => escolher(opcao.value)} className="block w-full px-3 py-2 text-left text-sm hover:bg-[#f4f5f4]">
                  {opcao.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex h-11 overflow-hidden rounded-lg border border-[#e4e6e4] bg-white">
          <button type="button" aria-label={`Editar ${label}`} disabled={ids.length === 0} onClick={onEdit} className="inline-flex w-10 items-center justify-center text-[#5b625f] disabled:opacity-40">
            <Pencil className="size-4" />
          </button>
          <button type="button" aria-label={`Cadastrar ${label}`} onClick={onAdd} className="inline-flex w-10 items-center justify-center border-l border-[#e4e6e4] text-[#2b2f2d]">
            <Plus className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

function Campo({ label, value, onChange, required, readOnly }: { label: string; value: string; onChange?: (valor: string) => void; required?: boolean; readOnly?: boolean }) {
  return (
    <label className="block text-sm font-semibold">
      <span>{label}</span>
      {required ? <span className="text-destructive"> *</span> : null}
      <input readOnly={readOnly} value={value} onChange={(event) => onChange?.(event.target.value)} className={`mt-1.5 h-11 w-full rounded-lg border border-[#e4e6e4] px-3 text-sm font-normal outline-none ${readOnly ? 'bg-[#f4f5f4] text-[#5b625f]' : 'bg-white'}`} />
    </label>
  )
}

function CampoKg({ label, value, onChange }: { label: string; value: string; onChange: (valor: string) => void }) {
  return (
    <label className="block text-sm font-semibold">
      {label}<span className="text-destructive"> *</span>
      <span className="mt-1.5 flex h-11 overflow-hidden rounded-lg border border-[#e4e6e4] bg-white focus-within:border-[#1fa34a]">
        <input value={value} onChange={(event) => onChange(event.target.value)} inputMode="decimal" className="min-w-0 flex-1 px-3 text-sm font-normal outline-none" />
        <span className="flex items-center px-3 text-sm font-normal text-[#5b625f]">kg</span>
      </span>
    </label>
  )
}

function CampoPeso({ value, onChange }: { value: string; onChange: (valor: string) => void }) {
  return (
    <label className="block text-sm font-semibold">
      <span>Peso bruto dos produtos</span>
      <span className="text-destructive"> *</span>
      <span className="mt-1.5 flex h-11 overflow-hidden rounded-lg border border-[#1fa34a] bg-white focus-within:ring-2 focus-within:ring-[#1fa34a]/30">
        <input value={value} onChange={(event) => onChange(event.target.value)} className="min-w-0 flex-1 px-3 text-sm font-normal outline-none" />
        <span className="flex items-center border-l border-[#d7e8da] px-3 text-sm font-medium text-[#5b625f]">KG</span>
      </span>
    </label>
  )
}

function idsReboque(salvo: { reboqueIds?: string[]; reboqueId?: string } | undefined) {
  if (salvo?.reboqueIds?.length) return salvo.reboqueIds.slice(0, 3)
  if (salvo?.reboqueId) return [salvo.reboqueId]
  return []
}

function capsIniciais(salvo: { reboqueId?: string; capReboque?: string; capReboques?: Record<string, string> } | undefined) {
  if (salvo?.capReboques) return salvo.capReboques
  if (salvo?.reboqueId && salvo.capReboque) return { [salvo.reboqueId]: salvo.capReboque }
  return {}
}

function rascunhoDe(nota: NotaFiscalEmitida) {
  const manifesto = nota.manifesto
  if (!manifesto || manifesto.status === 'AUTORIZADO' || manifesto.status === 'ENCERRADO' || manifesto.status === 'CANCELADO') return undefined
  return manifesto.rascunho
}

function notasDoRascunho(nota: NotaFiscalEmitida) {
  const ids = rascunhoDe(nota)?.notaIds
  if (!ids?.length) return [nota]
  const todas = lerNotasEmitidas()
  const escolhidas = ids.map((id) => todas.find((item) => item.id === id)).filter((item): item is NotaFiscalEmitida => Boolean(item))
  return escolhidas.length ? escolhidas : [nota]
}

function locaisDaNota(nota: NotaFiscalEmitida, produtores: ProdutorCadastro[], propriedades: PropriedadeCadastro[], clientes: ClienteCadastro[]) {
  const produtor = produtores.find((item) => item.id === nota.produtorId)
  const propriedade = propriedades.find((item) => item.id === nota.propriedadeId)
  const cliente = clientes.find((item) => item.id === nota.clienteId)
  const cidades = cidadesMdfeDaNota(nota, propriedade, produtor, cliente)
  return {
    emitente: produtor?.nome || '—',
    cidadeInicial: nomeCidade(cidades.origem.municipio, cidades.origem.uf),
    cidadeFinal: cidades.destino.municipio
      ? `${nomeCidade(cidades.destino.municipio, cidades.destino.uf)} / ${cidades.destino.uf}`
      : '—',
  }
}

function nomeCidade(municipio: string, uf: string) {
  return buscarMunicipio(municipio, uf)?.nome || municipio || '—'
}

function cidadesMdfeDaNota(
  nota: NotaFiscalEmitida,
  propriedade?: PropriedadeCadastro,
  produtor?: ProdutorCadastro,
  cliente?: ClienteCadastro,
): { origem: { municipio: string; uf: string }; destino: { municipio: string; uf: string } } {
  // 1) Prioriza município/UF do XML da própria NF-e
  const xml = nota.xmlAutorizado ? lerDadosXmlNfe(nota.xmlAutorizado) : null
  const origemXml = xml?.emitente?.municipio
    ? { municipio: xml.emitente.municipio, uf: (xml.emitente.uf || '').toUpperCase() }
    : null
  const destinoXml = xml?.destinatario?.municipio
    ? { municipio: xml.destinatario.municipio, uf: (xml.destinatario.uf || '').toUpperCase() }
    : null

  // 2) Cadastro (cliente tem municipio+uf separados; propriedade só municipioUf)
  const origemCad =
    limparLocal(propriedade?.municipioUf || '') ||
    limparLocal(produtor?.municipio && produtor?.uf ? `${produtor.municipio} - ${produtor.uf}` : '') ||
    limparLocal(produtor?.endereco || '')
  const destinoCad =
    (cliente?.municipio?.trim() && cliente?.uf?.trim()
      ? { municipio: cliente.municipio.trim(), uf: cliente.uf.trim().toUpperCase() }
      : null) || limparLocal(cliente?.municipioUf || '')

  const ufFallback = (origemXml?.uf || origemCad?.uf || produtor?.uf || 'PA').toUpperCase()
  return {
    origem: {
      municipio: origemXml?.municipio || origemCad?.municipio || '',
      uf: origemXml?.uf || origemCad?.uf || ufFallback,
    },
    destino: {
      municipio: destinoXml?.municipio || destinoCad?.municipio || '',
      uf: destinoXml?.uf || destinoCad?.uf || ufFallback,
    },
  }
}

function cidadeValor(municipio: string, uf: string) {
  const limpo = limparLocal(municipio.includes('|') || / - [A-Z]{2}$/i.test(municipio) || municipio.includes('/')
    ? municipio
    : `${municipio}${uf ? ` - ${uf}` : ''}`)
  const mun = limpo?.municipio || municipio.trim()
  const ufFinal = (limpo?.uf || uf || '').trim().toUpperCase()
  if (!mun || !ufFinal) return mun ? `${mun}|${ufFinal || ''}` : ''
  const conhecida = buscarMunicipio(mun, ufFinal)
  return `${conhecida?.nome || mun}|${ufFinal}`
}

/** Corrige rascunhos antigos tipo `Parauapebas - PA|PA`. */
function cidadeValorCorrigido(valor?: string) {
  if (!valor?.trim()) return ''
  const limpo = limparLocal(valor)
  if (!limpo?.municipio || !limpo.uf) return ''
  return cidadeValor(limpo.municipio, limpo.uf)
}

const UFS_BRASIL = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

function limparLocal(valor: string): { municipio: string; uf: string } | null {
  const texto = valor.trim()
  if (!texto) return null
  // Formatos: Nome|UF , Nome/UF , Nome - UF , Nome-UF
  const pipe = texto.lastIndexOf('|')
  if (pipe >= 0) {
    let municipio = texto.slice(0, pipe).trim()
    const uf = texto.slice(pipe + 1).trim().toUpperCase()
    municipio = tirarUfDoNome(municipio, uf)
    if (municipio && /^[A-Z]{2}$/.test(uf)) return { municipio, uf }
  }
  const barra = texto.lastIndexOf('/')
  if (barra >= 0) {
    let municipio = texto.slice(0, barra).trim()
    const uf = texto.slice(barra + 1).trim().toUpperCase()
    municipio = tirarUfDoNome(municipio, uf)
    if (municipio && /^[A-Z]{2}$/.test(uf)) return { municipio, uf }
  }
  const traco = texto.match(/^(.*?)[\s]*[-–][\s]*([A-Za-z]{2})$/)
  if (traco) {
    const municipio = traco[1]!.trim()
    const uf = traco[2]!.toUpperCase()
    if (municipio && UFS_BRASIL.includes(uf as (typeof UFS_BRASIL)[number])) return { municipio, uf }
  }
  return texto ? { municipio: texto, uf: '' } : null
}

function tirarUfDoNome(municipio: string, uf: string) {
  const u = uf.toUpperCase()
  return municipio
    .replace(new RegExp(`\\s*[-–/|]\\s*${u}\\s*$`, 'i'), '')
    .replace(new RegExp(`\\s+${u}\\s*$`, 'i'), '')
    .trim()
}

function partirCidade(valor: string) {
  const limpo = limparLocal(valor)
  if (limpo?.municipio) return limpo
  const barra = valor.lastIndexOf('|')
  if (barra < 0) return { municipio: valor, uf: '' }
  return { municipio: valor.slice(0, barra), uf: valor.slice(barra + 1) }
}

function pesoInicial(nota: NotaFiscalEmitida) {
  const bruto = lerNumero(nota.pesoBruto || nota.pesoLiquido || '')
  return bruto > 0 ? formatarPeso(bruto) : '0,000'
}

function formatarPeso(valor: number) {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
}

function lerNumero(valor: string) {
  const limpo = valor.trim().replace(/\./g, '').replace(',', '.')
  const numero = Number(limpo)
  return Number.isFinite(numero) ? numero : 0
}
