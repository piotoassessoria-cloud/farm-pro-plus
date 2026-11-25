import { exigirSessao } from '@/lib/auth'
import { STATUS_PROC } from '@/lib/compras-nfe-recebida'
import { prisma } from '@/lib/db'
import { completarXmlNotasResumoDaConta } from '@/lib/nfe/baixar-xml-recebida'

/**
 * Baixa XMLs pendentes (Ciência + consChNFe) por produtor/conta.
 * ADMIN pode passar contaIds ou omitir para todas as contas com pendência.
 * Usuário comum: só a conta ativa.
 */
export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let corpo: { contaIds?: string[]; limitePorConta?: number } = {}
  try {
    corpo = (await request.json()) as { contaIds?: string[]; limitePorConta?: number }
  } catch {
    corpo = {}
  }

  const ehAdmin = gate.usuario.funcao === 'ADMIN'
  const limite = Math.max(1, Math.min(Number(corpo.limitePorConta) || 10, 20))

  let contaIds: string[]
  if (!ehAdmin) {
    contaIds = [gate.contaId]
  } else if (Array.isArray(corpo.contaIds) && corpo.contaIds.length > 0) {
    contaIds = [...new Set(corpo.contaIds.map((id) => String(id).trim()).filter(Boolean))]
  } else {
    const pendentes = await prisma.nfeRecebida.findMany({
      where: {
        cancelada: false,
        OR: [
          { resumo: true },
          { payloadXml: '' },
          { statusProcessamento: STATUS_PROC.AGUARDANDO_XML },
        ],
        NOT: {
          statusProcessamento: {
            in: [
              STATUS_PROC.PROCESSADA_FAZENDA,
              STATUS_PROC.PROCESSADA_TRANSPORTE,
              STATUS_PROC.IGNORADA_PESSOAL,
            ],
          },
        },
      },
      select: { contaId: true },
      distinct: ['contaId'],
    })
    contaIds = pendentes.map((p) => p.contaId)
  }

  let tentadas = 0
  let baixadas = 0
  const avisos: string[] = []

  for (const contaId of contaIds) {
    const produtores = await prisma.produtor.findMany({
      where: {
        contaId,
        ativo: true,
        certificadoPfx: { not: null },
        certificadoSenha: { not: null },
      },
    })
    const comCert = produtores.filter(
      (p) => Boolean(p.certificadoPfx?.trim()) && Boolean(p.certificadoSenha?.trim()),
    )
    if (comCert.length === 0) {
      avisos.push(`Conta ${contaId}: sem certificado A1.`)
      continue
    }

    for (const produtor of comCert) {
      try {
        const r = await completarXmlNotasResumoDaConta({
          contaId,
          produtorId: produtor.id,
          certificadoPfx: produtor.certificadoPfx!,
          certificadoSenha: produtor.certificadoSenha!,
          documento: produtor.documento,
          uf: produtor.uf || 'PA',
          ambiente: 'producao',
          limite,
        })
        tentadas += r.tentadas
        baixadas += r.baixadas
      } catch (erro) {
        avisos.push(
          `${produtor.nome}: ${erro instanceof Error ? erro.message : 'falha ao baixar XML'}`,
        )
      }
    }
  }

  return Response.json({
    ok: true,
    tentadas,
    baixadas,
    contas: contaIds.length,
    avisos,
    mensagem:
      baixadas > 0
        ? `${baixadas} XML(s) baixado(s) de ${tentadas} tentativa(s).`
        : tentadas > 0
          ? `Nenhum XML novo liberado pela SEFAZ (${tentadas} tentativa(s)).`
          : avisos[0] || 'Nenhuma nota aguardando XML.',
  })
}
