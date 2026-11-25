import { exigirSessao } from '@/lib/auth'
import { ambienteDeSefaz } from '@/lib/ambiente'
import { obterConfiguracaoEmissor } from '@/lib/configuracoes-emissor'
import { listarProdutores } from '@/lib/persistencia-sqlite'
import {
  consultarBrasilApiCnpj,
  consultarCadastroSefaz,
  consultarViaCep,
  type EnderecoSintegra,
} from '@/lib/nfe/consulta-cadastro'

type Body = {
  documento?: string
  ie?: string
  uf?: string
  cep?: string
  certificadoPfx?: string
  certificadoSenha?: string
  produtorIdCert?: string
}

export async function POST(request: Request) {
  const gate = await exigirSessao()
  if (!gate.ok) return gate.response

  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })
  }

  const cep = (body.cep || '').replace(/\D/g, '')
  if (cep.length === 8 && !(body.documento || body.ie)) {
    const via = await consultarViaCep(cep)
    if (!via.ok) return Response.json({ erro: via.erro }, { status: 404 })
    return Response.json({ ok: true, dados: via.dados, fonte: 'viacep' })
  }

  const documento = (body.documento || '').replace(/\D/g, '')
  const ie = (body.ie || '').replace(/\D/g, '')
  const uf = (body.uf || 'PA').trim().toUpperCase() || 'PA'

  if (!documento && !ie) {
    return Response.json({ erro: 'Informe CPF/CNPJ ou inscrição estadual.' }, { status: 400 })
  }

  const cert = await resolverCertificado(body, gate.contaId)
  if (cert) {
    const config = await obterConfiguracaoEmissor()
    const sefaz = await consultarCadastroSefaz({
      uf,
      documento,
      ie,
      certificadoPfx: cert.pfx,
      certificadoSenha: cert.senha,
      ambiente: ambienteDeSefaz(config.ambienteSefaz),
    })
    if (sefaz.ok) {
      const completo = await enriquecerCep(sefaz.dados)
      return Response.json({ ok: true, dados: completo, fonte: 'sefaz' })
    }
    // Continua para fallback público quando a SEFAZ falha.
    if (documento.length !== 14) {
      return Response.json({ erro: sefaz.erro }, { status: 422 })
    }
  }

  if (documento.length === 14) {
    const publico = await consultarBrasilApiCnpj(documento)
    if (!publico.ok) return Response.json({ erro: publico.erro }, { status: 422 })
    const completo = await enriquecerCep(publico.dados)
    return Response.json({
      ok: true,
      dados: completo,
      fonte: 'brasilapi',
      aviso: cert
        ? 'Sintegra/SEFAZ indisponível; dados preenchidos pela base pública do CNPJ.'
        : 'Sem certificado A1: dados preenchidos pela base pública do CNPJ. Cadastre o A1 para consultar o Sintegra oficial.',
    })
  }

  return Response.json(
    {
      erro: cert
        ? 'Não foi possível consultar o Sintegra/SEFAZ para este CPF/IE.'
        : 'Para consultar produtor rural (CPF/IE) no Sintegra, cadastre o certificado A1 do grupo ou informe o CEP.',
    },
    { status: 422 },
  )
}

async function resolverCertificado(
  body: Body,
  contaId: string,
): Promise<{ pfx: string; senha: string } | null> {
  if (body.certificadoPfx && body.certificadoSenha) {
    return { pfx: body.certificadoPfx, senha: body.certificadoSenha }
  }
  const produtores = await listarProdutores(contaId)
  if (body.produtorIdCert) {
    const alvo = produtores.find((item) => item.id === body.produtorIdCert)
    if (alvo?.certificadoPfx && alvo.certificadoSenha) {
      return { pfx: alvo.certificadoPfx, senha: alvo.certificadoSenha }
    }
  }
  const comCert = produtores.find(
    (item) => item.ativo !== false && item.certificadoPfx && item.certificadoSenha,
  )
  if (comCert?.certificadoPfx && comCert.certificadoSenha) {
    return { pfx: comCert.certificadoPfx, senha: comCert.certificadoSenha }
  }
  return null
}

async function enriquecerCep(dados: EnderecoSintegra): Promise<EnderecoSintegra> {
  if (dados.cep.replace(/\D/g, '').length !== 8) return dados
  if (dados.rua && dados.bairro && dados.municipio) return dados
  const via = await consultarViaCep(dados.cep)
  if (!via.ok) return dados
  return {
    ...dados,
    cep: via.dados.cep || dados.cep,
    rua: dados.rua || via.dados.rua || '',
    bairro: dados.bairro || via.dados.bairro || '',
    municipio: dados.municipio || via.dados.municipio || '',
    complemento: dados.complemento || via.dados.complemento || '',
    uf: dados.uf || via.dados.uf || '',
  }
}
