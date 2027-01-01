// "Versão completa": what it adds, how to pay and where to type the key. Only exists while sales are on.
import { h } from './dom.js';
import { button, field, form, qrImage, showErrors, toast } from './widgets.js';
import { copyText } from './files.js';
import { pixCode } from '../../core/pix.js';
import { parseNumber } from '../../core/money.js';

function pixPayment({ config }) {
  const code = pixCode({
    key: config.pix.key,
    name: config.pix.name,
    city: config.pix.city,
    amount: parseNumber(config.price),
    message: config.name,
  });
  const mail = `mailto:${config.contactEmail}?subject=${encodeURIComponent(`Chave do ${config.name}`)}&body=${encodeURIComponent('Segue o comprovante do Pix. Nome para a licença: ')}`;
  return [
    h('h2', null, 'Pagar com Pix'),
    qrImage(code, `QR Code Pix de R$ ${config.price}`),
    button('Copiar código Pix', async () =>
      toast((await copyText(code)) ? 'Código copiado.' : 'Não foi possível copiar. Use o QR Code.')
    ),
    h(
      'p',
      null,
      'Depois de pagar, envie o comprovante para ',
      h('a', { href: mail }, config.contactEmail),
      '. A chave chega por e-mail em até 1 dia útil.'
    ),
  ];
}

const checkoutPayment = ({ config }) => [
  h('h2', null, 'Comprar'),
  h(
    'a',
    { class: 'button primary', href: config.checkoutUrl, target: '_blank', rel: 'noopener noreferrer' },
    `Comprar por R$ ${config.price}`
  ),
  h('p', null, 'O pagamento acontece na página do vendedor. A chave chega no seu e-mail.'),
];

export function proScreen(context) {
  const { config, license, product } = context;
  if (license)
    return h(
      'div',
      { class: 'screen' },
      h('h1', null, 'Versão completa'),
      h('p', null, `Obrigado! Este aparelho está licenciado para ${license.holder}.`)
    );
  const activation = form(
    {
      class: 'card',
      onsubmit: async ({ key }, element) => {
        const valid = await context.activate(key);
        if (
          !showErrors(element, valid ? {} : { key: 'Chave não reconhecida. Copie o texto inteiro que você recebeu.' })
        )
          return;
        toast('Versão completa liberada.');
        context.render();
      },
    },
    h('h2', null, 'Já tenho a chave'),
    field({ label: 'Cole a chave aqui', name: 'key', kind: 'multiline', spellcheck: 'false' }),
    button('Ativar', null, { kind: 'primary', type: 'submit' })
  );
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Versão completa'),
    h('p', null, `R$ ${config.price}, pagamento único. Sem mensalidade.`),
    h('p', null, product.limitsText),
    h('section', { class: 'card' }, config.checkoutUrl ? checkoutPayment(context) : pixPayment(context)),
    h('p', { class: 'hint' }, 'Você pode desistir em até 7 dias e receber todo o dinheiro de volta.'),
    activation
  );
}
