// Backup file: everything the app stores, in one JSON the person keeps wherever they want.
export const MAX_BACKUP_BYTES = 50_000_000;

export const makeBackup = ({ app, data, now = new Date() }) =>
  JSON.stringify({ app, version: 1, savedAt: now.toISOString(), data });

/** Returns { data } or { error }. The data still goes through the product's own validation before being stored. */
export function readBackup(text, app) {
  if (text.length > MAX_BACKUP_BYTES) return { error: 'O arquivo é grande demais para ser um backup deste app.' };
  let content;
  try {
    content = JSON.parse(text);
  } catch {
    return { error: 'Este arquivo não é um backup válido.' };
  }
  if (!content || typeof content !== 'object' || content.app !== app)
    return { error: 'Este arquivo não é um backup deste app.' };
  if (content.version !== 1)
    return { error: 'Este backup foi feito em uma versão mais nova. Atualize o app e tente de novo.' };
  if (!content.data || typeof content.data !== 'object' || Array.isArray(content.data))
    return { error: 'O backup está vazio ou danificado.' };
  return { data: content.data };
}
