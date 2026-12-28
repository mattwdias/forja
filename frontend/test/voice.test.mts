// Testes da voz no celular: quem é fraco, o que ele baixa e o que muda depois de a página morrer. Rodar: npm run test:unit
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, test } from 'node:test';
import type { DeviceFacts } from '../src/voice/device.ts';

// o frontend importa sem extensão (quem resolve é o build); o Node precisa dela
registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && !name.endsWith('.ts') ? `${name}.ts` : name, context) });
const { isLight, isMobile } = await import('../src/voice/device.ts');
const { lighter, loadVoiceSettings, saveVoiceSettings, SYSTEM_VOICE, voiceFor } = await import('../src/voice/settings.ts');
const { afterWakeWord } = await import('../src/voice/wake-word.ts');

const stored = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value), removeItem: (key: string) => void stored.delete(key),
} });
beforeEach(() => stored.clear());

const iphone = (screenWidth: number): DeviceFacts => ({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1', platform: 'iPhone', touchPoints: 5, screenWidth });
const android = (memoryGb?: number): DeviceFacts => ({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K) Chrome/143 Mobile', platform: 'Linux armv81', touchPoints: 5, mobile: true, memoryGb, screenWidth: 412 });
const mac: DeviceFacts = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', platform: 'MacIntel', touchPoints: 0, screenWidth: 900 };

test('celular fraco: iPhone pequeno ou antigo, Android com menos de 8 GB, iPad e quem não diz a memória', () => {
  for (const [name, facts] of Object.entries({ 'iPhone SE 3': iphone(375), 'SE com zoom': iphone(320), 'iPhone 13': iphone(390), 'iPhone 11': iphone(414), 'Android de 4 GB': android(4), 'Firefox no Android': android(), iPad: { ...mac, touchPoints: 5 } })) {
    assert.equal(isMobile(facts), true, name);
    assert.equal(isLight(facts), true, name);
  }
});
test('celular forte e computador seguem com os modelos de sempre', () => {
  for (const [name, facts] of Object.entries({ 'iPhone 15': iphone(393), 'iPhone 16 Pro': iphone(402), 'iPhone 15 Pro Max': iphone(430), 'Android de 8 GB': android(8), Mac: mac, 'PC com 4 GB': { ...mac, platform: 'Win32', mobile: false, memoryGb: 4 } })) {
    assert.equal(isLight(facts), false, name);
  }
});

test('celular fraco começa com o Whisper leve e a voz do Sigo', () => {
  const { stt, voice, device } = loadVoiceSettings(true);
  assert.deepEqual({ stt, voice, device }, { stt: 'fast', voice: 'pm_alex', device: 'auto' });
  assert.equal(loadVoiceSettings(false).stt, 'fast');
});
test('ajustes antigos não trazem os modelos pesados para o celular fraco, e o resto fica', () => {
  stored.set('forja.voz', JSON.stringify({ stt: 'small', voice: 'pf_dora', device: 'webgpu', wake: false, speed: 1.2 }));
  assert.deepEqual(loadVoiceSettings(true), { engine: 'local', stt: 'fast', voice: 'pm_alex', device: 'auto', wake: false, speed: 1.2, onlyMe: true, rigor: 'normal' }); // sem impressão de voz salva, ligado não filtra nada
  assert.equal(loadVoiceSettings(false).stt, 'small'); // no computador vale o que a pessoa escolheu
});
test('no celular fraco, o que a pessoa escolhe depois disso vale', () => {
  saveVoiceSettings({ ...loadVoiceSettings(true), stt: 'base' });
  assert.equal(loadVoiceSettings(true).stt, 'base');
  saveVoiceSettings({ ...loadVoiceSettings(true), voice: SYSTEM_VOICE });
  assert.equal(loadVoiceSettings(true).voice, SYSTEM_VOICE);
});
test('a voz do celular, que era a de fábrica no celular fraco, dá lugar à do Sigo', () => {
  stored.set('forja.voz', JSON.stringify({ stt: 'base', voice: SYSTEM_VOICE, v: 2 }));
  assert.deepEqual([loadVoiceSettings(true).voice, loadVoiceSettings(true).stt], ['pm_alex', 'fast']);
  assert.equal(loadVoiceSettings(false).voice, SYSTEM_VOICE); // ali foi a pessoa que escolheu
});
test('a Dora, que era a de fábrica, dá lugar ao Alex; escolhida depois disso, ela fica', () => {
  stored.set('forja.voz', JSON.stringify({ v: 4, voice: 'pf_dora' }));
  assert.equal(loadVoiceSettings(false).voice, 'pm_alex');
  saveVoiceSettings({ ...loadVoiceSettings(false), voice: 'pf_dora' });
  assert.equal(loadVoiceSettings(false).voice, 'pf_dora');
});
test('depois de a página morrer: modelos leves e a voz do celular; se já eram, o navegador, quando ele sabe ouvir', () => {
  const strong = loadVoiceSettings(false), first = lighter(strong, true);
  assert.deepEqual([first.engine, first.stt, first.voice], ['local', 'fast', SYSTEM_VOICE]);
  assert.equal(lighter(first, true).engine, 'browser');
  assert.equal(lighter(first, false).engine, 'local');
});
test('a voz do celular serve nas duas línguas', () => {
  assert.equal(voiceFor('en', SYSTEM_VOICE), SYSTEM_VOICE);
  assert.equal(voiceFor('en', 'pf_dora'), 'am_puck');
  for (const gone of ['pm_santa', 'am_michael']) assert.equal(voiceFor('pt', gone), 'pm_alex', gone); // vozes que saíram com o Kokoro
});

test('"Sigo" como o Whisper leve escreve', () => {
  for (const heard of ['Sigo, o que falta fazer hoje?', 'Tigo o que falta fazer hoje.', 'É iSIGU, o que falta fazer hoje?', 'Oi, cico! O que falta fazer hoje?']) assert.match(afterWakeWord(heard) ?? '', /^o que falta fazer hoje/i, heard);
  for (const other of ['Eu digo que sim, pode deixar comigo.', 'Bom dia a todos, hoje vai chover.', 'Segundo o médico, está tudo bem.']) assert.equal(afterWakeWord(other), null, other);
});
test('"Sigo" como o Moonshine escreve em inglês', () => {
  for (const heard of ['Seago, how is my day going?', 'Hey Seagull, how is my day going?', 'C go, how is my day going?', 'Ksego, how is my day going?', 'Okay, Seago, how is my day going?']) assert.equal(afterWakeWord(heard), 'how is my day going?', heard);
  for (const other of ['See you later, I have to go now.', 'Say it again, please.', 'Good morning everyone, it will rain today.', "What's left today?"]) assert.equal(afterWakeWord(other), null, other);
});
