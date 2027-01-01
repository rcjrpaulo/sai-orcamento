// Entry point of the app page.
import { startApp } from './kit/app.js';
import { LIMITS, LIMITS_TEXT, parseState } from '../domain/product.js';
import { homeScreen } from './screens/home.js';

startApp({
  parse: parseState,
  limits: LIMITS,
  limitsText: LIMITS_TEXT,
  nav: [['', 'Anotações']],
  screens: { '': homeScreen },
});
