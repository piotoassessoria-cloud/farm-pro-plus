# Roadmap fiscal — Farm Pro +

Evoluções **não bloqueantes** do emissor. O núcleo atual (autorização NF-e/MDF-e, multi-conta, DANFE, DistDFe, etc.) permanece utilizável sem estes itens.

---

## 1. ICMS e CSOSN completos

Objetivo: cobrir os regimes mais usados no agro/transporte, com regras **configuráveis por produto/CFOP e isoladas por `contaId`**.

### Regime Normal (CRT = 3) — CST

| CST | Escopo previsto |
|-----|-----------------|
| `00` | Tributada integralmente |
| `20` | Com redução de BC |
| `40` / `41` | Isenta / Não tributada |
| `51` | Diferimento (parcial ou total) |
| `60` | ICMS cobrado anteriormente por ST |
| `90` | Outras |

### Simples Nacional (CRT = 1) — CSOSN

| CSOSN | Escopo previsto |
|-------|-----------------|
| `101` | Tributada com permissão de crédito |
| `102` | Tributada sem permissão de crédito |
| `300` | Imune |
| `400` | Não tributada pelo Simples |
| `500` | ICMS cobrado anteriormente por ST ou antecipação |
| `900` | Outros |

### Entregáveis

- Cadastro de natureza/produto com CST/CSOSN + alíquotas/BC conforme CRT da conta.
- Cálculo e preenchimento do grupo ICMS no XML alinhados ao CRT ativo.
- Isolamento estrito por `contaId` (sem vazamento de regras entre fazendas).

---

## 2. NF-e de Ajuste (`finNFe = 3`)

Objetivo: emitir nota de ajuste fiscal referenciando a NF-e original, sem efeito de estoque físico.

### Regras

- Seletor **obrigatório** da chave referenciada (`<refNFe>` / `NFref`) limitada às notas da **conta ativa**.
- `finNFe = 3` no ide da NF-e.
- **Trava de estoque:** não movimentar saldo físico no módulo Estoque (nem entrada nem saída) ao autorizar/cancelar ajuste.
- UI clara diferenciando ajuste de venda/complementar/devolução.

---

## 3. Contingência EPEC e FS-DA

Objetivo: continuar emitindo quando a SEFAZ estadual estiver indisponível, com regularização automática depois.

### EPEC — `tpEmis = 4`

- Campos obrigatórios: `dhCont`, `xJust`.
- Envio do **evento EPEC** ao **Ambiente Nacional** enquanto a UF estiver indisponível.
- Após normalização: transmissão da NF-e completa e vinculação ao protocolo definitivo.

### FS-DA — `tpEmis = 5`

- Campos obrigatórios: `dhCont`, `xJust`.
- Modo **offline** (formulário de segurança / DANFE em contingência).
- Persistência local do XML pendente.

### Fila de retransmissão

- Fila automática dos XMLs emitidos em contingência.
- Retransmissão do XML completo quando a SEFAZ voltar ao ar.
- Status visível na UI (pendente / retransmitido / rejeitado na regularização).

---

## Fora deste roadmap (já coberto ou paralelo)

- Autorização online padrão (`tpEmis = 1`), cancelamento, CC-e, complementar, DistDFe, MDF-e básico.
- Multi-conta (`contaId`), padronização `jsonErro` / `api-cliente`, backup rotativo e deploy via túnel HTTPS (`DEPLOY_WEB.md`).
