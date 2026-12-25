import { EN, setLanguage } from '../app/core/i18n/language';
import { find } from './dom';
import { MARK } from './icons';
import { RequestError, type Session } from './session';
import { TEXT } from './texts';

const REASONS: Record<string, string> = { invalid_credentials: TEXT.wrongPassword, email_not_verified: TEXT.verifyEmail, too_many_requests: TEXT.tooMany };

export function showLogin(root: HTMLElement, session: Session, onSignedIn: () => void): void {
  root.innerHTML = `<main class="login">
    <div>${MARK}<h1>Sigo</h1><p>${TEXT.sub}</p></div>
    <form novalidate>
      <input name="email" type="email" autocomplete="username" placeholder="${TEXT.email}" required autofocus>
      <input name="password" type="password" autocomplete="current-password" placeholder="${TEXT.password}" required>
      <div class="err" role="alert"></div>
      <button class="go" type="submit">${TEXT.enter}</button>
    </form>
    <div class="foot"><a href="./">${TEXT.create}</a><button type="button" id="lang" translate="no">${TEXT.otherLanguage}</button></div>
  </main>`;
  const form = find<HTMLFormElement>('form', root), button = find<HTMLButtonElement>('.go', form);
  const value = (name: string) => find<HTMLInputElement>(`[name=${name}]`, form).value;
  find('#lang', root).onclick = () => setLanguage(EN ? 'pt' : 'en');
  form.onsubmit = async event => {
    event.preventDefault();
    const email = value('email').trim(), password = value('password');
    if (!email || !password) return;
    button.disabled = true;
    try { await session.signIn(email, password); onSignedIn(); }
    catch (error) {
      button.disabled = false;
      find('.err', form).textContent = error instanceof RequestError ? REASONS[error.code] ?? error.message : String(error);
    }
  };
}
