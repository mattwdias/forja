import { BASE_PATH } from '../app/core/base-path';
import { LANGUAGE } from '../app/core/i18n/language';
import { signWithPasskey } from '../app/core/passkey';
import { readLines } from '../app/core/ndjson';
import type { AnswerEvent, MessageDto, PasskeySignInOptions, SpokenSentence, UserDto } from '../app/model/api.types';
import { storage } from './dom';
import { TEXT } from './texts';

const TOKEN_KEY = 'forja.token'; // o mesmo do app: entrar em um vale para o outro
const CONVERSATION_KEY = 'sigo.cp.conv';

export class RequestError extends Error { constructor(message: string, readonly code = '') { super(message); } }

/** A conta e a conversa em cima da mesma API do app. */
export class Session {
  private token = storage.get(TOKEN_KEY);
  private conversation = storage.get(CONVERSATION_KEY);
  private user: UserDto | null = null;

  /** `onExpired`: o servidor não aceita mais o login guardado. */
  constructor(private readonly onExpired: () => void) {}

  get signedIn(): boolean { return !!this.token; }
  get firstName(): string { return this.user?.name.trim().split(/\s+/)[0] ?? ''; }

  signIn(email: string, password: string): Promise<void> { return this.enter('/api/auth/login', { email, password }); }
  /** Entra com a digital ou o rosto. O cadastro do aparelho é no app: Perfil → E-mail e senha. */
  async signInWithPasskey(): Promise<void> {
    await this.enter('/api/auth/passkeys/login', await signWithPasskey(await this.request<PasskeySignInOptions>('POST', '/api/auth/passkeys/login/options')));
  }
  async loadUser(): Promise<void> { this.user = (await this.request<{ user: UserDto }>('GET', '/api/auth/me')).user; }
  signOut(): void {
    if (this.token) this.fetch('POST', '/api/auth/logout').catch(() => undefined);
    this.forget();
  }

  startNewChat(): void { this.setConversation(''); }
  async history(): Promise<MessageDto[]> {
    if (!this.conversation) return [];
    try { return (await this.request<{ messages: MessageDto[] }>('GET', `/api/assistant/conversations/${encodeURIComponent(this.conversation)}`)).messages; }
    catch (error) {
      if (!(error instanceof RequestError && error.code === 'network')) this.startNewChat(); // a conversa não existe mais; sem conexão, ela continua guardada
      return [];
    }
  }

  async ask(content: string, voice: boolean, onTool: () => void): Promise<MessageDto> {
    const response = await this.fetch('POST', '/api/assistant/messages', { content, voice, stream: true, conversation_id: this.conversation || undefined });
    if (!response.ok || !response.body) throw await this.failure(response);
    let reply: MessageDto | null = null;
    await readLines<AnswerEvent>(response.body, event => {
      if (event.type === 'tool') onTool();
      else if (event.type === 'error') throw new RequestError(event.error.message, event.error.code);
      else if (event.type === 'done') { this.setConversation(event.data.conversation_id); reply = event.data.reply; }
    });
    if (!reply) throw new RequestError(TEXT.offline);
    return reply;
  }
  async phonemes(text: string): Promise<SpokenSentence[]> {
    try { return (await this.request<{ data: { sentences: SpokenSentence[] } }>('POST', '/api/voice/phonemize', { text })).data.sentences; } catch { return []; }
  }

  private async enter(path: string, proof: object): Promise<void> {
    const { token, user } = await this.request<{ token: string; user: UserDto }>('POST', path, proof);
    this.token = token;
    this.user = user;
    storage.set(TOKEN_KEY, token);
  }
  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await this.fetch(method, path, body);
    if (!response.ok) throw await this.failure(response);
    return await response.json() as T;
  }
  private async fetch(method: string, path: string, body?: unknown): Promise<Response> {
    const headers = { 'content-type': 'application/json', 'x-lang': LANGUAGE, ...(this.token && { authorization: `Bearer ${this.token}` }) };
    try { return await fetch(BASE_PATH + path, { method, headers, body: body == null ? undefined : JSON.stringify(body) }); }
    catch { throw new RequestError(TEXT.offline, 'network'); }
  }
  private async failure(response: Response): Promise<RequestError> {
    if (response.status === 401 && this.token) { this.forget(); this.onExpired(); return new RequestError('', 'unauthorized'); }
    const { error } = await response.json().catch(() => ({})) as { error?: { message: string; code: string } };
    return new RequestError(error?.message ?? `Erro ${response.status}`, error?.code);
  }
  private setConversation(id: string): void { this.conversation = id; storage.set(CONVERSATION_KEY, id); }
  private forget(): void { this.token = ''; this.user = null; storage.set(TOKEN_KEY, ''); this.setConversation(''); }
}
