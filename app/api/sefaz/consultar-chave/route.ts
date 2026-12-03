import { exigirSessao } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { consultarProtocolo } from '@/lib/nfe/consultar'
import { consultarDistribuicao } from '@/lib/nfe/distribuicao'
import { upsertNfeRecebidaDeDocumento } from '@/lib/nfe-recebida'
import { jsonErro } from '@/lib/api-resposta'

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
  return [...new Set(lista.map((c) => c.replace(/\D/g, '')).filter((c) => c.length === 44))]
}

/**
 * Importa NF-e por chave via DistDFe (`consChNFe`) em produção e faz upsert em `NfeRecebida`.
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
    return jsonErro(400, 'Informe ao menos uma chave de acesso com 44 dígitos.', { importadas: 0, notas: [] })
  }

  const produtores = await prisma.produtor.findMany({
    where: { ativo: true, contaId: gate.contaId },
  })
  const comCert = produtores.filter(
    (p) => Boolean(p.certificadoPfx?.trim()) && Boolean(p.certificadoSenha?.trim()),
  )
  if (comCert.length === 0) {
    const mensagem = 'Cadastre o certificado A1 do produtor para importar notas por chave.'
    return jsonErro(400, mensagem, { erro: true, mensagem, importadas: 0, notas: [] })
  }

  const notas: Awaited<ReturnType<typeof upsertNfeRecebidaDeDocumento>>[] = []
  const avisos: string[] = []
  let importadas = 0

  for (const chave of chaves) {
    let gravada: (typeof notas)[number] = null
    let ultimoMotivo = ''

    for (const produtor of comCert) {
      const retorno = await consultarDistribuicao({
        certificadoPfx: produtor.certificadoPfx!,
        certificadoSenha: produtor.certificadoSenha!,
        documento: produtor.documento,
        uf: produtor.uf || 'PA',
        chave,
        ambiente: 'producao',
      })

      if (!retorno.ok && retorno.documentos.length === 0) {
        ultimoMotivo = retorno.xMotivo || ultimoMotivo
        if (retorno.cStat === '656') {
          avisos.push('A SEFAZ limitou as consultas. Aguarde cerca de uma hora e tente de novo.')
          break
        }
        continue
      }

      for (const documento of retorno.documentos) {
        if (documento.tipo !== 'nota') continue
        const chaveDoc = String(documento.chave || '').replace(/\D/g, '')
        if (chaveDoc && chaveDoc !== chave) continue
        const row = await upsertNfeRecebidaDeDocumento({
          produtorId: produtor.id,
          contaId: gate.contaId,
          documento,
        })
        if (row) {
          gravada = row
          break
        }
      }

      if (gravada) break
      if (retorno.ok && retorno.documentos.length === 0) {
        ultimoMotivo = retorno.xMotivo || 'Documento não encontrado na distribuição.'
      }
    }

    if (gravada) {
      notas.push(gravada)
      importadas += 1
    } else if (ultimoMotivo) {
      // DistDFe às vezes responde 217 mesmo com NF autorizada (XML ainda não no AN).
      // Consulta de protocolo na UF confirma se a chave existe de verdade.
      let motivo = `Chave ${chave}: ${ultimoMotivo}`
      const produtorRef = comCert[0]
      if (produtorRef && /inexistente|217/i.test(ultimoMotivo)) {
        const prot = await consultarProtocolo({
          certificadoPfx: produtorRef.certificadoPfx!,
          certificadoSenha: produtorRef.certificadoSenha!,
          documento: produtorRef.documento,
          chave,
          ambiente: 'producao',
        })
        if (prot.autorizado || prot.cStat === '100') {
          motivo =
            `Chave ${chave}: NF-e autorizada (prot. ${prot.protocolo || '—'}), ` +
            `mas o XML ainda não está disponível na distribuição nacional. ` +
            `Sincronize as notas (NSU), aguarde alguns minutos ou importe o XML do emitente.`
        } else if (prot.cStat === '101' || prot.cancelada) {
          motivo = `Chave ${chave}: NF-e cancelada na SEFAZ.`
        }
      }
      avisos.push(motivo)
    }
  }

  if (importadas === 0) {
    return Response.json({
      ok: false,
      erro: true,
      mensagem: avisos[0] || 'Nenhuma NF-e foi importada pela chave informada.',
      importadas: 0,
      notas: [],
      avisos,
    })
  }

  return Response.json({
    ok: true,
    erro: false,
    mensagem:
      importadas === 1
        ? '1 NF-e importada por chave e disponível em Compras.'
        : `${importadas} NF-e importadas por chave e disponíveis em Compras.`,
    importadas,
    notas,
    avisos,
  })
}
