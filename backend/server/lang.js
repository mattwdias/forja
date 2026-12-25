// Língua da requisição atual: 'pt' (padrão) ou 'en'. O app manda o cabeçalho x-lang; app.js abre o contexto
// em cada rota e qualquer parte do servidor (e-mail, IA, roteiro, dados de exemplo) lê com langNow().
const { AsyncLocalStorage } = require('async_hooks');
const als = new AsyncLocalStorage();
const langOf = req => (String((req && req.get && req.get('x-lang')) || '').toLowerCase().startsWith('en') ? 'en' : 'pt');
const runLang = (lang, fn) => als.run(lang === 'en' ? 'en' : 'pt', fn);
const langNow = () => als.getStore() || 'pt';
const isEn = () => langNow() === 'en';
// texto nas duas línguas: L('Olá', 'Hello')
const L = (pt, en) => (isEn() ? en : pt);
module.exports = { langOf, runLang, langNow, isEn, L };
