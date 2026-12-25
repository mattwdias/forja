import { LANGUAGE } from '../app/core/i18n/language';
import { Enrollment, PHRASES, type SampleProblem, type VoiceSample } from '../voice/enrollment';
import { loadVoiceSettings } from '../voice/settings';
import { isSameVoice, similarity } from '../voice/voiceprint';
import { saveVoiceprint } from '../voice/voiceprint-store';
import { find, showLoading } from './dom';
import { TEXT } from './texts';
import type { VoiceConversation } from './voice-conversation';

const PROBLEMS: Record<SampleProblem, string> = { short: TEXT.sampleShort, noisy: TEXT.sampleNoisy, different: TEXT.sampleDifferent, restarted: TEXT.sampleRestarted };
const phrases = PHRASES[LANGUAGE];

/** Calibragem de "Só a minha voz", por cima da conversa: ler as frases, testar e ligar. Devolve como fechar. */
export function openCalibration(root: HTMLElement, voice: VoiceConversation, onSaved: () => void): () => void {
  let enrollment = new Enrollment(phrases.length), ready = false, percent = 0;
  const panel = document.createElement('section');
  panel.className = 'cal';
  panel.innerHTML = `<small class="step"></small><h2></h2><div class="load" role="progressbar"><i></i></div><p role="status"></p><div class="row"><button type="button" class="no"></button><button type="button" class="yes">${TEXT.useIt}</button></div><small>${TEXT.signatureNote}</small>`;
  const step = find('.step', panel), bar = find('.load', panel), phrase = find('h2', panel), status = find('p', panel), no = find<HTMLButtonElement>('.no', panel), yes = find<HTMLButtonElement>('.yes', panel);

  const show = (message = '') => {
    const { done, count } = enrollment;
    step.textContent = done ? TEXT.onlyMe : `${TEXT.readAloud} · ${TEXT.phrase(count + 1, phrases.length)}`;
    phrase.textContent = done ? TEXT.testIt : phrases[count];
    status.textContent = ready ? message : TEXT.preparingCalibration(percent);
    no.textContent = done ? TEXT.again : TEXT.cancel;
    yes.hidden = !done;
  };
  const close = () => { panel.remove(); voice.calibrate(null); };
  const hear = (sample: VoiceSample) => {
    if (!enrollment.done) { const problem = enrollment.add(sample); if (!problem) voice.phraseAccepted(enrollment.count); return show(problem ? PROBLEMS[problem] : ''); }
    const isPerson = isSameVoice(similarity(sample.voiceprint, enrollment.voiceprint), { rigor: loadVoiceSettings().rigor, moment: 'end', seconds: sample.seconds });
    show(isPerson ? TEXT.recognized : TEXT.notRecognized);
  };
  no.onclick = () => { if (!enrollment.done) return close(); enrollment = new Enrollment(phrases.length); show(); };
  yes.onclick = () => { saveVoiceprint(enrollment.voiceprint); close(); voice.setOnlyMe(true); onSaved(); };

  show();
  root.appendChild(panel);
  voice.calibrate({
    onLoading: loading => { if (ready) return; percent = loading.percent; showLoading(bar, loading); show(); },
    onReady: () => { ready = true; showLoading(bar, null); show(); },
    onSample: hear, onFailed: () => { showLoading(bar, null); status.textContent = TEXT.filterFailed; },
  });
  return () => panel.remove();
}
