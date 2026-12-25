// Passkey (WebAuthn): entrar com a biometria do aparelho. A digital e o rosto nunca saem dele: aqui chega só uma
// assinatura, conferida com a chave pública que ficou guardada no cadastro.
// A ordem das conferências é a da especificação: https://www.w3.org/TR/webauthn-3/#sctn-verifying-assertion
import crypto, { type KeyObject } from 'node:crypto';
import { config } from '../config.ts';
import { MINUTE } from '../lib/dates.ts';
import { randomHex } from '../lib/util.ts';
import { sharedSecret } from './store.ts';

const site = new URL(config.publicUrl);
/** A passkey fica presa a este endereço: se ele mudar, cada pessoa cadastra de novo. */
export const RELYING_PARTY = { id: site.hostname, name: 'Sigo' };
export const CHALLENGE_LIFETIME = 5 * MINUTE;

/** O que o aparelho mandou não confere. Quem chama traduz para a pessoa; o motivo é para o log e os testes. */
export class InvalidPasskey extends Error {}
function must(ok: boolean, reason: string): asserts ok { if (!ok) throw new InvalidPasskey(reason); }

const fromBase64Url = (text: string) => Buffer.from(text, 'base64url');
const toBase64Url = (text: string) => Buffer.from(text).toString('base64url');

/* ---------- desafio: o texto que o aparelho assina ---------- */
// Leva a hora e um selo do servidor. Assim nada é gravado antes de a assinatura conferir: tocar no botão de entrar é
// livre para qualquer um, e não pode custar gravação no banco.

const seal = async (purpose: string, body: string) => crypto.createHmac('sha256', await sharedSecret('passkeys')).update(`${purpose}.${body}`).digest('base64url');

/** `purpose` diz para que serve: um desafio de cadastro não entra, nem serve para outra pessoa. */
export async function newChallenge(purpose: string): Promise<string> {
  const body = `${Date.now()}.${randomHex(16)}`;
  return toBase64Url(`${body}.${await seal(purpose, body)}`);
}
/** Quando o desafio foi criado, se ele é nosso e ainda vale. */
async function openChallenge(challenge: string, purpose: string): Promise<number> {
  const [time = '', random = '', given = ''] = fromBase64Url(challenge).toString().split('.');
  const expected = Buffer.from(await seal(purpose, `${time}.${random}`)), received = Buffer.from(given), age = Date.now() - Number(time);
  must(received.length === expected.length && crypto.timingSafeEqual(received, expected), 'o desafio não é deste servidor');
  must(age >= 0 && age < CHALLENGE_LIFETIME, 'o desafio expirou');
  return Number(time);
}

/* ---------- o que o aparelho responde ---------- */
export interface PasskeyAnswer { clientData: string; authenticatorData: string }
const USER_PRESENT = 0x01, USER_VERIFIED = 0x04, HAS_CREDENTIAL = 0x40;
/** Tamanho do começo fixo: site (32), marcas (1) e contador (4). */
const HEADER = 37, AAGUID = 16;

/** O navegador diz o que foi assinado e em que site: um site falso não consegue mandar o endereço certo. */
async function checkClientData(text: string, type: 'webauthn.create' | 'webauthn.get', purpose: string): Promise<number> {
  let client: { type?: unknown; challenge?: unknown; origin?: unknown; crossOrigin?: unknown } | null;
  try { client = JSON.parse(fromBase64Url(text).toString()); } catch { throw new InvalidPasskey('resposta ilegível'); }
  must(client?.type === type, 'resposta de outro tipo');
  must(client.origin === site.origin, `resposta de outro site: ${String(client.origin).slice(0, 100)}`);
  must(!client.crossOrigin, 'pedido de dentro de outro site');
  return openChallenge(String(client.challenge), purpose);
}
function checkAuthenticatorData(data: Buffer): { counter: number; credentialId: string } {
  must(data.length >= HEADER, 'dados do aparelho incompletos');
  must(data.subarray(0, 32).equals(crypto.createHash('sha256').update(RELYING_PARTY.id).digest()), 'passkey de outro site');
  const flags = data[32]!;
  must(!!(flags & USER_PRESENT) && !!(flags & USER_VERIFIED), 'sem biometria nem senha do aparelho');
  const start = HEADER + AAGUID + 2, size = flags & HAS_CREDENTIAL && data.length >= start ? data.readUInt16BE(start - 2) : 0;
  return { counter: data.readUInt32BE(33), credentialId: data.subarray(start, start + size).toString('base64url') };
}

/** Só os tipos de chave que os aparelhos usam: ES256 (Apple e Android), RS256 (Windows Hello) e Ed25519. */
function openPublicKey(publicKey: string): KeyObject {
  let key: KeyObject;
  try { key = crypto.createPublicKey({ key: fromBase64Url(publicKey), format: 'der', type: 'spki' }); } catch { throw new InvalidPasskey('chave ilegível'); }
  const { asymmetricKeyType: type, asymmetricKeyDetails: details } = key;
  must((type === 'ec' && details?.namedCurve === 'prime256v1') || (type === 'rsa' && (details?.modulusLength ?? 0) >= 2048) || type === 'ed25519', `chave de tipo não aceito: ${type}`);
  return key;
}

/* ---------- cadastrar e entrar ---------- */
/** Confere uma passkey nova. A chave pública vem do navegador de quem acabou de digitar a senha: não há a quem enganar. */
export async function checkNewPasskey(credentialId: string, publicKey: string, answer: PasskeyAnswer, purpose: string): Promise<{ counter: number }> {
  await checkClientData(answer.clientData, 'webauthn.create', purpose);
  const data = checkAuthenticatorData(fromBase64Url(answer.authenticatorData));
  must(!!credentialId && data.credentialId === credentialId, 'a passkey não é a que o aparelho criou');
  openPublicKey(publicKey);
  return { counter: data.counter };
}
/** Confere uma entrada. Devolve quando o desafio foi criado, para quem chama recusar o mesmo desafio duas vezes. */
export async function checkSignIn(publicKey: string, answer: PasskeyAnswer & { signature: string }, purpose: string): Promise<{ counter: number; challengedAt: number }> {
  const challengedAt = await checkClientData(answer.clientData, 'webauthn.get', purpose);
  const data = fromBase64Url(answer.authenticatorData), { counter } = checkAuthenticatorData(data), key = openPublicKey(publicKey);
  const signed = Buffer.concat([data, crypto.createHash('sha256').update(fromBase64Url(answer.clientData)).digest()]);
  must(crypto.verify(key.asymmetricKeyType === 'ed25519' ? null : 'sha256', signed, key, fromBase64Url(answer.signature)), 'a assinatura não confere');
  return { counter, challengedAt };
}
