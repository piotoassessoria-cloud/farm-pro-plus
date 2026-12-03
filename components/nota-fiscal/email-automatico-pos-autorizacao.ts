import { mensagemDePayload, mensagemErroCatch, mensagemErroResposta } from '@/lib/api-cliente'
import { carregarContador, smtpPronto } from '@/lib/contador'
import {
  CAD_CLIENTES_KEY,
  clientesIniciais,
  loadCadastro,
  type ClienteCadastro,
  type NotaFiscalEmitida,
} from './types'

/**
 * Após autorização em produção, envia XML + DANFE ao comprador (e cópias informadas).
 * Silencioso se SMTP/e-mail não estiverem configurados.
 */
export async function dispararEmailAutomaticoPosAutorizacao(
  nota: NotaFiscalEmitida,
  extras?: { transportadorEmail?: string; emitenteNome?: string },
): Promise<{ enviado: boolean; destino?: string[]; aviso?: string }> {
  if (nota.ambiente !== 'producao' || nota.status !== 'AUTORIZADA' || !nota.xmlAutorizado) {
    return { enviado: false }
  }

  const contador = await carregarContador()
  if (!smtpPronto(contador)) {
    return { enviado: false, aviso: 'E-mail automático ignorado: SMTP do contador não está configurado.' }
  }

  const clientes = loadCadastro<ClienteCadastro>(CAD_CLIENTES_KEY, clientesIniciais)
  const cliente = clientes.find((item) => item.id === nota.clienteId)
  const destinatarios = [cliente?.email || ''].filter(Boolean)
  const copias = [extras?.transportadorEmail || ''].filter(Boolean)

  if (destinatarios.length === 0 && copias.length === 0 && !contador.email) {
    return { enviado: false, aviso: 'E-mail automático ignorado: destinatário sem e-mail cadastrado.' }
  }

  try {
    const resposta = await fetch('/api/sefaz/enviar-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        xml: nota.xmlAutorizado,
        numeroNota: nota.numeroNota,
        serie: nota.serie,
        chaveAcesso: nota.chaveAcesso,
        emitente: extras?.emitenteNome,
        destinatarioNome: cliente?.nome,
        valorTotal: nota.total,
        protocolo: nota.protocolo,
        destinatarios,
        copias,
        smtp: {
          host: contador.host.trim(),
          porta: Number(contador.porta),
          usuario: contador.usuario.trim(),
          senha: contador.senha,
          remetente: (contador.remetente || contador.usuario).trim(),
        },
      }),
    })
    const json = (await resposta.json().catch(() => null)) as { ok?: boolean; erro?: string; destinatarios?: string[] } | null
    if (!resposta.ok || !json?.ok) {
      const aviso =
        mensagemDePayload(json) ||
        (await mensagemErroResposta(resposta, 'Falha no e-mail automático.'))
      return { enviado: false, aviso }
    }
    return { enviado: true, destino: json.destinatarios }
  } catch (erro) {
    return { enviado: false, aviso: mensagemErroCatch(erro, 'Não foi possível enviar o e-mail automático.') }
  }
}
