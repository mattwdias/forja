// Passkeys: cadastrar a biometria de um aparelho (pede a senha), entrar com ela e remover.
import type { PasskeyDto, PasskeySignInOptions, PasskeySignUpOptions } from '../../../../shared/api.types.ts';
import { exists, insert, one, owned, remove, rowsOf, run, transaction } from '../../db/db.ts';
import type { Passkey } from '../../db/tables.ts';
import type { User } from '../../game/user.ts';
import { checkPassword } from '../../http/passwords.ts';
import { CHALLENGE_LIFETIME, checkNewPasskey, checkSignIn, InvalidPasskey, newChallenge, type PasskeyAnswer, RELYING_PARTY } from '../../http/webauthn.ts';
import { iso } from '../../lib/dates.ts';
import { badRequest, conflict, HttpError } from '../../lib/errors.ts';
import { tr } from '../../lib/lang.ts';
import { uid } from '../../lib/util.ts';
import { signIn, wrongPassword } from './auth.service.ts';

const SIGN_IN = 'entrar';
/** O desafio de cadastro só sai com a senha certa e só vale para esta pessoa. */
const signUpFor = (user: User): string => `cadastrar:${user.id}`;
const MAX_NAME = 40;

const toDto = ({ id, name, created_at, last_used_at }: Passkey): PasskeyDto => ({ id, name, created_at: iso(created_at), last_used_at: iso(last_used_at) });
export const passkeys = (user: User): PasskeyDto[] => rowsOf('passkeys', user, 'ORDER BY created_at DESC').map(toDto);

/* ---------- cadastrar ---------- */
export async function signUpOptions(user: User, password: string): Promise<PasskeySignUpOptions> {
  if (!checkPassword(password, user.password_hash)) throw wrongPassword(tr('Senha incorreta', 'Wrong password'));
  return {
    challenge: await newChallenge(signUpFor(user)), rp: RELYING_PARTY, user: { id: user.id, name: user.email, display_name: user.name || user.email },
    known: rowsOf('passkeys', user).map(passkey => passkey.credential_id), timeout_ms: CHALLENGE_LIFETIME,
  };
}
export async function addPasskey(user: User, input: { passkey_id: string; public_key: string; name?: string } & PasskeyAnswer): Promise<PasskeyDto> {
  const { counter } = await checkNewPasskey(input.passkey_id, input.public_key, input, signUpFor(user)).catch(error => {
    throw error instanceof InvalidPasskey ? badRequest(tr(`Não deu para cadastrar a biometria: ${error.message}.`, 'Could not set up biometrics. Try again.')) : error;
  });
  return transaction(() => {
    if (exists('SELECT 1 FROM passkeys WHERE credential_id = ?', input.passkey_id)) throw conflict('passkey_exists', tr('Este aparelho já está cadastrado.', 'This device is already set up.'));
    const id = uid();
    insert('passkeys', {
      id, user_id: user.id, credential_id: input.passkey_id, public_key: input.public_key, counter, last_challenge_at: 0,
      name: (input.name || tr('Aparelho', 'Device')).slice(0, MAX_NAME), created_at: Date.now(),
    });
    return toDto(owned('passkeys', id, user));
  });
}
export function removePasskey(user: User, id: string): { removed: string } {
  remove('passkeys', owned('passkeys', id, user).id);
  return { removed: id };
}

/* ---------- entrar ---------- */
export const signInOptions = async (): Promise<PasskeySignInOptions> => ({ challenge: await newChallenge(SIGN_IN), rp_id: RELYING_PARTY.id, timeout_ms: CHALLENGE_LIFETIME });

export async function signInWithPasskey({ passkey_id, ...answer }: { passkey_id: string; signature: string } & PasskeyAnswer) {
  const passkey = one<Passkey>('SELECT * FROM passkeys WHERE credential_id = ?', passkey_id);
  if (!passkey) throw unknownPasskey();
  const { counter, challengedAt } = await checkSignIn(passkey.public_key, answer, SIGN_IN).catch(error => {
    if (!(error instanceof InvalidPasskey)) throw error;
    console.warn('Biometria recusada:', error.message);
    throw unknownPasskey();
  });
  return transaction(() => {
    // o mesmo desafio não entra duas vezes, e o contador (nos aparelhos que têm um) só anda para a frente
    const { changes } = run('UPDATE passkeys SET last_challenge_at = ?, counter = ?, last_used_at = ? WHERE id = ? AND last_challenge_at < ? AND (counter < ? OR counter + ? = 0)',
      challengedAt, counter, Date.now(), passkey.id, challengedAt, counter, counter);
    if (!changes) throw unknownPasskey();
    return signIn(passkey.user_id);
  });
}
/** Uma resposta só para tudo: quem tenta adivinhar não descobre o que falhou. */
const unknownPasskey = () => new HttpError(401, 'invalid_passkey', tr(
  'Não reconheci esta biometria. Entre com a senha e cadastre de novo em Perfil.', "I didn't recognize this passkey. Log in with your password and set it up again in Profile."));
