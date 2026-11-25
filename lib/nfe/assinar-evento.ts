import { createPrivateKey, type KeyLike } from 'node:crypto'
import { SignedXml } from 'xml-crypto'

export function assinarEvento(xml: string, id: string, chavePem: string, certificadoPem: string): string {
  const assinatura = new SignedXml({
    privateKey: createPrivateKey(chavePem),
    publicCert: certificadoPem as unknown as KeyLike,
    signatureAlgorithm: 'http://www.w3.org/2000/09/xmldsig#rsa-sha1',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
  })
  assinatura.addReference({
    xpath: "//*[local-name(.)='infEvento']",
    uri: `#${id}`,
    digestAlgorithm: 'http://www.w3.org/2000/09/xmldsig#sha1',
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
  })
  assinatura.computeSignature(xml, {
    location: { reference: "//*[local-name(.)='infEvento']", action: 'after' },
  })
  return assinatura.getSignedXml().replace(/<\?xml[^>]*>\s*/g, '')
}
