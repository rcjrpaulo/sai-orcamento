// "Meu negócio": what appears in every document.
import { h, replace } from '../kit/dom.js';
import { photoToJpeg } from '../kit/files.js';
import { button, field, form, showErrors, toast } from '../kit/widgets.js';
import { pixKeyProblem } from '../../domain/quotes.js';
import { COLORS, MAX_LOGO_LENGTH, MAX_VALIDITY } from '../../domain/state.js';
import { backLink, save } from './shared.js';

const logoUrl = logo => `data:image/jpeg;base64,${logo}`;

const toBase64 = blob =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Small JPEG as base64. Tries smaller sizes until it fits; returns '' when the file is not an image. */
export async function readLogo(file, convert = photoToJpeg) {
  for (const side of [400, 280, 180]) {
    try {
      const logo = await toBase64(await convert(file, side, 0.82));
      if (logo.length <= MAX_LOGO_LENGTH) return logo;
    } catch {
      return '';
    }
  }
  return '';
}

/** Logo and color of the document, with a preview. Changes `look` in place; it is only stored with the form. */
function appearance(look, readName) {
  const preview = h('div', { class: 'letterhead' });
  const swatches = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Cor do documento' });
  const controls = h('div', { class: 'actions' });
  const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', id: 'logo-file' });
  const draw = () => {
    preview.style.setProperty('--document', COLORS[look.color][1]);
    replace(
      preview,
      look.logo && h('img', { src: logoUrl(look.logo), alt: 'Logo' }),
      h('strong', null, readName() || 'Seu nome aqui'),
      h('span', null, 'Orçamento')
    );
    replace(
      swatches,
      Object.entries(COLORS).map(([key, [label, hex]]) =>
        h('button', {
          type: 'button',
          class: 'swatch',
          style: { '--document': hex },
          'aria-label': label,
          'aria-pressed': String(key === look.color),
          onclick: () => {
            look.color = key;
            draw();
            swatches.querySelector('[aria-pressed=true]').focus();
          },
        })
      )
    );
    replace(
      controls,
      input,
      h('label', { class: 'button secondary', for: 'logo-file' }, look.logo ? 'Trocar logo' : 'Pôr logo (opcional)'),
      look.logo &&
        button('Tirar logo', () => {
          look.logo = '';
          draw();
        })
    );
  };
  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    const logo = await readLogo(file);
    input.value = '';
    if (logo) look.logo = logo;
    else toast('Não foi possível usar esta imagem. Tente uma foto ou um JPG.');
    draw();
  });
  draw();
  return { draw, element: h('div', { class: 'field' }, preview, swatches, controls) };
}

const businessErrors = ({ name, pixKey, validityDays }) => ({
  ...(!name && { name: 'Informe seu nome ou o nome do negócio.' }),
  ...(pixKeyProblem(pixKey) && { pixKey: pixKeyProblem(pixKey) }),
  ...(!(validityDays >= 1 && validityDays <= MAX_VALIDITY) && { validityDays: `Informe de 1 a ${MAX_VALIDITY} dias.` }),
});

export function businessScreen(context) {
  const { business } = context.store.get();
  const look = { logo: business.logo, color: business.color };
  const name = field({ label: 'Seu nome ou nome do negócio', name: 'name', value: business.name, maxlength: 80 });
  const { element, draw } = appearance(look, () => name.querySelector('input').value.trim());
  name.addEventListener('input', draw);
  const submit = (values, target) => {
    if (!showErrors(target, businessErrors(values))) return;
    const change = state => (state.business = { ...values, ...look });
    if (save(context, change, 'Dados guardados. Eles já valem para os próximos documentos.')) context.go('');
  };
  return h(
    'div',
    { class: 'screen' },
    backLink('#/cadastros', 'Cadastros'),
    h('h1', null, 'Meu negócio'),
    h('p', { class: 'subtitle' }, 'Preencha uma vez. Sai em todos os orçamentos e recibos.'),
    form(
      { class: 'card', onsubmit: submit },
      name,
      element,
      h(
        'div',
        { class: 'grid' },
        field({ label: 'Telefone', name: 'phone', kind: 'tel', value: business.phone }),
        field({ label: 'Cidade', name: 'city', value: business.city, maxlength: 60 })
      ),
      field({ label: 'CPF ou CNPJ (opcional)', name: 'document', value: business.document, maxlength: 20 }),
      field({
        label: 'Chave Pix (opcional)',
        name: 'pixKey',
        value: business.pixKey,
        maxlength: 77,
        hint: 'Com ela, o orçamento sai com QR Code no valor certo. Se for celular, comece com +55.',
      }),
      field({
        label: 'Formas de pagamento que você aceita',
        name: 'payment',
        kind: 'multiline',
        value: business.payment,
        maxlength: 300,
        placeholder: 'Pix, dinheiro ou cartão de débito',
      }),
      field({
        label: 'Condições que saem em todo orçamento',
        name: 'terms',
        kind: 'multiline',
        value: business.terms,
        placeholder: 'Serviço extra só com novo orçamento aprovado.',
      }),
      field({
        label: 'Validade padrão, em dias',
        name: 'validityDays',
        kind: 'integer',
        value: business.validityDays,
        hint: 'Sem combinar outro prazo, a lei considera 10 dias.',
      }),
      button('Guardar', null, { kind: 'primary', type: 'submit' })
    )
  );
}
