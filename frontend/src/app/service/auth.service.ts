import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';
import { StateService } from './state.service';
import { deviceTimeZone } from '../core/dates';
import { createPasskey, PasskeyError, type PasskeyFailure, signWithPasskey } from '../core/passkey';
import type { ApiTokenDto, PasskeyDto, PasskeySignInOptions, PasskeySignUpOptions } from '../model/api.types';

export interface Credentials { email: string; password: string; name?: string }
interface Session { token: string; verification_required?: boolean; email?: string }

const PASSKEY_FAILURES: Record<PasskeyFailure, string> = {
  cancelled: 'Biometria cancelada, ou ainda não cadastrada neste aparelho.', already_added: 'Este aparelho já está cadastrado.',
  wrong_address: 'A biometria só funciona no endereço oficial do Sigo.', failed: 'O aparelho não conseguiu usar a biometria. Tente de novo.',
};
/** O erro do aparelho com um texto para a pessoa. */
const explained = (error: unknown): never => { throw error instanceof PasskeyError ? new Error(PASSKEY_FAILURES[error.reason]) : error; };

/** Entrar, criar conta, senha esquecida, links do e-mail, biometria e tokens de API. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly store = inject(StateService);

  async login(credentials: Credentials): Promise<void> { await this.enter(await this.post<Session>('login', credentials)); }
  /** Entra com a digital ou o rosto, sem digitar nada. */
  async loginWithPasskey(): Promise<void> {
    const answer = await signWithPasskey(await this.post<PasskeySignInOptions>('passkeys/login/options')).catch(explained);
    await this.enter(await this.post<Session>('passkeys/login', answer));
  }
  /** Devolve o e-mail a confirmar, ou null se a conta já entrou. */
  async register(credentials: Credentials): Promise<string | null> {
    const session = await this.post<Session>('register', { ...credentials, timezone: deviceTimeZone() });
    if (session.verification_required) return session.email ?? credentials.email;
    await this.enter(session);
    return null;
  }
  async logout(): Promise<void> {
    await this.post('logout').catch(() => undefined);
    this.forget();
  }
  /** Esquece a sessão deste navegador, sem avisar o servidor. */
  forget(): void { this.api.setToken(null); this.store.clear(); }

  forgotPassword(email: string) { return this.post('forgot-password', { email }); }
  async resetPassword(token: string, password: string): Promise<void> { await this.enter(await this.post<Session>('reset-password', { token, password })); }
  resendVerification(email: string) { return this.post('resend-verification', { email }); }
  async verifyEmail(token: string): Promise<void> { this.forget(); await this.enter(await this.post<Session>('verify-email', { token })); }
  async confirmNewEmail(token: string): Promise<string> {
    const result = await this.post<{ email?: string; data?: { email: string } }>('email/confirm', { token });
    return result.data?.email ?? result.email ?? '';
  }

  async changeEmail(newEmail: string, password: string) { return (await this.post<{ data: { pending: boolean; email: string } }>('email', { new_email: newEmail, password })).data; }
  changePassword(current: string, next: string) { return this.post('password', { current_password: current, new_password: next }); }

  passkeys() { return this.api.get<PasskeyDto[]>('/api/auth/passkeys'); }
  /** Cadastra a biometria deste aparelho. */
  async addPasskey(password: string, name: string): Promise<void> {
    const { data } = await this.post<{ data: PasskeySignUpOptions }>('passkeys/options', { password });
    await this.post('passkeys', { ...await createPasskey(data).catch(explained), name });
  }
  removePasskey(id: string) { return this.api.request('DELETE', `/api/auth/passkeys/${id}`); }

  tokens() { return this.api.get<ApiTokenDto[]>('/api/auth/tokens'); }
  async createToken(name: string) { return (await this.post<{ data: { token: string } }>('tokens', { name })).data.token; }
  revokeToken(id: string) { return this.api.request('DELETE', `/api/auth/tokens/${id}`); }

  private post<T = unknown>(path: string, body?: unknown) { return this.api.request<T>('POST', '/api/auth/' + path, body); }
  private async enter(session: Session): Promise<void> { this.api.setToken(session.token); await this.store.refresh(); }
}
