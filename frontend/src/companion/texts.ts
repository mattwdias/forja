import { EN } from '../app/core/i18n/language';

const pt = {
  sub: 'Converse com o seu sistema.', email: 'E-mail', password: 'Senha', enter: 'Entrar', biometrics: 'Entrar com biometria', create: 'Criar conta', otherLanguage: 'English',
  placeholder: 'Fale com o Sigo…', hello: (name: string) => `Oi${name ? ', ' + name : ''}.`, ask: 'O que você quer saber hoje?', newChat: 'Nova conversa', lightTheme: 'Tema claro', darkTheme: 'Tema escuro', leave: 'Sair',
  listening: 'Ouvindo…', preparing: (percent: number) => `Preparando a voz · ${percent}%`, thinking: 'Pensando…', speaking: 'Falando…', checking: 'Consultando seus dados…', talk: 'Falar', stop: 'Parar', hush: 'Parar de falar', send: 'Enviar',
  offline: 'Sem conexão com o servidor.', wrongPassword: 'E-mail ou senha incorretos.', verifyEmail: 'Confirme seu e-mail antes de entrar (veja a caixa de entrada).',
  biometricsOff: 'Biometria cancelada, ou ainda não cadastrada neste aparelho. O cadastro é no app: Perfil → E-mail e senha.',
  tooMany: 'Muitas tentativas. Tente de novo em alguns minutos.', noRecognition: 'Este navegador não reconhece fala. Use o Chrome, o Edge ou o Safari.', allowMicrophone: 'Libere o microfone para falar.',
  onlyMe: 'Só a minha voz', onlyMeOn: 'Ouvindo só a sua voz', onlyMeOff: 'Ouvindo qualquer voz', otherVoice: 'Ouvi outra voz', filterFailed: 'Não deu para abrir a calibragem. Confira a internet.',
  readAloud: 'Leia em voz alta', phrase: (step: number, total: number) => `Frase ${step} de ${total}`, preparingCalibration: (percent: number) => `Preparando a calibragem · ${percent}%`, cancel: 'Cancelar', again: 'Refazer', useIt: 'Usar',
  sampleShort: 'Ficou curta. Leia a frase inteira.', sampleNoisy: 'Tem barulho demais. Abaixe a TV e leia de novo.', sampleDifferent: 'Não pareceu a mesma voz. Leia de novo.', sampleRestarted: 'As frases não combinaram. Vamos começar de novo.',
  testIt: 'Pronto. Fale algo para testar.', recognized: 'Reconheci você.', notRecognized: 'Não reconheci. Fale uma frase inteira ou refaça.', signatureNote: 'A assinatura da voz fica só neste aparelho. Reconhecimento: WeSpeaker (CC BY 4.0).',
  moduleOff: 'O assistente está desligado. Ligue no app: Perfil → Módulos.',
};
const en: typeof pt = {
  sub: 'Talk to your system.', email: 'Email', password: 'Password', enter: 'Sign in', biometrics: 'Sign in with biometrics', create: 'Create account', otherLanguage: 'Português',
  placeholder: 'Talk to Sigo…', hello: name => `Hi${name ? ', ' + name : ''}.`, ask: 'What do you want to know today?', newChat: 'New chat', lightTheme: 'Light theme', darkTheme: 'Dark theme', leave: 'Sign out',
  listening: 'Listening…', preparing: percent => `Getting the voice ready · ${percent}%`, thinking: 'Thinking…', speaking: 'Speaking…', checking: 'Checking your data…', talk: 'Talk', stop: 'Stop', hush: 'Stop talking', send: 'Send',
  offline: 'No connection to the server.', wrongPassword: 'Wrong email or password.', verifyEmail: 'Confirm your email before signing in (check your inbox).',
  biometricsOff: 'Biometrics canceled, or not set up on this device yet. Set it up in the app: Profile → Email and password.',
  tooMany: 'Too many attempts. Try again in a few minutes.', noRecognition: "This browser can't recognize speech. Use Chrome, Edge or Safari.", allowMicrophone: 'Allow the microphone to talk.',
  onlyMe: 'Only my voice', onlyMeOn: 'Listening only to you', onlyMeOff: 'Listening to any voice', otherVoice: 'I heard another voice', filterFailed: "Couldn't open the calibration. Check your connection.",
  readAloud: 'Read aloud', phrase: (step, total) => `Phrase ${step} of ${total}`, preparingCalibration: percent => `Getting the calibration ready · ${percent}%`, cancel: 'Cancel', again: 'Redo', useIt: 'Use it',
  sampleShort: 'Too short. Read the whole phrase.', sampleNoisy: 'Too much noise. Turn the TV down and read it again.', sampleDifferent: "That didn't sound like the same voice. Read it again.", sampleRestarted: "The phrases didn't match. Let's start over.",
  testIt: 'Done. Say something to test it.', recognized: 'I recognized you.', notRecognized: "I didn't recognize you. Say a full sentence or redo it.", signatureNote: 'Your voice signature stays on this device. Recognition: WeSpeaker (CC BY 4.0).',
  moduleOff: 'The assistant is turned off. Turn it on in the app: Profile → Modules.',
};
export const TEXT = EN ? en : pt;
