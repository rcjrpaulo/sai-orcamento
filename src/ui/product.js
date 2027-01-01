// The product as the kit needs it: rules of the state, navigation and screens.
import { LIMITS, LIMITS_TEXT, parseState } from '../domain/state.js';
import { businessScreen } from './screens/business.js';
import { quoteFormScreen } from './screens/quote-form.js';
import { quoteScreen } from './screens/quote.js';
import { quotesScreen } from './screens/quotes.js';
import { receiptFormScreen, receiptScreen, receiptsScreen } from './screens/receipts.js';
import { catalogScreen, clientScreen, recordsScreen } from './screens/records.js';
import { summaryScreen } from './screens/summary.js';

export const product = {
  parse: parseState,
  limits: LIMITS,
  limitsText: LIMITS_TEXT,
  nav: [
    ['', 'Orçamentos'],
    ['recibos', 'Recibos'],
    ['cadastros', 'Cadastros'],
    ['resumo', 'Resumo'],
  ],
  sections: {
    orcamento: '',
    editar: '',
    recibo: 'recibos',
    'novo-recibo': 'recibos',
    cliente: 'cadastros',
    item: 'cadastros',
    negocio: 'cadastros',
  },
  screens: {
    '': quotesScreen,
    orcamento: quoteScreen,
    editar: quoteFormScreen,
    recibos: receiptsScreen,
    recibo: receiptScreen,
    'novo-recibo': receiptFormScreen,
    cadastros: recordsScreen,
    cliente: clientScreen,
    item: catalogScreen,
    negocio: businessScreen,
    resumo: summaryScreen,
  },
};
