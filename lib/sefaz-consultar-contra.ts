import { prisma } from '@/lib/db'
import { nomeAmbiente, type Ambiente } from '@/lib/ambiente'
import { obterConfiguracaoEmissor } from '@/lib/configuracoes-emissor'
import { traduzirErroCertificado } from '@/lib/nfe/certificado'
import {
  completarXmlNotasResumoDaConta,
  registrarCienciaOperacao,
  sanearNfeRecebidasComXml,
} from '@/lib/nfe/baixar-xml-recebida'
import { consultarDistribuicao } from '@/lib/nfe/distribuicao'
import { mesclarDocumentosNfeRecebida } from '@/lib/nfe-recebida'

/** Cooldown DistDFe após cStat 656 ou ultNSU === maxNSU (SEFAZ / NT). */
const COOLDOWN_DFE_MS = 62 * 60 * 1000
/** Lotes DistDFe por clique — evita timeout; usuário pode clicar de novo. */
const MAX_LOTES_POR_SYNC = 10
/** Ciências 210210 disparadas por lote de DistDFe (novos resNFe). */
const MAX_CIENCIAS_POR_LOTE = 8

function nsuPad(valor: string) {
  return String(valor || '').replace(/\D/g, '').padStart(15, '0').slice(-15)
}

/** Nunca deixa maxNSU "000…0" apagar um ult/max já conhecido. */
function mesclarMaxNsu(...valores: Array<string | null | undefined>) {
  let melhor = 0
  for (const v of valores) {
    const n = Number(nsuPad(v || ''))
    if (Number.isFinite(n) && n > melhor) melhor = n
  }
  return nsuPad(String(melhor))
}

function formatarHoraLiberacao(ate: Date): string {
  return ate.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Belem',
  })
}

function mensagemCooldown(ultNSU: string, maxNSU: string, liberadoEm: Date): string {
  const ult = nsuPad(ultNSU)
  const max = mesclarMaxNsu(maxNSU, ult)
  return `SEFAZ já sincronizada até o NSU atual (${ult} de ${max}). Nova consulta liberada às ${formatarHoraLiberacao(liberadoEm)}.`
}

async function lerCursor(contaId: string, documento: string, ambiente: Ambiente) {
  return prisma.dfeNsuCursor.findUnique({
    where: {
      contaId_documento_ambiente: { contaId, documento, ambiente },
    },
  })
}

async function gravarCursor(dado: {
  contaId: string
  documento: string
  ambiente: Ambiente
  ultNSU: string
  maxNSU: string
  cStat: string
}) {
  return prisma.dfeNsuCursor.upsert({
    where: {
      contaId_documento_ambiente: {
        contaId: dado.contaId,
        documento: dado.documento,
        ambiente: dado.ambiente,
      },
    },
    create: {
      contaId: dado.contaId,
      documento: dado.documento,
      ambiente: dado.ambiente,
      ultNSU: nsuPad(dado.ultNSU),
      maxNSU: nsuPad(dado.maxNSU),
      cStat: dado.cStat,
      consultadoEm: new Date(),
    },
    update: {
      ultNSU: nsuPad(dado.ultNSU),
      maxNSU: nsuPad(dado.maxNSU),
      cStat: dado.cStat,
      consultadoEm: new Date(),
    },
  })
}

