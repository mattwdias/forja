import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Enrollment, PHRASES, type SampleProblem, type VoiceSample } from '../../../../../voice/enrollment';
import { isSameVoice, type Rigor, similarity, type Voiceprint } from '../../../../../voice/voiceprint';
import { saveVoiceprint } from '../../../../../voice/voiceprint-store';
import { LANGUAGE } from '../../../../core/i18n/language';
import type { Option } from '../../../../model/labels';
import { Icon } from '../../../../ui/icon/icon';
import { Progress } from '../../../../ui/progress/progress';
import { Segment } from '../../../../ui/segment/segment';
import { VoiceModeService } from '../voice-mode.service';

export const RIGORS: Option<Rigor>[] = [['loose', 'Flexível'], ['normal', 'Normal'], ['strict', 'Rigoroso']];

const PROBLEMS: Record<SampleProblem, string> = {
  short: 'Ficou curta. Leia a frase inteira, sem pausas longas.',
  noisy: 'Tem barulho demais. Abaixe a TV ou a música e leia de novo.',
  different: 'Não pareceu a mesma voz. Leia de novo, sem ninguém falando junto.',
  restarted: 'As frases não combinaram entre si. Vamos começar de novo.',
};

/** Calibragem de "Só a minha voz": a pessoa lê algumas frases, testa e liga. */
@Component({
  selector: 'sigo-voice-calibration',
  imports: [Icon, Progress, Segment],
  templateUrl: './voice-calibration.html',
  host: { class: 'av-cal' },
})
export class VoiceCalibration {
  protected readonly voice = inject(VoiceModeService);
  protected readonly phrases = PHRASES[LANGUAGE];
  protected readonly rigors = RIGORS;
  private enrollment = new Enrollment(this.phrases.length);

  protected readonly step = signal(0);
  private readonly problem = signal<SampleProblem | null>(null);
  protected readonly message = computed(() => { const problem = this.problem(); return problem ? PROBLEMS[problem] : ''; });
  /** pronta, falta testar e ligar */
  protected readonly print = signal<Voiceprint | null>(null);
  protected readonly rigor = signal(this.voice.settings().rigor);
  private readonly tested = signal<VoiceSample | null>(null);
  protected readonly recognized = computed(() => {
    const sample = this.tested(), print = this.print();
    return sample && print ? isSameVoice(similarity(sample.voiceprint, print), { rigor: this.rigor(), moment: 'end', seconds: sample.seconds }) : null;
  });

  constructor() { effect(() => { const sample = this.voice.sample(); if (sample) untracked(() => this.hear(sample)); }); }

  private hear(sample: VoiceSample): void {
    if (this.print()) return this.tested.set(sample);
    this.problem.set(this.enrollment.add(sample));
    this.step.set(this.enrollment.count);
    if (!this.problem()) this.voice.phraseAccepted(this.enrollment.count);
    if (this.enrollment.done) this.print.set(this.enrollment.voiceprint);
  }
  protected again(): void {
    this.enrollment = new Enrollment(this.phrases.length);
    this.step.set(0);
    this.problem.set(null);
    this.print.set(null);
    this.tested.set(null);
  }
  protected finish(print: Voiceprint): void {
    saveVoiceprint(print);
    this.voice.change({ onlyMe: true, rigor: this.rigor() });
    this.voice.endCalibration();
  }
}
