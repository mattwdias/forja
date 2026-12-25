// Abre o app do seu computador usando o backend da AWS: o site sai daqui (frontend/dist), e /api e /media vão para o
// API Gateway, com o cabeçalho secreto que normalmente o CloudFront põe. Serve para depurar o frontend com os dados de verdade.
//
// Uso: npm run nuvem   (precisa de credenciais AWS no ambiente; abre em http://localhost:3100)
// Variáveis: PORT (3100), AWS_REGION (sa-east-1), FORJA_REMOTE_API e FORJA_ORIGIN_SECRET (sem elas, lê da AWS).
// O segredo fica só neste processo: o navegador nunca o recebe.
import { execFileSync } from 'node:child_process';
import https from 'node:https';
import express, { type Request, type Response } from 'express';
import { PATHS } from '../src/paths.ts';
import { serveModelFiles } from '../src/voice/model-files.ts';

const { env } = process, port = Number(env.PORT) || 3100, region = env.AWS_REGION || env.AWS_DEFAULT_REGION || 'sa-east-1';
const aws = (...args: string[]): string => execFileSync('aws', [...args, '--region', region, '--output', 'text'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const { target, secret } = findBackend();

function findBackend(): { target: URL; secret: string } {
  try {
    const url = env.FORJA_REMOTE_API || aws('cloudformation', 'describe-stacks', '--stack-name', 'forja', '--query', "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue");
    const secret = env.FORJA_ORIGIN_SECRET || aws('ssm', 'get-parameter', '--name', '/forja/env/FORJA_ORIGIN_SECRET', '--with-decryption', '--query', 'Parameter.Value');
    return { target: new URL(url.replace(/\/+$/, '')), secret };
  } catch {
    console.error('\n  Não consegui ler a pilha "forja" na AWS. Confira as credenciais (aws sts get-caller-identity) ou passe FORJA_REMOTE_API e FORJA_ORIGIN_SECRET.\n');
    process.exit(1);
  }
}

/** Repassa sem ler o corpo: uploads e o streaming do assistente passam direto. */
function forward(req: Request, res: Response): void {
  const { connection: _, ...headers } = req.headers;
  const request = https.request({
    hostname: target.hostname, path: target.pathname + req.originalUrl, method: req.method, headers: { ...headers, host: target.host, 'x-forja-origin': secret },
  }, answer => {
    res.writeHead(answer.statusCode!, answer.headers);
    answer.pipe(res);
  });
  request.on('error', error => {
    if (res.headersSent) res.end();
    else res.status(502).json({ error: { code: 'proxy_failed', message: `AWS: ${error.message}` } });
  });
  req.pipe(request);
}

const app = express();
app.disable('x-powered-by');
app.use(['/api', '/media'], forward);
serveModelFiles(app); // modelos de voz: do cache deste computador
app.use(express.static(PATHS.site));
app.listen(port, '127.0.0.1', () => console.log([
  '', 'Sigo local com o backend da AWS', `App:  http://localhost:${port}`, `API:  ${target.origin}${target.pathname} (dados de verdade, na nuvem)`, '',
].map(line => line && `  ${line}`).join('\n')));
