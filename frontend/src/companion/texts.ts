import { EN } from '../app/core/i18n/language';

const pt = {
  sub: 'Converse com o seu sistema.', email: 'E-mail', password: 'Senha', enter: 'Entrar', biometrics: 'Entrar com biometria', create: 'Criar conta', otherLanguage: 'English',
  placeholder: 'Fale com o Sigo…', hello: (name: string) => `Oi${name ? ', ' + name : ''}.`, ask: 'O que você quer saber hoje?', newChat: 'Nova conversa', leave: 'Sair',
  listening: 'Ouvindo…', preparing: 'Preparando a voz…', thinking: 'Pensando…', speaking: 'Falando…', checking: 'Consultando seus dados…', talk: 'Falar', stop: 'Parar', send: 'Enviar',
  offline: 'Sem conexão com o servidor.', wrongPassword: 'E-mail ou senha incorretos.', verifyEmail: 'Confirme seu e-mail antes de entrar (veja a caixa de entrada).',
  biometricsOff: 'Biometria cancelada, ou ainda não cadastrada neste aparelho. O cadastro é no app: Perfil → E-mail e senha.',
  tooMany: 'Muitas tentativas. Tente de novo em alguns minutos.', noRecognition: 'Este navegador não reconhece fala. Use o Chrome, o Edge ou o Safari.', allowMicrophone: 'Libere o microfone para falar.',
  moduleOff: 'O assistente está desligado. Ligue no app: Perfil → Módulos.',
};
const en: typeof pt = {
  sub: 'Talk to your system.', email: 'Email', password: 'Password', enter: 'Sign in', biometrics: 'Sign in with biometrics', create: 'Create account', otherLanguage: 'Português',
  placeholder: 'Talk to Sigo…', hello: name => `Hi${name ? ', ' + name : ''}.`, ask: 'What do you want to know today?', newChat: 'New chat', leave: 'Sign out',
  listening: 'Listening…', preparing: 'Getting the voice ready…', thinking: 'Thinking…', speaking: 'Speaking…', checking: 'Checking your data…', talk: 'Talk', stop: 'Stop', send: 'Send',
  offline: 'No connection to the server.', wrongPassword: 'Wrong email or password.', verifyEmail: 'Confirm your email before signing in (check your inbox).',
  biometricsOff: 'Biometrics canceled, or not set up on this device yet. Set it up in the app: Profile → Email and password.',
  tooMany: 'Too many attempts. Try again in a few minutes.', noRecognition: "This browser can't recognize speech. Use Chrome, Edge or Safari.", allowMicrophone: 'Allow the microphone to talk.',
  moduleOff: 'The assistant is turned off. Turn it on in the app: Profile → Modules.',
};
export const TEXT = EN ? en : pt;