/** Persiste NSU + cooldown DistDFe na configuração fiscal da conta (nunca reinicia do 0). */
async function persistirEstadoDfeConta(
  contaId: string,
  patch: {
    ultNSU?: string
    maxNSU?: string
    bloquear?: boolean
  },
): Promise<{ ultNSU: string; maxNSU: string; dfeBloqueadoAte: Date | null }> {
  const atual = await prisma.configuracaoEmissor.findUnique({ where: { id: contaId } })
  const ultNSU = mesclarMaxNsu(atual?.ultNsuDfe, patch.ultNSU)
  const maxNSU = mesclarMaxNsu(atual?.maxNsuDfe, patch.maxNSU, ultNSU)
  const dfeBloqueadoAte = patch.bloquear
    ? new Date(Date.now() + COOLDOWN_DFE_MS)
    : (atual?.dfeBloqueadoAte ?? null)

  await prisma.configuracaoEmissor.update({
    where: { id: contaId },
    data: {
      ultNsuDfe: ultNSU,
      maxNsuDfe: maxNSU,
      ...(patch.bloquear ? { dfeBloqueadoAte } : {}),
    },
  })

  return { ultNSU, maxNSU, dfeBloqueadoAte: patch.bloquear ? dfeBloqueadoAte : (atual?.dfeBloqueadoAte ?? null) }
}

/** Se a config ainda está em NSU 0, semeia a partir do maior cursor DistDFe da conta. */
async function semearNsuDaContaSeVazio(contaId: string, ambiente: Ambiente) {
  const cfg = await prisma.configuracaoEmissor.findUnique({ where: { id: contaId } })
  if (!cfg) return
  if (Number(nsuPad(cfg.ultNsuDfe)) > 0 || Number(nsuPad(cfg.maxNsuDfe)) > 0) return

  const cursores = await prisma.dfeNsuCursor.findMany({
    where: { contaId, ambiente },
    select: { ultNSU: true, maxNSU: true },
  })
  if (cursores.length === 0) return

  const ultNSU = mesclarMaxNsu(...cursores.map((c) => c.ultNSU))
  const maxNSU = mesclarMaxNsu(...cursores.map((c) => c.maxNSU), ultNSU)
  if (Number(ultNSU) === 0 && Number(maxNSU) === 0) return

  await prisma.configuracaoEmissor.update({
    where: { id: contaId },
    data: { ultNsuDfe: ultNSU, maxNsuDfe: maxNSU },
  })
}

function formatarMsgSefaz(dado: {
  cStat: string
  xMotivo?: string
  novas: number
  ultNSU: string
  maxNSU: string
  minutosRestantes?: number
  ciencias?: number
  liberadoEm?: Date | null
}) {
  const ult = nsuPad(dado.ultNSU)
  const max = mesclarMaxNsu(dado.maxNSU, dado.ultNSU)
  const nsuTxt = `NSU ${ult} de ${max}`
  if (dado.cStat === '656') {
    if (dado.liberadoEm) {
      return `SEFAZ (cStat 656): consumo indevido · ${mensagemCooldown(ult, max, dado.liberadoEm)}`
    }
    const min = Math.max(1, dado.minutosRestantes || 62)
    return `SEFAZ (cStat 656): Aguarde ${min} min para nova consulta · ${nsuTxt}`
  }
  if (dado.cStat === '137') {
    return `SEFAZ (cStat 137): sem documentos novos · ${nsuTxt}`
  }
  if (dado.cStat === '138') {
    const partes = [`${dado.novas} ${dado.novas === 1 ? 'nota importada' : 'notas importadas'}`]
    if (dado.ciencias && dado.ciencias > 0) {
      partes.push(`${dado.ciencias} ciência(s) 210210`)
    }
    return `SEFAZ (cStat 138): ${partes.join(' · ')} · ${nsuTxt}`
  }
  const motivo = (dado.xMotivo || '').trim()
  return `SEFAZ (cStat ${dado.cStat || '?'}): ${motivo || 'consulta concluída'} · ${nsuTxt}`
}

/**
 * Consulta DistDFe na SEFAZ (Produção / tpAmb=1) e grava NF-e recebidas no SQLite (`NfeRecebida`).
 * Somente por ação manual — sem polling automático.
 * NSU + cooldown de 62 min ficam em `ConfiguracaoEmissor` (por contaId).
 * Cursor por produtor permanece em `DfeNsuCursor` para não reiniciar DistDFe do NSU 0.
 */
