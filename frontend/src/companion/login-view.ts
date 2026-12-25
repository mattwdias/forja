import { EN, setLanguage } from '../app/core/i18n/language';
import { canUsePasskey, PasskeyError } from '../app/core/passkey';
import { find } from './dom';
import { ICON, MARK } from './icons';
import { RequestError, type Session } from './session';
import { TEXT } from './texts';
import { THEME_BUTTON, wireThemeButton } from './theme';

const REASONS: Record<string, string> = { invalid_credentials: TEXT.wrongPassword, email_not_verified: TEXT.verifyEmail, too_many_requests: TEXT.tooMany };

export function showLogin(root: HTMLElement, session: Session, onSignedIn: () => void): void {
  root.innerHTML = `<main class="login">${THEME_BUTTON}
    <div>${MARK}<h1>Sigo</h1><p>${TEXT.sub}</p></div>
    <form novalidate>
      <input name="email" type="email" autocomplete="username" placeholder="${TEXT.email}" required autofocus>
      <input name="password" type="password" autocomplete="current-password" placeholder="${TEXT.password}" required>
      <div class="err" role="alert"></div>
      <button class="go" type="submit">${TEXT.enter}</button>
      <button class="bio" type="button" hidden>${ICON.fingerprint}${TEXT.biometrics}</button>
    </form>
    <div class="foot"><a href="./">${TEXT.create}</a><button type="button" id="lang" translate="no">${TEXT.otherLanguage}</button></div>
  </main>`;
  const form = find<HTMLFormElement>('form', root), button = find<HTMLButtonElement>('.go', form), biometrics = find<HTMLButtonElement>('.bio', form);
  const value = (name: string) => find<HTMLInputElement>(`[name=${name}]`, form).value;
  wireThemeButton(root);
  find('#lang', root).onclick = () => setLanguage(EN ? 'pt' : 'en');
  void canUsePasskey().then(available => { biometrics.hidden = !available; });

  const enter = async (signIn: () => Promise<void>): Promise<void> => {
    button.disabled = biometrics.disabled = true;
    try { await signIn(); onSignedIn(); }
    catch (error) {
      button.disabled = biometrics.disabled = false;
      find('.err', form).textContent = error instanceof PasskeyError ? TEXT.biometricsOff : error instanceof RequestError ? REASONS[error.code] ?? error.message : String(error);
    }
  };
  biometrics.onclick = () => enter(() => session.signInWithPasskey());
  form.onsubmit = event => {
    event.preventDefault();
    const email = value('email').trim(), password = value('password');
    if (email && password) void enter(() => session.signIn(email, password));
  };
}
