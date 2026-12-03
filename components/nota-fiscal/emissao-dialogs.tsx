'use client'

import { ClienteRapidoDialog } from './cliente-rapido-dialog'
import { ProductDialog } from './product-dialog'
import { TransferenciaDialog } from './transferencia-dialog'
import { VisualizarNotaDialog } from './visualizar-nota-dialog'
import {
  CAD_CLIENTES_KEY,
  clientesIniciais,
  clientesParaOpcoes,
  loadCadastro,
} from './types'
import { garantirDestinatarioTransferencia, type EmissaoNotaApi } from './use-emissao-nota'

/** Dialogs fora do form `hidden` — necessários no wizard mobile. */
export function EmissaoDialogs({ api }: { api: EmissaoNotaApi }) {
  const {
    dialogOpen, setDialogOpen,
    editing,
    operacao, natureza,
    saveProduct,
    clienteRapidoAberto, setClienteRapidoAberto,
    onClienteCriado,
    transferenciaAberta, setTransferenciaAberta,
    cadPropriedades,
    cadProdutores,
    cadClientes,
    setCadClientes,
    setOpcoesClientes,
    produtor,
    propriedade, setPropriedade,
    destinoPropriedade, setDestinoPropriedade,
    setCliente,
    preview, setPreview,
    emitindo, erroEmissao, setErroEmissao,
    emitirRascunho,
  } = api

  return (
    <>
      <ProductDialog open={dialogOpen} onOpenChange={setDialogOpen} produto={editing} tipoNota={operacao} cfopNota={natureza} onSave={saveProduct} />
      <ClienteRapidoDialog
        open={clienteRapidoAberto}
        onClose={() => setClienteRapidoAberto(false)}
        onCriado={onClienteCriado}
      />
      <TransferenciaDialog
        key={String(transferenciaAberta)}
        open={transferenciaAberta}
        propriedades={cadPropriedades}
        origemInicial={propriedade}
        destinoInicial={destinoPropriedade}
        onOpenChange={setTransferenciaAberta}
        onConfirm={(origem, destino) => {
          setPropriedade(origem)
          setDestinoPropriedade(destino)
          const emitente = cadProdutores.find((item) => item.id === produtor) || cadProdutores[0]
          const propDestino = cadPropriedades.find((item) => item.id === destino)
          if (emitente && propDestino) {
            const clienteId = garantirDestinatarioTransferencia({
              produtor: emitente,
              destino: propDestino,
              clientes: cadClientes,
            })
            const atualizados = loadCadastro(CAD_CLIENTES_KEY, clientesIniciais)
            setCadClientes(atualizados)
            setOpcoesClientes(clientesParaOpcoes(atualizados))
            setCliente(clienteId)
          }
          setTransferenciaAberta(false)
        }}
      />
      <VisualizarNotaDialog
        open={preview !== null}
        pdfUrl={preview?.url ?? null}
        nomeArquivo={preview?.nota.id ?? 'danfe'}
        emitindo={emitindo}
        aviso={erroEmissao}
        onOpenChange={(aberto) => {
          if (!aberto) {
            if (preview?.url) URL.revokeObjectURL(preview.url)
            setPreview(null)
            setErroEmissao(null)
          }
        }}
        onEmitir={() => void emitirRascunho()}
      />
    </>
  )
}
