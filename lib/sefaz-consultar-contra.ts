import { prisma } from '@/lib/db'
import { nomeAmbiente, type Ambiente } from '@/lib/ambiente'
import { traduzirErroCertificado } from '@/lib/nfe/certificado'
import {
  completarXmlNotasResumoDaConta,
  registrarCienciaOperacao,
} from '@/lib/nfe/baixar-xml-recebida'
import { consultarDistribuicao } from '@/lib/nfe/distribuicao'
import { mesclarDocumentosNfeRecebida } from '@/lib/nfe-recebida'

/** Bloqueio após cStat 656 (consumo indevido) — 1 hora. */
const ESPERA_656_MS = 60 * 60 * 1000
/** Após 137 (sem documentos) com NSU em dia — throttle curto para não perder notas novas. */
const ESPERA_137_MS = 5 * 60 * 1000
/** Lotes DistDFe por clique — evita timeout; usuário pode clicar de novo. */
const MAX_LOTES_POR_SYNC = 10
/** Ciências 210210 disparadas por lote de DistDFe (novos resNFe). */
const MAX_CIENCIAS_POR_LOTE = 8

function nsuPad(valor: string) {
  return String(valor || '').replace(/\D/g, '').padStart(15, '0').slice(-15)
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

function tempoDeEspera(cursor: {
  consultadoEm: Date
  cStat: string
  ultNSU: string
  maxNSU: string
} | null) {
  if (!cursor) return 0
  const temBacklog = Number(cursor.ultNSU) < Number(cursor.maxNSU)
  // Catch-up com 138: nunca espera.
  if (cursor.cStat === '138' && temBacklog) return 0
  // 656 = consumo indevido: sempre 1 hora (mesmo com backlog).
  if (cursor.cStat === '656') {
    const restante = ESPERA_656_MS - (Date.now() - cursor.consultadoEm.getTime())
    return restante > 0 ? restante : 0
  }
  // 137 = sem novos: throttle curto (5 min) só quando NSU já está em dia.
  if (cursor.cStat === '137' && !temBacklog) {
    const restante = ESPERA_137_MS - (Date.now() - cursor.consultadoEm.getTime())
    return restante > 0 ? restante : 0
  }
  return 0
}

function formatarMsgSefaz(dado: {
  cStat: string
  xMotivo?: string
  novas: number
  ultNSU: string
  maxNSU: string
  minutosRestantes?: number
  ciencias?: number
}) {
  const nsuTxt = `NSU ${nsuPad(dado.ultNSU)} de ${nsuPad(dado.maxNSU)}`
  if (dado.cStat === '656') {
    const min = Math.max(1, dado.minutosRestantes || 60)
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
 * Usa o certificado A1 (PFX + senha) de cada produtor ativo no Prisma.
 * O último NSU fica em `DfeNsuCursor` por **contaId + documento + ambiente** (nunca global).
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
      mensagem: 'contaId é obrigatório para consultar a SEFAZ.',
      novas: 0,
      cStat: '',
      xMotivo: '',
      ultNSU: '',
      maxNSU: '',
    }
  }
  const maxLotes = Math.max(
    1,
    Math.min(20, Number(opcoes.maxLotes) || MAX_LOTES_POR_SYNC),
  )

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
      mensagem: 'Cadastre o certificado A1 do produtor para buscar as notas emitidas contra ele.',
      novas: 0,
      cStat: '',
      xMotivo: '',
      ultNSU: '',
      maxNSU: '',
    }
  }

  let novas = 0
  let xmlCompletos = 0
  let ciencias = 0
  let lotesOk = 0
  let aindaHaBacklog = false
  let ultimoCStat = ''
  let ultimoXMotivo = ''
  let ultimoUltNSU = ''
  let ultimoMaxNSU = ''
  let minutosRestantes656 = 0
  const avisos: string[] = []
  let erro = false

  for (const produtor of comCert) {
    const validadeFmt =
      produtor.vencimento ||
      (produtor.certificadoValidade
        ? produtor.certificadoValidade.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
        : null)
    const ctxCert = { nomeProdutor: produtor.nome, validadeFim: validadeFmt }

    try {
      const documento = produtor.documento.replace(/\D/g, '')
      const cursor = await lerCursor(contaId, documento, ambiente)
      const espera = tempoDeEspera(cursor)
      if (espera > 0) {
        const min = Math.max(1, Math.ceil(espera / 60000))
        const ult = cursor?.ultNSU || '000000000000000'
        const max = cursor?.maxNSU || ult
        ultimoCStat = cursor?.cStat || ''
        ultimoUltNSU = ult
        ultimoMaxNSU = max
        if (cursor?.cStat === '656') {
          minutosRestantes656 = min
          avisos.push(
            formatarMsgSefaz({
              cStat: '656',
              novas: 0,
              ultNSU: ult,
              maxNSU: max,
              minutosRestantes: min,
            }),
          )
          erro = true
        } else {
          avisos.push(
            `A SEFAZ de ${nomeAmbiente(ambiente)} já foi consultada. Próxima busca em ${min} min · NSU ${nsuPad(ult)} de ${nsuPad(max)}.`,
          )
        }
        if (cursor && Number(cursor.ultNSU) < Number(cursor.maxNSU)) aindaHaBacklog = true
        // Enquanto espera DistDFe, ainda registra Ciência / tenta XML de resumos já gravados.
        try {
          const r = await completarXmlNotasResumoDaConta({
            contaId,
            produtorId: produtor.id,
            certificadoPfx: produtor.certificadoPfx!,
            certificadoSenha: produtor.certificadoSenha!,
            documento: produtor.documento,
            uf: produtor.uf || 'PA',
            ambiente,
            limite: 5,
          })
          xmlCompletos += r.baixadas
        } catch (falhaXml) {
          avisos.push(traduzirErroCertificado(falhaXml, ctxCert))
        }
        continue
      }

      let ultNSU = cursor?.ultNSU || '000000000000000'
      let maxNSU = cursor?.maxNSU || ultNSU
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

        await gravarCursor({
          contaId,
          documento,
          ambiente,
          ultNSU: retorno.ultNSU || ultNSU,
          maxNSU: retorno.maxNSU || retorno.ultNSU || ultNSU,
          cStat: retorno.cStat,
        })

        const mesclado = await mesclarDocumentosNfeRecebida(
          produtor.id,
          contaId,
          retorno.documentos,
        )
        novas += mesclado.novas
        novasProdutor += mesclado.novas
        ultNSU = retorno.ultNSU || ultNSU
        maxNSU = retorno.maxNSU || maxNSU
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
          minutosRestantes656 = 60
          avisos.push(
            formatarMsgSefaz({
              cStat: '656',
              novas: novasProdutor,
              ultNSU,
              maxNSU,
              minutosRestantes: 60,
            }),
          )
          erro = true
          if (Number(ultNSU) < Number(maxNSU)) aindaHaBacklog = true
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
        if (Number(retorno.ultNSU) >= Number(retorno.maxNSU)) {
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

      if (!nsuEmDia && Number(ultNSU) < Number(maxNSU)) {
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

      // Com NSU em dia, tenta baixar procNFe completo dos resumos (ciência + consChNFe)
      if (nsuEmDia) {
        try {
          const r = await completarXmlNotasResumoDaConta({
            contaId,
            produtorId: produtor.id,
            certificadoPfx: produtor.certificadoPfx!,
            certificadoSenha: produtor.certificadoSenha!,
            documento: produtor.documento,
            uf: produtor.uf || 'PA',
            ambiente,
            limite: 8,
          })
          xmlCompletos += r.baixadas
          if (r.tentadas > r.baixadas) {
            avisos.push(
              `${produtor.nome}: ${r.tentadas - r.baixadas} nota(s) ainda em resumo. Use “Baixar XML” ou sincronize de novo.`,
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
      novas,
      xmlCompletos,
      ciencias,
      lotes: lotesOk,
      aindaHaBacklog,
      cStat: ultimoCStat,
      xMotivo: ultimoXMotivo,
      ultNSU: ultimoUltNSU,
      maxNSU: ultimoMaxNSU,
      minutosRestantes: minutosRestantes656 || undefined,
      mensagem: extra.length ? `${mensagemPrincipal} · ${extra.join(' · ')}.` : mensagemPrincipal,
    }
  }

  return {
    ok: !erro,
    erro,
    novas: 0,
    xmlCompletos: 0,
    ciencias,
    lotes: lotesOk,
    aindaHaBacklog,
    cStat: ultimoCStat,
    xMotivo: ultimoXMotivo,
    ultNSU: ultimoUltNSU,
    maxNSU: ultimoMaxNSU,
    minutosRestantes: minutosRestantes656 || undefined,
    mensagem: mensagemPrincipal,
  }
}
