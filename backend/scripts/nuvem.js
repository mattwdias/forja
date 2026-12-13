// Abre o app do seu computador usando o backend da AWS: o site sai daqui (frontend/dist) e /api e /media
// vão para o API Gateway, com o cabeçalho secreto que normalmente o CloudFront põe. Serve para testar a
// nuvem antes do CloudFront existir, ou para depurar o frontend contra os dados de verdade.
//
// Uso: npm run nuvem   (precisa de credenciais AWS no ambiente; abre em http://localhost:3100)
// Variáveis: PORT (3100), AWS_REGION (sa-east-1), FORJA_REMOTE_API e FORJA_ORIGIN_SECRET (sem elas, lê da AWS).
// O segredo fica só neste processo: o navegador nunca o recebe.
const https = require('https');
const path = require('path');
const { execSync } = require('child_process');
const express = require('express');

const PORT = +process.env.PORT || 3100;
const REGION = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'sa-east-1';
const sh = cmd => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

let API = process.env.FORJA_REMOTE_API, SECRET = process.env.FORJA_ORIGIN_SECRET;
try {
  API = API || sh(`aws cloudformation describe-stacks --stack-name forja --region ${REGION} --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text`);
  SECRET = SECRET || sh(`aws ssm get-parameter --name /forja/env/FORJA_ORIGIN_SECRET --with-decryption --region ${REGION} --query Parameter.Value --output text`);
} catch {
  console.error('\n  Não consegui ler a pilha "forja" na AWS. Confira as credenciais (aws sts get-caller-identity) ou passe FORJA_REMOTE_API e FORJA_ORIGIN_SECRET.\n');
  process.exit(1);
}
const target = new URL(API.replace(/\/+$/, ''));

const app = express();
app.disable('x-powered-by');

// repassa sem ler o corpo: uploads e o streaming do assistente passam direto
function proxy(req, res) {
  const headers = { ...req.headers, host: target.host, 'x-forja-origin': SECRET };
  delete headers.connection;
  const up = https.request({ hostname: target.hostname, path: target.pathname + req.originalUrl, method: req.method, headers }, r => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on('error', e => { if (!res.headersSent) res.status(502).json({ error: { code: 'proxy_failed', message: 'AWS: ' + e.message } }); else res.end(); });
  req.pipe(up);
}
app.use(['/api', '/media'], proxy);

// modelos de voz: do cache deste computador (na nuvem eles chegam junto com o CloudFront)
require('../server/voz/arquivos').mount(app);
app.use(express.static(path.join(__dirname, '..', '..', 'frontend', 'dist'), { index: 'index.html' }));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Forja local com o backend da AWS`);
  console.log(`  App:  http://localhost:${PORT}`);
  console.log(`  API:  ${target.origin}${target.pathname} (dados de verdade, na nuvem)\n`);
});
