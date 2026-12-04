import forge from 'node-forge'

export type CertificadoA1 = {
  pfx: Buffer
  chavePem: string
  certificadoPem: string
  cadeiaPem: string
}

export type InfoCertificadoA1 = {
  titular: string
  documento: string
  validadeInicio: string
  validadeFim: string
  /** ISO 8601 (UTC) do notAfter — para persistir em Prisma. */
  validadeFimIso: string
  diasRestantes: number
  status: 'cadastrado' | 'a-vencer' | 'vencido'
  confereDocumento: boolean
}

export function abrirCertificado(pfxBase64: string, senha: string): CertificadoA1 {
  const binario = Buffer.from(pfxBase64.replace(/^data:.*?;base64,/, ''), 'base64')
  if (binario.length < 32) throw new Error('O arquivo do certificado A1 está vazio ou incompleto.')

  let p12: forge.pkcs12.Pkcs12Pfx
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(binario.toString('binary')))
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, senha)
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro)
    if (/MAC|password|invalid|PKCS|decrypt|ASN/i.test(msg)) {
      throw new Error('Senha do certificado incorreta ou arquivo .pfx inválido.')
    }
    throw new Error('Senha do certificado incorreta ou arquivo .pfx inválido.')
  }

  const chave = primeiraChave(p12)
  const certificados = certificadosDoPfx(p12)
  if (!chave || certificados.length === 0) {
    throw new Error('O certificado não contém chave privada. Use o arquivo A1 (.pfx) do produtor.')
  }

  const folha = certificados.find((cert) => mesmaChave(cert, chave)) ?? certificados[0]
  if (!folha) throw new Error('O certificado não contém a chave pública do produtor.')

  return {
    pfx: binario,
    chavePem: forge.pki.privateKeyToPem(chave),
    certificadoPem: forge.pki.certificateToPem(folha),
    cadeiaPem: cadeiaDoCertificado(folha, certificados),
  }
}

/** Abre o A1, lê titular/validade e confere se o CPF/CNPJ do produtor está no certificado. */
export function inspecionarCertificado(pfxBase64: string, senha: string, documentoEsperado?: string): InfoCertificadoA1 {
  const aberto = abrirCertificado(pfxBase64, senha)
  const cert = forge.pki.certificateFromPem(aberto.certificadoPem)
  const atributos = cert.subject.attributes.map((atributo) => String(atributo.value || ''))
  const titular = atributos.find((valor) => /[A-Za-zÀ-ú]{3,}/.test(valor) && !/^\d+$/.test(valor)) || atributos[0] || 'Titular'
  const documentoNoCert = extrairDocumento(atributos.join(' ') + ' ' + forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes())
  const inicio = cert.validity.notBefore
  const fim = cert.validity.notAfter
  const diasRestantes = diasAte(fim)
  const status = statusPorDias(diasRestantes)
  const esperado = (documentoEsperado || '').replace(/\D/g, '')
  const confereDocumento = !esperado || certificadoConfere(aberto.certificadoPem, esperado)

  return {
    titular: limparTitular(titular),
    documento: documentoNoCert ? formatarDocumento(documentoNoCert) : '',
    validadeInicio: formatarDataBr(inicio),
    validadeFim: formatarDataBr(fim),
    validadeFimIso: fim.toISOString(),
    diasRestantes,
    status,
    confereDocumento,
  }
}

