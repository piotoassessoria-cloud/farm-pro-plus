import { exigirSessao } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { jsonErro } from '@/lib/api-resposta'
import {
  consultarCtePorChave,
  modeloDaChave,
  MSG_CTE_XML_BLOQUEADO,
} from '@/lib/cte/distribuicao'
import { importarCteXml } from '@/lib/cte/importar'
import { traduzirErroCertificado } from '@/lib/nfe/certificado'

function normalizarChaves(corpo: unknown): string[] {
  if (!corpo || typeof corpo !== 'object') return []
  const obj = corpo as { chave?: unknown; chaves?: unknown }
  const lista: string[] = []
  if (typeof obj.chave === 'string') lista.push(obj.chave)
  if (Array.isArray(obj.chaves)) {
    for (const item of obj.chaves) {
      if (typeof item === 'string') lista.push(item)
    }
  }
  return [
    ...new Set(
      lista
        .map((c) => c.replace(/\D/g, ''))
        .filter((c) => c.length === 44 && modeloDaChave(c) === '57'),
    ),
  ]
}

/**
 * Busca CT-e (modelo 57) via CTeDistribuicaoDFe / distNSU (sem consChCTe).
 * Importa todos os procCTe do lote; se a chave pedida não vier, dispara fallback SEM_XML.
 */
