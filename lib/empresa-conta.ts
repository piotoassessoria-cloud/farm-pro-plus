import { prisma } from '@/lib/db'
import { formatCpfCnpjPdf } from '@/lib/pdf-texto'

/** Dados do pagador/empresa da conta (produtor ativo ou nome da Conta). */
export async function dadosEmpresaConta(contaId: string) {
  const cid = contaId || 'default'
  const [produtor, conta] = await Promise.all([
    prisma.produtor.findFirst({
      where: { contaId: cid, ativo: true },
      orderBy: { nome: 'asc' },
    }),
    prisma.conta.findUnique({ where: { id: cid } }),
  ])
  const nome = produtor?.nome || conta?.nome || 'Empresa / Produtor'
  const documento = produtor?.documento
    ? formatCpfCnpjPdf(produtor.documento)
    : ''
  const municipio = [produtor?.municipio, produtor?.uf].filter(Boolean).join(' / ')
  return { nome, documento, municipio }
}
