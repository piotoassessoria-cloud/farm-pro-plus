# Base de Conhecimento: Integração SEFAZ NF-e (Layout 4.00)

Este documento contém as regras de negócio e validação estritas da SEFAZ para a geração e transmissão de XML da Nota Fiscal Eletrônica (NF-e) modelo 55, com foco em Produtores Rurais.

## 1. Regras Gerais de Estrutura (Emissão - tpNF=0 Entrada ou tpNF=1 Saída)

- **Versão do XML:** `4.00`.

- **Ambiente `tpAmb`):** 1 = Produção, 2 = Homologação.

- **Identificação `ide`):**

  - `cUF`: Código IBGE do Estado.

  - `cNF`: Código numérico aleatório de 8 posições.

  - `natOp`: Natureza da Operação (ex: Venda, Devolução, Remessa).

  - `mod`: 55 (NF-e).

  - `serie`: Série da nota (1 a 999).

  - `nNF`: Número do documento fiscal.

  - `dhEmi`: Data e hora de emissão no formato UTC `AAAA-MM-DDThh:mm:ss-03:00`.

  - `tpImp`: 1 (Retrato) ou 2 (Paisagem) para DANFE.

  - `tpEmis`: 1 (Emissão normal).

  - `finNFe`: 1 (Normal), 2 (Complementar), 3 (Ajuste), 4 (Devolução).

  - `indPres`: Indicador de presença (1 = Operação presencial, 2 = Internet, 9 = Não presencial outros).

## 2. Emitente (Produtor Rural)

- Se o emissor é Produtor Rural (Pessoa Física), a tag `CPF` deve ser preenchida no grupo `emit` (não usar `CNPJ`).

- A tag `IE` (Inscrição Estadual) é obrigatória.

- `CRT` (Código de Regime Tributário): Produtor Rural Pessoa Física normalmente utiliza `2` (Simples Nacional - excesso de sublimite) ou `3` (Regime Normal), dependendo da UF. Se usar IE de Produtor, geralmente é Regime Normal (3).

## 3. Destinatário `dest`)

- Requer `CNPJ` ou `CPF`.

- `indIEDest`: Indicador da IE do Destinatário:

  - 1 = Contribuinte ICMS (IE obrigatória).

  - 2 = Contribuinte isento (IE não preenchida).

  - 9 = Não Contribuinte (IE não preenchida).

## 4. Produtos e Tributação `det`)

- **NCM:** Deve ter exatos 8 dígitos.

- **CFOP:** Código Fiscal de Operações e Prestações válido para a operação.

- **Tributação (ICMS):** A tag do grupo ICMS `ICMS00`, `ICMS40`, `ICMSSN101`, etc.) deve corresponder estritamente ao CST ou CSOSN aplicável. Produtores rurais frequentemente operam com isenção ou diferimento (CST 40, 41, 50, 51).

## 5. Devolução de Mercadoria `finNFe = 4`)

Quando a finalidade da nota for Devolução `finNFe="4"`), as seguintes regras são rigorosamente validadas:

- **Nota Referenciada `NFref`):** É obrigatório informar a chave de acesso da NF-e original que está sendo devolvida na tag `refNFe`.

- **CFOP de Devolução:** O CFOP deve ser específico de devolução. Por exemplo, em uma nota de **devolução de compra sem tributação**, utiliza-se o CFOP específico da operação, como o **5.413** (Devolução de mercadoria destinada ao uso ou consumo, em operação com mercadoria sujeita ao regime de substituição tributária), não devendo ser confundido com CFOPs de venda normal como 5.102.

- **Totais:** Os valores devolvidos (produtos e impostos) devem ser iguais ou proporcionais à nota original.

## 6. Cancelamento (Evento)

- O cancelamento não é uma nova NF-e, mas um evento atrelado à nota autorizada.

- `tpEvento`: `110111`.

- Prazo: Geralmente até 24 horas (dependendo da UF) após a autorização.

- Requisito: A chave de acesso da nota e o Número do Protocolo de Autorização `nProt`).

- `xJust`: Justificativa do cancelamento com no mínimo 15 caracteres.

## 7. Carta de Correção Eletrônica - CC-e (Evento)

- `tpEvento`: `110110`.

- O que **não** pode ser corrigido:

  - Variáveis que determinam o valor do imposto (base de cálculo, alíquota, valor).

  - Dados cadastrais que alterem a identidade do remetente ou destinatário.

  - Data de emissão ou de saída.

- `xCorrecao`: Texto livre com no mínimo 15 caracteres contendo a correção detalhada.

## 8. Assinatura Digital e Certificado (XMLDSig)

- Todo pacote XML `infNFe` e `infEvento`) deve ser canonicado e assinado com certificado digital e-CNPJ ou e-CPF (padrão ICP-Brasil) antes do envio. A tag `<Signature>` deve ser gerada e anexada ao nó raiz.

## 9. Rejeições Comuns de Preenchimento

- **Rejeição 225:** Falha no Schema XML (alguma tag obrigatória faltando ou tipo de dado incorreto, ex: letras em campos numéricos).

- **Rejeição 327:** CFOP inválido para NF-e de devolução (garantir uso do 5.413, 5.201, etc., compatível com `finNFe=4`).

- **Rejeição 528:** Valor do ICMS difere do produto BC e Alíquota (verificar arredondamento decimal).