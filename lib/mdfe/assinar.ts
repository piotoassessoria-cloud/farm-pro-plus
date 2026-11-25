import { createPrivateKey, type KeyLike } from 'node:crypto'
import { SignedXml } from 'xml-crypto'

export function assinarMdfe(xml: string, chavePem: string, certificadoPem: string): string {
  const chave = xml.match(/Id="MDFe(\d{44})"/)?.[1]
  if (!chave) throw new Error('O manifesto ficou sem a identificação para assinatura.')

  const assinatura = new SignedXml({
    privateKey: createPrivateKey(chavePem),
    publicCert: certificadoPem as unknown as KeyLike,
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
  })
  assinatura.addReference({
    xpath: "//*[local-name(.)='infMDFe']",
    uri: `#MDFe${chave}`,
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
  })
  assinatura.computeSignature(xml, {
    location: { reference: "//*[local-name(.)='infMDFe']", action: 'after' },
  })
  const assinado = assinatura.getSignedXml().replace(/<\?xml[^>]*>\s*/g, '')
  const tpAmb = xml.includes('<tpAmb>1</tpAmb>') ? '1' : '2'
  const qr = `https://dfe-portal.svrs.rs.gov.br/mdfe/qrCode?chMDFe=${chave}&amp;tpAmb=${tpAmb}`
  return assinado.replace('<Signature', `<infMDFeSupl><qrCodMDFe>${qr}</qrCodMDFe></infMDFeSupl><Signature`)
}
