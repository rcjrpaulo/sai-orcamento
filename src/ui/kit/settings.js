// "Ajustes": backup, restore, license and erasing the data of the device.
import { h } from './dom.js';
import { button, confirmDialog, toast } from './widgets.js';
import { saveFile, shareFile } from './files.js';
import { makeBackup, readBackup, MAX_BACKUP_BYTES } from '../../core/backup.js';
import { localIso } from '../../core/dates.js';

const collect = async ({ config, store, product }) => {
  const files = await product.files?.exportAll();
  return makeBackup({ app: config.slug, data: files ? { ...store.get(), files } : store.get() });
};

/** Restores a backup text. Returns an error message or an empty text. */
export async function restore(context, text) {
  const { config, store, product } = context;
  const { data, error } = readBackup(text, config.slug);
  if (error) return error;
  const { files, ...state } = data;
  const saved = store.update(current => {
    Object.keys(current).forEach(key => delete current[key]);
    Object.assign(current, state);
  });
  if (!saved) return 'O aparelho não deixou salvar. Libere espaço e tente de novo.';
  try {
    await product.files?.importAll(files);
  } catch {
    return 'Os registros voltaram, mas os arquivos do backup, como fotos, não puderam ser guardados.';
  }
  return '';
}

/** Builds the backup and hands it to `deliver`; a failure becomes a message instead of silence. */
async function sendBackup(context, deliver) {
  try {
    await deliver(`${context.config.slug}-backup-${localIso()}.json`, await collect(context), 'application/json');
  } catch (error) {
    toast(error.userMessage ?? 'Não foi possível montar o backup. Tente de novo.');
  }
}

function backupSection(context) {
  const input = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    class: 'visually-hidden',
    id: 'restore-file',
  });
  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    const agreed = await confirmDialog({
      title: 'Restaurar este backup?',
      text: 'O que está neste aparelho agora será trocado pelo conteúdo do arquivo.',
      confirmLabel: 'Restaurar',
      danger: true,
    });
    input.value = '';
    if (!agreed) return;
    const error =
      file.size > MAX_BACKUP_BYTES ? 'O arquivo é grande demais.' : await restore(context, await file.text());
    toast(error || 'Backup restaurado.');
    if (!error) context.render();
  });
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Backup'),
    h(
      'p',
      null,
      'Seus dados ficam só neste aparelho. Se ele for trocado, perdido ou tiver o navegador limpo, só o backup traz tudo de volta. Guarde uma cópia de vez em quando.'
    ),
    h(
      'div',
      { class: 'actions' },
      button('Baixar backup', () => sendBackup(context, saveFile), { kind: 'primary' }),
      button('Enviar backup', () => sendBackup(context, shareFile)),
      h('label', { class: 'button secondary', for: 'restore-file' }, 'Restaurar backup'),
      input
    )
  );
}

function planSection({ config, license }) {
  if (!config.salesOn) return null;
  return h(
    'section',
    { class: 'card' },
    h('h2', null, 'Versão'),
    license
      ? h('p', null, `Versão completa, licenciada para ${license.holder}.`)
      : [
          h('p', null, 'Você usa a versão gratuita.'),
          h('a', { class: 'button primary', href: '#/completa' }, 'Conhecer a versão completa'),
        ]
  );
}

export function settingsScreen(context) {
  const { config } = context;
  const erase = async () => {
    const agreed = await confirmDialog({
      title: 'Apagar tudo deste aparelho?',
      text: 'Todos os seus registros neste app serão apagados e não dá para desfazer. Se ainda vai precisar deles, baixe um backup antes.',
      confirmLabel: 'Apagar tudo',
      danger: true,
    });
    if (!agreed) return;
    await context.eraseAll();
    toast('Dados apagados deste aparelho.');
    context.go('');
  };
  return h(
    'div',
    { class: 'screen' },
    h('h1', null, 'Ajustes'),
    context.product.settings?.(context),
    backupSection(context),
    planSection(context),
    h(
      'section',
      { class: 'card' },
      h('h2', null, 'Privacidade'),
      h('p', null, `O ${config.name} não tem cadastro e não envia seus dados para nenhum servidor.`),
      h('div', { class: 'actions' }, button('Apagar meus dados deste aparelho', erase, { kind: 'danger' })),
      h(
        'p',
        { class: 'links' },
        h('a', { href: `${config.siteUrl}/privacidade/` }, 'Política de privacidade'),
        ' · ',
        h('a', { href: `${config.siteUrl}/termos/` }, 'Termos de uso')
      )
    )
  );
}
