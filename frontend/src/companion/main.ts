// Sigo Companion (companion.html): só entrar, conversar e falar, em cima da mesma API do app.
// Página leve, sem Angular: abre rápido e instala à parte. A conta é a mesma do app.
import { LOCALE } from '../app/core/i18n/language';
import { ChatView } from './chat-view';
import { find } from './dom';
import { showLogin } from './login-view';
import { Session } from './session';
import { startTheme } from './theme';

document.documentElement.lang = LOCALE;
startTheme();
const root = find('#cp');
let chat: ChatView | null = null;
const session = new Session(openLogin);

function openLogin(): void {
  chat?.close();
  chat = null;
  showLogin(root, session, openChat);
}
function openChat(): void {
  chat = new ChatView(root, session, openLogin);
  if (/voz=1/.test(location.hash)) setTimeout(() => chat?.startVoice(), 300); // atalho do app instalado
}

if (session.signedIn) {
  openChat(); // abre já; o nome chega logo depois
  session.loadUser().then(() => chat?.greetByName()).catch(() => undefined);
} else openLogin();

navigator.serviceWorker?.register('sw.js').catch(() => undefined);
