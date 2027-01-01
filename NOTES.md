# Project notes

Decisions, sources and pending items. Checked on 2027-01-01.

## Decisions

- **The example is part of the state**, with ids starting with `exemplo-`, so it can be removed without touching real data. It
  uses `example.com` as the Pix key and phones that do not exist.
- **The QR Code is in the quote, not in the receipt**: a receipt is about money already received.
- **Logo inside the state**, as a JPEG of at most about 60 kB, because localStorage gives an app around 5 MB and the backup stays
  in one file.
- **Fixed palette for the document**, with white text above 4.5:1 of contrast (tested), instead of a free color picker.
- **The form saves itself** in `state.draft`: on a phone, going to WhatsApp to check something may kill the page.
- **Sending through the share sheet or WhatsApp marks the quote as sent.** A plain download does not: the app cannot know.
- **Units in the plural** only from two up ("1,5 hora", "2 horas"), as in Portuguese.

## Sources

| Subject | Source | Read on |
| --- | --- | --- |
| Prior quote, 10 days, approval, third parties (arts. 39 VI, 40), withdrawal in 7 days (art. 49) | [CDC, Law 8,078/1990](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm) | 2027-01-01 |
| Receipt (arts. 319 and 320), deposit or "arras" (arts. 417 to 420) | [Civil Code, Law 10,406/2002](https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm) | 2027-01-01 |
| MEI: annual declaration as the tax document of sales to final consumers | [Decree 13,140/2026](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13140.htm) | 2027-01-01 |
| The same, explained; cites CGSN Resolution 195/2026 | [Receita Federal](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/outubro/novas-medidas-simplificam-obrigacoes-da-reforma-tributaria-para-nanoempreendedores-e-meis) | 2027-01-01 |
| MEI: no general waiver for clients with CNPJ | [Ministry of Entrepreneurship](https://www.gov.br/memp/pt-br/assuntos/noticias/mei-podera-usar-declaracao-anual-no-lugar-da-nota-fiscal-para-pessoas-fisicas) | 2027-01-01 |
| gov.br signature needs a silver or gold account | [Governo Digital](https://www.gov.br/governodigital/pt-br/identidade/assinatura-eletronica) (through search results) | 2027-01-01 |

## Open

- **The MEI rule is moving.** The full text of CGSN Resolutions 190, 195 and 196/2026 was not read in an official source; accounting
  sites say art. 106 of Resolution 140/2018 changed on 2027-01-01. The guide states only what the decree and the two official
  news pages say. Review `content/guides/recibo-ou-nota-fiscal.html` when the Entrepreneur Portal updates its FAQ.
- No lawyer or accountant reviewed the texts.
- The Pix code follows the standard and is read by an independent decoder in the tests, but no real payment was made with it.
- Sharing was tested with a simulated share sheet; not on a physical phone nor in the Android package.
- Not done: signature on the screen, photos in the quote, starting number chosen by the person, sync between devices.
