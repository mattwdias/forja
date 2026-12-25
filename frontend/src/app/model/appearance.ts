import type { Settings } from './api.types';

export interface Background { id: string; name: string; css: string }
/** Fundo de quem ainda não escolheu e da tela de login: a foto que vem com o app. */
export const DEFAULT_BACKGROUND = 'estacao';
export const BACKGROUNDS: Background[] = [
  { id: 'estacao', name: 'Estação', css: 'url(fundo-estacao.jpg)' },
  { id: 'aurora', name: 'Aurora', css: 'radial-gradient(900px 500px at 15% 10%,rgba(56,189,248,.55),transparent 60%),radial-gradient(800px 500px at 85% 30%,rgba(167,139,250,.5),transparent 60%),radial-gradient(900px 600px at 50% 100%,rgba(52,211,153,.35),transparent 60%),linear-gradient(#07080c,#07080c)' },
  { id: 'brasa', name: 'Brasa', css: 'radial-gradient(1000px 600px at 80% 0%,rgba(255,122,61,.65),transparent 60%),radial-gradient(800px 500px at 0% 100%,rgba(244,63,94,.4),transparent 60%),linear-gradient(#0c0807,#0c0807)' },
  { id: 'oceano', name: 'Oceano', css: 'linear-gradient(160deg,#0b1f3a 0%,#06101f 55%,#030712 100%),radial-gradient(800px 400px at 70% 20%,rgba(56,189,248,.35),transparent 60%)' },
  { id: 'floresta', name: 'Floresta', css: 'radial-gradient(1000px 600px at 20% 0%,rgba(52,211,153,.45),transparent 60%),linear-gradient(180deg,#06120d,#030806)' },
  { id: 'crepusculo', name: 'Crepúsculo', css: 'linear-gradient(180deg,#2a1745 0%,#5b2149 45%,#c2410c 100%)' },
  { id: 'grafite', name: 'Grafite', css: 'repeating-linear-gradient(45deg,rgba(255,255,255,.035) 0 2px,transparent 2px 14px),linear-gradient(180deg,#17171b,#0b0b0d)' },
];
export const ACCENTS: { name: string; color: string }[] = [
  { name: 'Branco', color: '#ffffff' }, { name: 'Brasa', color: '#ff7a3d' }, { name: 'Ouro', color: '#f5b942' }, { name: 'Gelo', color: '#38bdf8' },
  { name: 'Ametista', color: '#a78bfa' }, { name: 'Jade', color: '#34d399' }, { name: 'Carmim', color: '#f43f5e' },
];

export type AppearanceSettings = Pick<Settings, 'accent_color' | 'background_preset' | 'background_dim' | 'background_url'>;

/** Tamanho em que as fotos sobem para o servidor. */
export const AVATAR = { side: 320, quality: .85 }, BACKGROUND_PHOTO = { side: 1600, quality: .78 };
