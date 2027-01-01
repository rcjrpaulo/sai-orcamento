# Business rules

Laws read on 2027-01-01. CDC = Consumer Defense Code, [Law 8,078/1990](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm).
CC = Civil Code, [Law 10,406/2002](https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm).

## Quote

| Rule | Why |
| --- | --- |
| Line = quantity x price, rounded to cents, and only then added | The client adds the lines of the PDF; the total must match |
| Discount over services + materials; deposit over the total after the discount | It is how people agree on it. Neither can exceed its base |
| Labor and materials in separate tables | CDC art. 40 asks for both values |
| Validity of 10 days unless changed | CDC art. 40, § 1: counted from when the consumer receives the quote |
| A draft takes the date of the day it is sent | Same paragraph: days as a draft must not consume the validity |
| "Expiring" from two days before to the last day; "expired" after it | Product decision. Only for quotes waiting for an answer |
| Notice when editing an approved quote | CDC art. 40, § 2: approved, it binds both and only changes by agreement |
| Reminder of what is missing: labor, payment, start and end dates | CDC art. 40, caput. It is a reminder, never a block |
| A copy loses the start and end dates | They belong to the previous job |

## Pix

The QR Code charges what comes next: the deposit, or the total when there is none, or the balance once there is any receipt.
Nothing when the quote is refused or settled. Eleven digits that are not a valid CPF are refused as a key, because they are
almost always a cell phone without `+55`, which would build a code that does not pay. The copy and paste code goes only in
the text message: copied from a PDF it may lose spaces.

## Receipt

| Rule | Why |
| --- | --- |
| Payer, amount, reason, date, city and a line to sign | CC art. 320: what a discharge must have |
| Notice when name or city is missing | Same article: place and who received |
| Amount in words | Custom, not law. Hinders changing a digit |
| Kind (deposit, part, balance, total) follows the confirmed amount | A receipt that says "total" for a part would settle the debt by mistake |
| Cannot exceed the balance of the quote | Extra work asks for another quote or a single receipt |
| The balance printed is the one of that moment | A delivered receipt does not change with the next one |
| No editing, only erasing and making another | Same reason |

Amount in words: "e" joins the last group only when it is below 100 or a round hundred ("mil e cem", "mil cento e um");
"de reais" only for exact millions; "mil", never "um mil".

## Month

Sent, approved and rate are about the quotes **sent in that month**, even if the answer came later. Received is by the date of
the receipts. "To receive" covers approved and done quotes of any month.

## Plan

`LIMITS = { quotes: 10 }`, counted over stored quotes. Receipts, clients and catalog have no limit.
