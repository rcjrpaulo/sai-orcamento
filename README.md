# Sai Orçamento

[![Publicar](https://github.com/rcjrpaulo/sai-orcamento/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/rcjrpaulo/sai-orcamento/actions/workflows/deploy.yml)

**Acesse o site: [rcjrpaulo.github.io/sai-orcamento](https://rcjrpaulo.github.io/sai-orcamento/)**

Orçamento e recibo em PDF para quem presta serviço por conta própria: eletricista, pintor, pedreiro, diarista, jardineiro, técnico. A pessoa monta no celular, com o total certo, e manda pelo WhatsApp.

O que ele tem: serviços e materiais separados, desconto, sinal, validade, QR Code Pix do valor certo, recibo com o valor por extenso, aviso de orçamento vencendo e resumo do mês. Não pede cadastro, funciona sem internet e não envia nada para servidor nenhum.

Orçamento e recibo não são nota fiscal, e o app diz isso em todo documento.

[![Página inicial](docs/screenshots/home.png)](https://rcjrpaulo.github.io/sai-orcamento/)

| Orçamento | Editar | Modo escuro | PDF gerado |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/quote.png" alt="Orçamento na tela do celular" height="360"> | <img src="docs/screenshots/form.png" alt="Formulário do orçamento" height="360"> | <img src="docs/screenshots/dark.png" alt="Lista de orçamentos no modo escuro" height="360"> | <img src="docs/screenshots/pdf.png" alt="PDF do orçamento" height="360"> |

## Destaques técnicos

- **PDF e QR Code feitos à mão**, sem biblioteca: texto, tabelas que quebram página, logo em JPEG e Pix "copia e cola" no padrão do Banco Central.
- **Conta em centavos**: cada linha é arredondada antes da soma, e tela, PDF e texto mostram os mesmos números.
- **Valor por extenso em português** em uma função pura, testada com mais de 50 valores, de "um centavo" a "dois trilhões de reais".
- **Regras puras**: `src/domain/` não conhece tela nem relógio, e o ESLint impede que passe a conhecer.
- **Dados guardados com validação**: tudo o que vem do aparelho ou de um backup passa por `parseState()`, que corrige o que está errado sem perder o registro vizinho.
- **Privacidade verificada por teste**: o teste no Chrome falha se alguma requisição sair do site.
- **Cobertura mínima de 99%** exigida no CI, com valores calculados à mão.

**Stack:** JavaScript (módulos ES), Node 22, `node:test`, c8, jsdom, puppeteer-core, ESLint, Prettier, GitHub Actions e GitHub Pages. Nenhuma dependência de produção. O pacote Android é uma casca pequena em Kotlin, na pasta `android/`.

## Como rodar

Precisa de Node 22 ou mais novo.

```bash
npm ci            # dependências de desenvolvimento
npm test          # testes
npm run coverage  # testes com cobertura: falha abaixo de 99%
npm run build     # gera o site em dist/
npm run check     # confere links, SEO e CSP
npm run serve     # abre em http://localhost:8204/sai-orcamento/
npm run e2e       # testa no Chrome de verdade (SHOTS=pasta guarda as telas e os PDFs)
npm run images    # redesenha ícones e imagens (só se mudar a marca)
```

`npm run lint` e `npm run format:check` conferem o estilo. Os hooks do Husky rodam o lint no commit e a cobertura no push. As regras do projeto estão no [AGENTS.md](AGENTS.md); cada regra de negócio, com a fonte, em [docs/agents/domain.md](docs/agents/domain.md).

## Como publicar

No GitHub: Settings → Pages → Source → **GitHub Actions**. Cada push na `main` testa e publica. Domínio próprio, VPS e Play Store estão em [docs/PUBLISHING.md](docs/PUBLISHING.md).

## Como ligar a venda

Por padrão a venda está desligada e tudo fica liberado. Para vender a versão completa (R$ 24,90, pagamento único), preencha em `site.config.json` o e-mail de contato, os dados do vendedor e uma forma de pagamento (Pix ou página de checkout). Com isso, a versão gratuita passa a guardar até 10 orçamentos; o que já existe nunca é bloqueado. O passo a passo, com a criação das chaves, está em [docs/PUBLISHING.md](docs/PUBLISHING.md). O app Android não mostra nada à venda.

## Manutenção

- **Textos sobre lei**: os guias citam a fonte e a data da consulta. A regra de nota fiscal do MEI mudou no fim de 2026 e merece revisão; as pendências estão em [NOTES.md](NOTES.md).
- **Formato dos dados**: mudou o que é guardado? O teste que abre o formato da versão 1.0.0 precisa continuar passando.
- **Dependências**: o Dependabot propõe as atualizações.

## Privacidade e segurança

Os registros ficam no `localStorage` do aparelho, e **Ajustes** tem backup, restauração e um botão para apagar tudo. Todas as páginas têm Content-Security-Policy sem script inline, e a tela só cria elementos com uma função que transforma tudo em texto.
