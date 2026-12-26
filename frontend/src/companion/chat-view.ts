import { escapeHtml, markdownToHtml } from '../app/core/markdown';
import { revealWords } from '../app/core/reveal-words';
import { openCalibration } from './calibration';
import { find, showLoading } from './dom';
import { ICON, MARK } from './icons';
import { RequestError, type Session } from './session';
import { TEXT } from './texts';
import { THEME_BUTTON, wireThemeButton } from './theme';
import { VoiceConversation } from './voice-conversation';

const MAX_INPUT_HEIGHT = 160;
const HISTORY_SIZE = 40;
/** #/metas abre a tela no app principal */
const toHtml = (text: string) => markdownToHtml(text, { appPage: './' });

/** A conversa: mensagens, campo de texto e o modo voz, que troca o campo por um orbe. */
export class ChatView {
  private busy = false;
  private closeCalibration: (() => void) | null = null;
  private readonly log: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly statusLine: HTMLElement;
  private readonly loadingBar: HTMLElement;
  private readonly voice = new VoiceConversation({
    onPhase: (phase, label) => { const orb = this.bar.querySelector<HTMLElement>('.voice'); if (orb) orb.dataset['s'] = phase; this.status(label); },
    onText: text => void this.send(text, true),
    onLevel: level => { const orb = this.bar.querySelector<HTMLElement>('.orb'); if (orb) orb.style.transform = `scale(${(0.92 + level * 0.18).toFixed(3)})`; },
    onLoading: loading => showLoading(this.loadingBar, loading),
    onStop: reason => { this.closeCalibration?.(); this.showComposer(); this.status(reason); },
  }, text => this.session.phonemes(text));

  constructor(private readonly root: HTMLElement, private readonly session: Session, onSignOut: () => void) {
    root.innerHTML = `<header>${MARK}<b>Sigo</b>
        <button class="ib" id="fresh" title="${TEXT.newChat}" aria-label="${TEXT.newChat}">${ICON.plus}</button>
        ${THEME_BUTTON}
        <button class="ib" id="out" title="${TEXT.leave}" aria-label="${TEXT.leave}">${ICON.leave}</button></header>
      <div id="log" aria-live="polite"></div>
      <footer><div class="status"></div><div class="load" role="progressbar" hidden><i></i></div><div id="bar"></div></footer>`;
    this.log = find('#log', root);
    this.bar = find('#bar', root);
    this.statusLine = find('.status', root);
    this.loadingBar = find('.load', root);
    wireThemeButton(root);
    find('#fresh', root).onclick = () => { this.voice.stop(); session.startNewChat(); this.greet(); };
    find('#out', root).onclick = () => { session.signOut(); onSignOut(); };
    this.showComposer();
    this.greet();
    void this.loadHistory();
  }

  close(): void { this.voice.stop(); }
  greet(): void { this.log.innerHTML = `<div class="hello"><h2>${escapeHtml(TEXT.hello(this.session.firstName))}</h2><p>${TEXT.ask}</p></div>`; }
  greetByName(): void { if (this.log.querySelector('.hello')) this.greet(); }

  startVoice(): void {
    if (this.busy) return;
    if (!VoiceConversation.supported) return this.status(TEXT.noRecognition);
    this.bar.innerHTML = `<div class="voice" data-s="listen"><button class="stop only" title="${TEXT.onlyMe}" aria-label="${TEXT.onlyMe}" ${this.voice.canFilter ? '' : 'hidden'}>${ICON.onlyMe}</button><button class="orb" title="${TEXT.hush}" aria-label="${TEXT.hush}"></button><button class="stop" title="${TEXT.stop}" aria-label="${TEXT.stop}">${ICON.stop}</button></div>`;
    find('.stop:not(.only)', this.bar).onclick = () => this.voice.stop();
    find('.orb', this.bar).onclick = () => this.voice.hush();
    const only = find<HTMLButtonElement>('.only', this.bar), mark = () => only.setAttribute('aria-pressed', String(this.voice.onlyMe));
    only.onclick = () => {
      if (!this.voice.setOnlyMe(!this.voice.onlyMe)) this.closeCalibration = openCalibration(this.root, this.voice, mark);
      mark();
    };
    mark();
    this.voice.start();
  }

  private async loadHistory(): Promise<void> {
    const messages = (await this.session.history()).slice(-HISTORY_SIZE);
    if (!messages.length || this.busy) return;
    this.log.innerHTML = '';
    messages.forEach(({ role, content }) => this.add(role === 'user' ? 'me' : 'ai', content));
    this.scrollToEnd();
  }

  private showComposer(): void {
    this.bar.innerHTML = `<form class="box"><textarea rows="1" placeholder="${TEXT.placeholder}" aria-label="${TEXT.placeholder}" enterkeyhint="send"></textarea><button class="act" type="button"></button></form>`;
    const input = find<HTMLTextAreaElement>('textarea', this.bar), action = find<HTMLButtonElement>('.act', this.bar);
    const update = () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, MAX_INPUT_HEIGHT) + 'px';
      const written = !!input.value.trim();
      action.className = `act ${written ? 'send' : 'mic'}`;
      action.innerHTML = written ? ICON.send : ICON.mic;
      action.title = written ? TEXT.send : TEXT.talk;
      action.setAttribute('aria-label', action.title);
    };
    const submit = () => { const text = input.value.trim(); if (!text || this.busy) return; input.value = ''; update(); void this.send(text, false); };
    input.oninput = update;
    input.onkeydown = event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); submit(); } };
    action.onclick = () => (input.value.trim() ? submit() : this.startVoice());
    find<HTMLFormElement>('form', this.bar).onsubmit = event => { event.preventDefault(); submit(); };
    update();
    if (matchMedia('(pointer:fine)').matches) input.focus();
  }

  private async send(text: string, byVoice: boolean): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.add('me', text);
    const bubble = this.add('ai', '');
    bubble.innerHTML = '<div class="typing"><i></i><i></i><i></i></div>';
    this.scrollToEnd();
    if (byVoice) this.voice.think(); else this.status('');
    try {
      const reply = await this.session.ask(text, byVoice, () => (byVoice ? this.voice.think(TEXT.checking) : this.status(TEXT.checking)));
      bubble.innerHTML = toHtml(reply.content);
      revealWords(bubble);
      this.finish();
      if (byVoice) await this.voice.answer(reply);
    } catch (error) {
      this.finish();
      const { message, code } = error instanceof RequestError ? error : new RequestError(String(error));
      if (!message) return bubble.remove(); // a sessão venceu: a tela já voltou para o login
      bubble.className = 'm err';
      bubble.textContent = code === 'module_disabled' ? TEXT.moduleOff : message;
      if (byVoice) this.voice.listen();
    }
  }
  private finish(): void { this.busy = false; if (!this.voice.active) this.status(''); this.scrollToEnd(); }

  private add(who: 'me' | 'ai', text: string): HTMLElement {
    this.log.querySelector('.hello')?.remove();
    const message = document.createElement('div');
    message.className = `m ${who}`;
    if (who === 'ai') message.innerHTML = toHtml(text); else message.textContent = text;
    this.log.appendChild(message);
    return message;
  }
  private status(text: string): void { this.statusLine.textContent = text; }
  private scrollToEnd(): void { this.log.scrollTop = this.log.scrollHeight; }
}