export async function sincronizarNotasContraSefaz(opcoes: {
  /** DistDFe de notas contra o produtor: default e recomendado = produção. */
  ambiente?: Ambiente
  produtorId?: string
  /** Obrigatório — só consulta produtores desta conta. */
  contaId: string
  /** Override do teto de lotes (1–20). */
  maxLotes?: number
}) {
  const ambiente: Ambiente =
    opcoes?.ambiente === 'homologacao' ? 'homologacao' : 'producao'
  const contaId = opcoes.contaId
  if (!contaId) {
    return {
      ok: false,
      erro: true,
      bloqueado: false,
      mensagem: 'contaId é obrigatório para consultar a SEFAZ.',
      novas: 0,
      cStat: '',
      xMotivo: '',
      ultNSU: '',
      maxNSU: '',
      liberadoEm: null as string | null,
    }
  }
  const maxLotes = Math.max(
    1,
    Math.min(20, Number(opcoes.maxLotes) || MAX_LOTES_POR_SYNC),
  )

  // Garante linha da config fiscal e semeia NSU a partir dos cursores se necessário.
  await obterConfiguracaoEmissor(contaId)
  await semearNsuDaContaSeVazio(contaId, ambiente)

  const cfg = await prisma.configuracaoEmissor.findUnique({ where: { id: contaId } })
  const bloqueadoAte = cfg?.dfeBloqueadoAte ?? null
  const ultConta = nsuPad(cfg?.ultNsuDfe || '')
  const maxConta = mesclarMaxNsu(cfg?.maxNsuDfe, ultConta)

  if (bloqueadoAte && bloqueadoAte.getTime() > Date.now()) {
    const avisosCooldown: string[] = [mensagemCooldown(ultConta, maxConta, bloqueadoAte)]
    let xmlCompletosCooldown = 0
    // Sem DistDFe: ainda tenta completar XML de resumos já gravados (consChNFe / local).
    const produtoresCooldown = await prisma.produtor.findMany({
      where: {
        ativo: true,
        contaId,
        ...(opcoes.produtorId ? { id: opcoes.produtorId } : {}),
      },
    })
    for (const produtor of produtoresCooldown.filter(
      (p) => Boolean(p.certificadoPfx?.trim()) && Boolean(p.certificadoSenha?.trim()),
    )) {
      try {
        const r = await completarXmlNotasResumoDaConta({
          contaId,
          produtorId: produtor.id,
          certificadoPfx: produtor.certificadoPfx!,
          certificadoSenha: produtor.certificadoSenha!,
          documento: produtor.documento,
          uf: produtor.uf || 'PA',
          ambiente,
          limite: 20,
        })
        xmlCompletosCooldown += r.baixadas + (r.saneadas || 0)
      } catch {
        /* cooldown: não falha a resposta informativa */
      }
    }
    if (xmlCompletosCooldown > 0) {
      avisosCooldown.push(
        `${xmlCompletosCooldown} XML ${xmlCompletosCooldown === 1 ? 'completo' : 'completos'} liberado(s) sem nova DistDFe`,
      )
    }
    return {
      ok: true,
      erro: false,
      bloqueado: true,
      novas: 0,
      xmlCompletos: xmlCompletosCooldown,
      ciencias: 0,
      lotes: 0,
      aindaHaBacklog: false,
      cStat: 'COOLDOWN',
      xMotivo: 'Consulta DistDFe em cooldown',
      ultNSU: ultConta,
      maxNSU: maxConta,
      minutosRestantes: Math.max(1, Math.ceil((bloqueadoAte.getTime() - Date.now()) / 60000)),
      liberadoEm: bloqueadoAte.toISOString(),
      mensagem: avisosCooldown.join(' · '),
    }
  }

  const produtores = await prisma.produtor.findMany({
    where: {
      ativo: true,
      contaId,
      ...(opcoes.produtorId ? { id: opcoes.produtorId } : {}),
    },
  })
  const comCert = produtores.filter(
    (p) => Boolean(p.certificadoPfx?.trim()) && Boolean(p.certificadoSenha?.trim()),
  )
  if (comCert.length === 0) {
    return {
      ok: false,
      erro: true,
      bloqueado: false,
      mensagem: 'Cadastre o certificado A1 do produtor para buscar as notas emitidas contra ele.',
      novas: 0,
      cStat: '',
      xMotivo: '',
      ultNSU: ultConta,
      maxNSU: maxConta,
      liberadoEm: null as string | null,
    }
  }

  let novas = 0
  let xmlCompletos = 0
  let ciencias = 0
  let lotesOk = 0
  let aindaHaBacklog = false
  let ultimoCStat = ''
  let ultimoXMotivo = ''
  let ultimoUltNSU = ultConta
  let ultimoMaxNSU = maxConta
  let minutosRestantes656 = 0
  let liberadoEmIso: string | null = null
  let bloqueado = false
  const avisos: string[] = []
  let erro = false

  // Corrige NF-e que já tinham procNFe mas ficaram marcadas como "Aguardando XML".
  try {
    const saneadas = await sanearNfeRecebidasComXml(contaId)
    if (saneadas > 0) {
      xmlCompletos += saneadas
      avisos.push(
        `${saneadas} NF-e já tinham XML completo e foram liberadas para triagem.`,
      )
    }
  } catch {
    /* não bloqueia DistDFe */
  }

  for (const produtor of comCert) {
    // Se esta rodada já ativou cooldown (656 / NSU em dia), não dispara mais DistDFe.
    if (bloqueado) break

    const validadeFmt =
      produtor.vencimento ||
      (produtor.certificadoValidade
        ? produtor.certificadoValidade.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
        : null)
    const ctxCert = { nomeProdutor: produtor.nome, validadeFim: validadeFmt }

    try {
      const documento = produtor.documento.replace(/\D/g, '')
      const cursor = await lerCursor(contaId, documento, ambiente)

      let ultNSU = nsuPad(cursor?.ultNSU || '000000000000000')
      let maxNSU = mesclarMaxNsu(cursor?.maxNSU, ultNSU)
      let nsuEmDia = false
      let lotesProdutor = 0
      let novasProdutor = 0
      let cienciasProdutor = 0
      let ultimoRetornoCStat = ''
      let ultimoRetornoMotivo = ''

      for (let lote = 0; lote < maxLotes; lote += 1) {
        const retorno = await consultarDistribuicao({
          certificadoPfx: produtor.certificadoPfx!,
          certificadoSenha: produtor.certificadoSenha!,
          documento: produtor.documento,
          uf: produtor.uf || 'PA',
          ultNSU,
          ambiente,
        })

        ultimoRetornoCStat = retorno.cStat || ''
        ultimoRetornoMotivo = retorno.xMotivo || ''
        ultimoCStat = ultimoRetornoCStat
        ultimoXMotivo = ultimoRetornoMotivo

        if (!retorno.cStat) {
          avisos.push(
            /Senha|expir|TLS|SSL|certificado|\.pfx/i.test(retorno.xMotivo)
              ? traduzirErroCertificado(new Error(retorno.xMotivo), ctxCert)
              : `${produtor.nome}: ${retorno.xMotivo}`,
          )
          erro = true
          break
        }

        ultNSU = nsuPad(retorno.ultNSU || ultNSU)
        maxNSU = mesclarMaxNsu(maxNSU, retorno.maxNSU, retorno.ultNSU, ultNSU)
        await gravarCursor({
          contaId,
          documento,
          ambiente,
          ultNSU,
          maxNSU,
          cStat: retorno.cStat,
        })

        const nsuAlinhado = Number(ultNSU) >= Number(maxNSU)
        // 656: cooldown imediato da conta. ult===max: grava NSU agora;
        // o cooldown de “sem docs novos” é aplicado ao fim se não houver backlog.
        const estadoConta = await persistirEstadoDfeConta(contaId, {
          ultNSU,
          maxNSU,
          bloquear: retorno.cStat === '656',
        })
        if (retorno.cStat === '656' && estadoConta.dfeBloqueadoAte) {
          bloqueado = true
          liberadoEmIso = estadoConta.dfeBloqueadoAte.toISOString()
          minutosRestantes656 = Math.max(
            1,
            Math.ceil((estadoConta.dfeBloqueadoAte.getTime() - Date.now()) / 60000),
          )
        }

        if (retorno.docsIgnorados > 0) {
          avisos.push(
            `${produtor.nome}: ${retorno.docsIgnorados} doc(s) DistDFe ignorado(s) neste lote (evento/gzip/não-NF-e).`,
          )
        }
        const mesclado = await mesclarDocumentosNfeRecebida(
          produtor.id,
          contaId,
          retorno.documentos,
        )
        novas += mesclado.novas
        novasProdutor += mesclado.novas
        ultimoUltNSU = ultNSU
        ultimoMaxNSU = maxNSU
        lotesProdutor += 1
        lotesOk += 1

        // Ciência 210210 automática para cada resNFe novo (libera procNFe nas próximas consultas)
        const candidatos = mesclado.novosResumos.slice(0, MAX_CIENCIAS_POR_LOTE)
        for (const item of candidatos) {
          try {
            const r = await registrarCienciaOperacao({
              certificadoPfx: produtor.certificadoPfx!,
              certificadoSenha: produtor.certificadoSenha!,
              documento: produtor.documento,
              chave: item.chave,
              ambiente,
              contaId,
              nfeRecebidaId: item.id,
            })
            if (r.autorizado) {
              cienciasProdutor += 1
              ciencias += 1
            }
          } catch {
            // não interrompe o DistDFe por falha pontual de evento
          }
        }

        if (retorno.cStat === '656') {
          avisos.push(
            formatarMsgSefaz({
              cStat: '656',
              novas: novasProdutor,
              ultNSU,
              maxNSU,
              minutosRestantes: minutosRestantes656 || 62,
              liberadoEm: estadoConta.dfeBloqueadoAte,
            }),
          )
          // 656 com NSU em dia = informativo; com backlog = erro.
          erro = !nsuAlinhado
          if (!nsuAlinhado) aindaHaBacklog = true
          break
        }

        if (retorno.cStat !== '138') {
          if (retorno.cStat === '137') {
            nsuEmDia = true
            avisos.push(
              formatarMsgSefaz({
                cStat: '137',
                novas: novasProdutor,
                ultNSU,
                maxNSU,
              }),
            )
          } else {
            avisos.push(
              formatarMsgSefaz({
                cStat: retorno.cStat,
                xMotivo: retorno.xMotivo,
                novas: novasProdutor,
                ultNSU,
                maxNSU,
              }),
            )
            erro = !retorno.ok
          }
          break
        }

        // 138 com ult === max: fila esgotada neste produtor.
        if (nsuAlinhado) {
          nsuEmDia = true
          avisos.push(
            formatarMsgSefaz({
              cStat: '138',
              novas: novasProdutor,
              ultNSU,
              maxNSU,
              ciencias: cienciasProdutor,
            }),
          )
          break
        }
      }

      if (!nsuEmDia && Number(ultNSU) < Number(maxNSU) && !bloqueado) {
        aindaHaBacklog = true
        avisos.push(
          formatarMsgSefaz({
            cStat: ultimoRetornoCStat || '138',
            xMotivo: `sincronização parcial (${lotesProdutor} lote(s)) — clique de novo para continuar`,
            novas: novasProdutor,
            ultNSU,
            maxNSU,
            ciencias: cienciasProdutor,
          }),
        )
      }

      // Com NSU em dia (ou após lotes), tenta baixar procNFe completo dos resumos.
      if (nsuEmDia || lotesProdutor > 0) {
        try {
          const r = await completarXmlNotasResumoDaConta({
            contaId,
            produtorId: produtor.id,
            certificadoPfx: produtor.certificadoPfx!,
            certificadoSenha: produtor.certificadoSenha!,
            documento: produtor.documento,
            uf: produtor.uf || 'PA',
            ambiente,
            limite: 12,
          })
          xmlCompletos += r.baixadas + (r.saneadas || 0)
          if (r.saneadas > 0) {
            avisos.push(`${r.saneadas} NF-e com XML local liberada(s) para triagem.`)
          }
          if (r.tentadas > r.baixadas) {
            avisos.push(
              `${produtor.nome}: ${r.tentadas - r.baixadas} nota(s) ainda só com resumo na SEFAZ. ` +
                `Com outro sistema no mesmo certificado, use Importar XML ou “Baixar XML” após a Ciência.`,
            )
          }
        } catch (falha) {
          avisos.push(traduzirErroCertificado(falha, ctxCert))
        }
      }
    } catch (falhaProdutor) {
      avisos.push(traduzirErroCertificado(falhaProdutor, ctxCert))
      erro = true
    }
  }

  // Sem backlog e sem 656 já aplicado: ultNSU === maxNSU → cooldown 62 min na conta.
  if (!bloqueado && !aindaHaBacklog && lotesOk > 0) {
    const estadoFinal = await persistirEstadoDfeConta(contaId, {
      ultNSU: ultimoUltNSU,
      maxNSU: ultimoMaxNSU,
      bloquear: true,
    })
    if (estadoFinal.dfeBloqueadoAte) {
      bloqueado = true
      liberadoEmIso = estadoFinal.dfeBloqueadoAte.toISOString()
      minutosRestantes656 = Math.max(
        1,
        Math.ceil((estadoFinal.dfeBloqueadoAte.getTime() - Date.now()) / 60000),
      )
      avisos.push(mensagemCooldown(ultimoUltNSU, ultimoMaxNSU, estadoFinal.dfeBloqueadoAte))
    }
  }

  const mensagemPrincipal =
    avisos.length > 0
      ? avisos.join(' · ')
      : `Não há notas novas contra o produtor na SEFAZ de ${nomeAmbiente(ambiente)}.`

  if (novas > 0 || xmlCompletos > 0) {
    const extra: string[] = []
    if (xmlCompletos > 0) {
      extra.push(
        `${xmlCompletos} XML ${xmlCompletos === 1 ? 'completo' : 'completos'} liberado(s)`,
      )
    }
    if (aindaHaBacklog) extra.push('ainda há documentos na fila — sincronize de novo')
    return {
      ok: true,
      erro: false,
      bloqueado,
      novas,
      xmlCompletos,
      ciencias,
      lotes: lotesOk,
      aindaHaBacklog: aindaHaBacklog && !bloqueado,
      cStat: ultimoCStat,
      xMotivo: ultimoXMotivo,
      ultNSU: ultimoUltNSU,
      maxNSU: ultimoMaxNSU,
      minutosRestantes: minutosRestantes656 || undefined,
      liberadoEm: liberadoEmIso,
      mensagem: extra.length ? `${mensagemPrincipal} · ${extra.join(' · ')}.` : mensagemPrincipal,
    }
  }

  return {
    ok: !erro,
    erro,
    bloqueado,
    novas: 0,
    xmlCompletos: 0,
    ciencias,
    lotes: lotesOk,
    aindaHaBacklog: aindaHaBacklog && !bloqueado,
    cStat: ultimoCStat,
    xMotivo: ultimoXMotivo,
    ultNSU: ultimoUltNSU,
    maxNSU: ultimoMaxNSU,
    minutosRestantes: minutosRestantes656 || undefined,
    liberadoEm: liberadoEmIso,
    mensagem: mensagemPrincipal,
  }
}
