import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../core/i18n/translator';
import type { LifeArea } from '../../model/api.types';
import type { Option } from '../../model/labels';
import { SUGGESTED_HABITS, SUGGESTED_VALUES, SUGGESTED_VICES } from '../../model/onboarding';
import { BackupService } from '../../service/backup.service';
import { NavigationService } from '../../service/navigation.service';
import { ProfileService } from '../../service/profile.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';
import { Field } from '../../ui/field/field';
import { FilePick } from '../../ui/file-pick/file-pick';
import { Icon } from '../../ui/icon/icon';
import type { IconName } from '../../ui/icon/icons';
import { Segment } from '../../ui/segment/segment';

type Step = 'welcome' | 'who' | 'want' | 'size' | 'vices' | 'habits';
/** Os 4 passos do sistema: os mesmos de Como o Sigo se conecta (layout/prelude). */
const PILLARS: { icon: IconName; name: string; text: string }[] = [
  { icon: 'compass', name: 'Quem eu sou', text: 'Identidade, valores e princípios' }, { icon: 'target', name: 'O que eu quero', text: 'Metas e Vision board' },
  { icon: 'list', name: 'Como eu chego', text: 'Plano de ação de cada meta' }, { icon: 'checksq', name: 'O que eu repito', text: 'Rotina e Hábitos' },
];
const PRESET_ICONS: Record<string, IconName> = { essential: 'target', balanced: 'grid' };

/** Primeiro acesso, na ordem da cadeia: quem a pessoa quer ser, o que ela quer, o tamanho do app, vícios para vencer e hábitos para começar. Tudo pode ser pulado. */
@Component({ selector: 'sigo-onboarding', imports: [Field, FilePick, FormsModule, Icon, Segment], templateUrl: './onboarding.html', styleUrl: './onboarding.scss' })
export class Onboarding {
  protected readonly backup = inject(BackupService);
  private readonly navigation = inject(NavigationService);
  private readonly profile = inject(ProfileService);
  private readonly toast = inject(ToastService);
  private readonly life = inject(StateService).life;

  protected readonly pillars = PILLARS;
  protected readonly suggestedValues = SUGGESTED_VALUES;
  protected readonly suggestedVices = SUGGESTED_VICES;
  protected readonly suggestedHabits = SUGGESTED_HABITS;
  protected readonly presets = computed(() => Object.entries(this.life().catalog.module_presets).map(([id, preset]) => ({ id, ...preset, icon: PRESET_ICONS[id] ?? 'sparkle' as IconName })));

  protected readonly position = signal(0);
  protected readonly name = signal('');
  protected readonly who = signal('');
  protected readonly values = signal<string[]>([]);
  protected readonly goal = signal('');
  protected readonly area = signal<LifeArea>('personal');
  protected readonly why = signal('');
  protected readonly preset = signal('essential');
  protected readonly vices = signal<string[]>([]);
  protected readonly habits = signal<string[]>([]);

  /** Sem o módulo de vícios no conjunto escolhido, o passo deles não aparece. */
  private readonly tracksVices = computed(() => this.life().catalog.module_presets[this.preset()]?.on.includes('vices') ?? true);
  protected readonly areas = computed(() => Object.entries(this.life().catalog.life_areas) as Option<LifeArea>[]);
  protected readonly steps = computed<Step[]>(() => ['welcome', 'who', 'want', 'size', ...(this.tracksVices() ? ['vices' as Step] : []), 'habits']);
  protected readonly step = computed(() => this.steps()[this.position()]);
  /** Passo em branco: o botão diz Pular. */
  protected readonly skipping = computed(() => (this.step() === 'who' && !this.who().trim() && !this.values().length) || (this.step() === 'want' && !this.goal().trim()));

  protected move(by: number): void { this.position.update(position => position + by); }
  protected toggle(list: typeof this.vices, item: string): void {
    list.update(items => (items.includes(item) ? items.filter(other => other !== item) : [...items, item]));
  }

  /** O que a pessoa escolheu é gravado na língua em que ela leu. */
  protected async finish(): Promise<void> {
    const habits = SUGGESTED_HABITS.filter(habit => this.habits().includes(habit.label)).map(habit => ({ ...habit, label: t(habit.label) }));
    const vices = this.vices().map(vice => t(vice)), title = this.goal().trim();
    await this.run(() => this.profile.finishOnboarding(this.name().trim(), {
      identity: { who_i_am: this.who().trim(), i_sustain: this.values().map(value => t(value)) }, ...(title ? { goal: { title, area: this.area(), why: this.why().trim() } } : {}),
      preset: this.preset(), vices: this.tracksVices() ? vices : [], habits,
    }));
  }
  protected async explore(): Promise<void> {
    await this.run(() => this.profile.loadDemo(this.name().trim(), 'Dados de exemplo carregados. Explore à vontade!'));
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    try { if (await action()) await this.navigation.go('dashboard'); } catch (error) { this.toast.error(error); }
  }
}
