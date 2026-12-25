// A biometria do aparelho (passkey): a conversa com o navegador, para o app e para o Companion.
// A digital e o rosto nunca saem do aparelho; quem confere a assinatura é o servidor (backend: http/webauthn.ts).
import type { PasskeySignInOptions, PasskeySignUpOptions } from '../model/api.types';

/** O que vai para o servidor, em base64url. */
interface PasskeyAnswer { passkey_id: string; client_data: string; authenticator_data: string }
export type PasskeyFailure = 'cancelled' | 'already_added' | 'wrong_address' | 'failed';
export class PasskeyError extends Error { constructor(readonly reason: PasskeyFailure) { super(reason); } }

const ES256 = -7, ED25519 = -8, RS256 = -257;

const encode = (data: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const decode = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), letter => letter.charCodeAt(0));

/** Se este aparelho tem digital, rosto ou senha de tela, e o navegador deixa usar. Só existe em https (ou localhost). */
export async function canUsePasskey(): Promise<boolean> {
  try { return 'getPublicKey' in AuthenticatorAttestationResponse.prototype && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
  catch { return false; }
}

/** Cria a passkey deste aparelho. Ele pede a digital ou o rosto. */
export async function createPasskey({ challenge, rp, user, known, timeout_ms }: PasskeySignUpOptions): Promise<PasskeyAnswer & { public_key: string }> {
  const credential = await ask(() => navigator.credentials.create({
    publicKey: {
      challenge: decode(challenge), rp, user: { id: new TextEncoder().encode(user.id), name: user.name, displayName: user.display_name }, timeout: timeout_ms,
      pubKeyCredParams: [ES256, ED25519, RS256].map(alg => ({ type: 'public-key', alg })),
      excludeCredentials: known.map(id => ({ type: 'public-key', id: decode(id) })),
      // residentKey: o aparelho guarda de quem é, e a pessoa entra sem digitar o e-mail
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    },
  }));
  const response = credential.response as AuthenticatorAttestationResponse, publicKey = response.getPublicKey();
  if (!publicKey) throw new PasskeyError('failed');
  return { passkey_id: encode(credential.rawId), public_key: encode(publicKey), client_data: encode(response.clientDataJSON), authenticator_data: encode(response.getAuthenticatorData()) };
}

/** Pede a digital ou o rosto e assina o desafio do servidor. */
export async function signWithPasskey({ challenge, rp_id, timeout_ms }: PasskeySignInOptions): Promise<PasskeyAnswer & { signature: string }> {
  const credential = await ask(() => navigator.credentials.get({ publicKey: { challenge: decode(challenge), rpId: rp_id, timeout: timeout_ms, userVerification: 'required' } }));
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    passkey_id: encode(credential.rawId), client_data: encode(response.clientDataJSON), authenticator_data: encode(response.authenticatorData), signature: encode(response.signature),
  };
}

const REASONS: Record<string, PasskeyFailure> = { NotAllowedError: 'cancelled', AbortError: 'cancelled', InvalidStateError: 'already_added', SecurityError: 'wrong_address' };
async function ask(open: () => Promise<Credential | null>): Promise<PublicKeyCredential> {
  let credential: Credential | null;
  try { credential = await open(); }
  catch (error) { throw new PasskeyError(REASONS[(error as Error).name] ?? 'failed'); }
  if (!credential) throw new PasskeyError('cancelled');
  return credential as PublicKeyCredential;
}
