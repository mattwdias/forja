// Forja — inicia o servidor. Uso: npm start  (ou: node server.js)
// npm run start:rede abre para outros aparelhos do mesmo Wi-Fi (celular).
const os = require('os');
const { app, CATALOG } = require('./server/app');
const { file } = require('./server/db');

const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`\n  Forja rodando`);
  console.log(`  App:  http://localhost:${PORT}`);
  if (HOST === '0.0.0.0') {
    const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
    ips.forEach(ip => console.log(`  Celular (mesmo Wi-Fi): http://${ip}:${PORT}`));
  }
  console.log(`  API:  http://localhost:${PORT}/api  (${CATALOG.length} rotas)`);
  console.log(`  Banco: ${file}\n`);
});