export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    return jsonErro(400, 'JSON inválido.')
  }

  const chaves = normalizarChaves(corpo)
  if (chaves.length === 0) {
    const mensagem = 'Informe ao menos uma chave de CT-e (modelo 57) com 44 dígitos.'
    return jsonErro(400, mensagem, { erro: true, mensagem, importadas: 0, bloqueadas: [] })
  }

  const produtores = await prisma.produtor.findMany({
    where: { ativo: true, contaId: gate.contaId },
  })
  const comCert = produtores.filter(
    (p) => Boolean(p.certificadoPfx?.trim()) && Boolean(p.certificadoSenha?.trim()),
  )
  if (comCert.length === 0) {
    const mensagem = 'Cadastre o certificado A1 do produtor para consultar CT-e na SEFAZ.'
    return jsonErro(400, mensagem, { erro: true, mensagem, importadas: 0, bloqueadas: [] })
  }

  const importados: Array<{ id: string; chaveAcesso: string; origem: string }> = []
  const bloqueadas: Array<{ chave: string; cStat: string; mensagem: string }> = []
  const avisos: string[] = []
  const chavesJaImportadas = new Set<string>()

  for (const chave of chaves) {
    // Já no banco com XML → sucesso imediato
    const existente = await prisma.cteDocumento.findUnique({
      where: { contaId_chaveAcesso: { contaId: gate.contaId, chaveAcesso: chave } },
    })
    if (existente?.xmlOriginal?.trim()) {
      importados.push({
        id: existente.id,
        chaveAcesso: existente.chaveAcesso,
        origem: existente.origem,
      })
      chavesJaImportadas.add(chave)
      continue
    }

    let chaveAchada = Boolean(existente)
    let ultimoMotivo = ''
    let ultimoCStat = ''
    let bloqueioXml = false
    let consumiu656 = false

    for (const produtor of comCert) {
      const validadeFmt =
        produtor.vencimento ||
        (produtor.certificadoValidade
          ? produtor.certificadoValidade.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
          : null)
      try {
        const retorno = await consultarCtePorChave({
          certificadoPfx: produtor.certificadoPfx!,
          certificadoSenha: produtor.certificadoSenha!,
          documento: produtor.documento,
          uf: produtor.uf || 'PA',
          chave,
          contaId: gate.contaId,
          ambiente: 'producao',
        })

        ultimoCStat = retorno.cStat
        ultimoMotivo = retorno.xMotivo || ultimoMotivo

        // Importa todos os CT-e do lote (não só a chave pedida)
        for (const doc of retorno.documentos) {
          if (chavesJaImportadas.has(doc.chave)) continue
          const resultado = await importarCteXml(doc.xml, gate.contaId, {
            forcarOrigem: 'RECEBIDA_CONTRA',
          })
          if (resultado.ok) {
            chavesJaImportadas.add(resultado.item.chaveAcesso)
            importados.push({
              id: resultado.item.id,
              chaveAcesso: resultado.item.chaveAcesso,
              origem: resultado.item.origem,
            })
            if (resultado.item.chaveAcesso === chave) chaveAchada = true
          }
        }

        if (retorno.chaveEncontrada) {
          chaveAchada = true
          break
        }

        if (retorno.cStat === '656') {
          consumiu656 = true
          avisos.push(
            'A SEFAZ limitou as consultas de CT-e. Aguarde cerca de uma hora e tente de novo.',
          )
          break
        }

        if (retorno.xmlBloqueado) {
          bloqueioXml = true
          // tenta próximo certificado da conta antes de abrir fallback
          continue
        }
      } catch (falha) {
        ultimoMotivo = traduzirErroCertificado(falha, {
          nomeProdutor: produtor.nome,
          validadeFim: validadeFmt,
        })
        avisos.push(ultimoMotivo)
      }
    }

    // Reconsulta banco (pode ter sido gravado no lote ou existir SEM_XML)
    if (!chaveAchada) {
      const deNovo = await prisma.cteDocumento.findUnique({
        where: { contaId_chaveAcesso: { contaId: gate.contaId, chaveAcesso: chave } },
      })
      if (deNovo?.xmlOriginal?.trim()) {
        chaveAchada = true
        if (!importados.some((i) => i.chaveAcesso === chave)) {
          importados.push({
            id: deNovo.id,
            chaveAcesso: deNovo.chaveAcesso,
            origem: deNovo.origem,
          })
        }
      }
    }

    if (!chaveAchada && !consumiu656) {
      if (bloqueioXml || ['137', '632', '653'].includes(ultimoCStat) || !ultimoCStat) {
        bloqueadas.push({
          chave,
          cStat: ultimoCStat || '137',
          mensagem: MSG_CTE_XML_BLOQUEADO,
        })
      } else if (ultimoMotivo) {
        avisos.push(`Chave ${chave}: ${ultimoMotivo}`)
        // Sem a chave na DistDFe → mesmo assim oferece fallback prático
        bloqueadas.push({
          chave,
          cStat: ultimoCStat || '137',
          mensagem: MSG_CTE_XML_BLOQUEADO,
        })
      } else {
        bloqueadas.push({
          chave,
          cStat: '137',
          mensagem: MSG_CTE_XML_BLOQUEADO,
        })
      }
    }
  }

  const importadasPedidas = chaves.filter((c) => importados.some((i) => i.chaveAcesso === c)).length
  const importadas = importados.length

  if (importadas === 0 && bloqueadas.length === 0) {
    return Response.json({
      ok: false,
      erro: true,
      mensagem: avisos[0] || 'Nenhum CT-e foi importado pela chave informada.',
      importadas: 0,
      bloqueadas: [],
      avisos,
    })
  }

  let mensagem = ''
  if (importadasPedidas === 1) {
    mensagem = '1 CT-e importado e disponível em Notas emitidas contra o produtor.'
  } else if (importadasPedidas > 1) {
    mensagem = `${importadasPedidas} CT-e importados e disponíveis em Notas emitidas contra o produtor.`
  } else if (importadas > 0) {
    mensagem = `${importadas} CT-e sincronizado(s) da DistDFe; a chave pedida não estava entre eles.`
  }
  if (bloqueadas.length) {
    mensagem = mensagem
      ? `${mensagem} ${bloqueadas.length} chave(s) sem XML na SEFAZ — use DACTE ou registro rápido.`
      : MSG_CTE_XML_BLOQUEADO
  }

  return Response.json({
    ok: importadasPedidas > 0 || bloqueadas.length > 0 || importadas > 0,
    erro: importadasPedidas === 0 && bloqueadas.length === 0,
    mensagem,
    importadas: importadasPedidas || importadas,
    importados,
    bloqueadas,
    mensagemBloqueio: bloqueadas.length ? MSG_CTE_XML_BLOQUEADO : undefined,
    avisos,
  })
}