/** Mensagens operacionais para falhas de A1 na SEFAZ / TLS / senha. */
export function traduzirErroCertificado(
  erro: unknown,
  contexto?: { nomeProdutor?: string; validadeFim?: string | null },
): string {
  const bruto = erro instanceof Error ? erro.message : String(erro || '')
  const nome = contexto?.nomeProdutor?.trim() || 'o produtor'
  const validade = contexto?.validadeFim?.trim()

  if (/Senha do certificado incorreta|arquivo \.pfx inválido|password|MAC|PKCS12/i.test(bruto)) {
    return `Senha do certificado incorreta ou arquivo .pfx inválido de ${nome}. Atualize o A1 em Produtores.`
  }
  if (/expir|vencid|notAfter|certificate has expired|CERT_HAS_EXPIRED/i.test(bruto)) {
    return validade
      ? `Certificado A1 de ${nome} expirou em ${validade}. Atualize o arquivo .pfx para consultar a SEFAZ.`
      : `Certificado A1 de ${nome} está vencido. Atualize o arquivo .pfx para consultar a SEFAZ.`
  }
  if (/unable to get local issuer|UNABLE_TO_GET_ISSUER_CERT/i.test(bruto)) {
    return (
      `Falha SSL com a SEFAZ usando o A1 de ${nome}: cadeia de certificados incompleta. ` +
      `Reinicie o servidor após atualizar o Farm Pro+. Se persistir, reexporte o .pfx com os intermediários.`
    )
  }
  if (/TLS|SSL|ECONNRESET|socket hang up|UNABLE_TO_VERIFY|certificate/i.test(bruto)) {
    return `Falha de conexão segura (TLS/SSL) com a SEFAZ usando o A1 de ${nome}. Verifique o certificado e a rede.`
  }
  if (/não é do CPF\/CNPJ|não pertence ao documento|confere/i.test(bruto)) {
    return `O certificado A1 de ${nome} não corresponde ao CPF/CNPJ cadastrado.`
  }
  if (/Cadastre o certificado|sem certificado|arquivo do certificado A1 está vazio/i.test(bruto)) {
    return `Cadastre o certificado A1 de ${nome} para continuar.`
  }
  return bruto || `Falha no certificado A1 de ${nome}.`
}

export function certificadoConfere(certificadoPem: string, documento: string): boolean {
  const esperado = documento.replace(/\D/g, '')
  if (!esperado) return false
  const cert = forge.pki.certificateFromPem(certificadoPem)
  const assunto = cert.subject.attributes.map((atributo) => String(atributo.value)).join(' ')
  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()
  return `${assunto} ${der}`.includes(esperado)
}

export function statusPorDias(diasRestantes: number): 'cadastrado' | 'a-vencer' | 'vencido' {
  if (diasRestantes < 0) return 'vencido'
  if (diasRestantes <= 30) return 'a-vencer'
  return 'cadastrado'
}

function diasAte(data: Date): number {
  const hoje = new Date()
  const inicio = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  const fim = Date.UTC(data.getFullYear(), data.getMonth(), data.getDate())
  return Math.floor((fim - inicio) / 86_400_000)
}

function formatarDataBr(data: Date): string {
  return data.toLocaleDateString('pt-BR', { timeZone: 'America/Belem' })
}

function extrairDocumento(texto: string): string {
  const cnpj = texto.match(/\d{14}/)
  if (cnpj) return cnpj[0]
  const cpf = texto.match(/\d{11}/)
  return cpf?.[0] || ''
}

function formatarDocumento(documento: string): string {
  const d = documento.replace(/\D/g, '')
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return documento
}

function limparTitular(valor: string): string {
  return valor.replace(/:\d{11,14}$/, '').replace(/\d{11,14}/g, '').replace(/\s+/g, ' ').trim() || valor
}

function primeiraChave(p12: forge.pkcs12.Pkcs12Pfx): forge.pki.PrivateKey | null {
  const protegidas = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? []
  const abertas = p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? []
  return protegidas[0]?.key ?? abertas[0]?.key ?? null
}

function certificadosDoPfx(p12: forge.pkcs12.Pkcs12Pfx): forge.pki.Certificate[] {
  const bags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? []
  return bags.flatMap((bag) => (bag.cert ? [bag.cert] : []))
}

function cadeiaDoCertificado(folha: forge.pki.Certificate, certificados: forge.pki.Certificate[]): string {
  const cadeia = [folha]
  let atual = folha
  const restantes = certificados.filter((cert) => cert !== folha)
  for (let passo = 0; passo < restantes.length; passo += 1) {
    const emissor = restantes.find((cert) => cert.issued(atual) && !cadeia.includes(cert))
    if (!emissor) break
    cadeia.push(emissor)
    atual = emissor
  }
  for (const cert of restantes) {
    if (!cadeia.includes(cert)) cadeia.push(cert)
  }
  return cadeia.map((cert) => forge.pki.certificateToPem(cert)).join('')
}

function mesmaChave(cert: forge.pki.Certificate, chave: forge.pki.PrivateKey): boolean {
  const publica = cert.publicKey as forge.pki.rsa.PublicKey
  const privada = chave as forge.pki.rsa.PrivateKey
  return Boolean(publica.n && privada.n && publica.n.compareTo(privada.n) === 0)
}
