import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../core/i18n/translator';
import { SUGGESTED_HABITS, SUGGESTED_VICES } from '../../model/onboarding';
import { BackupService } from '../../service/backup.service';
import { NavigationService } from '../../service/navigation.service';
import { ProfileService } from '../../service/profile.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';
import { Field } from '../../ui/field/field';
import { FilePick } from '../../ui/file-pick/file-pick';
import { Icon } from '../../ui/icon/icon';
import type { IconName } from '../../ui/icon/icons';

type Step = 'welcome' | 'size' | 'vices' | 'habits';
const PILLARS: { icon: IconName; name: string; text: string }[] = [
  { icon: 'checksq', name: 'Base', text: 'Checklist e vícios' }, { icon: 'book', name: 'Mente', text: 'Diário e gratidão' }, { icon: 'sword', name: 'Missões', text: 'Metas e desafios' },
  { icon: 'rocket', name: 'Canalização', text: 'Transformar o impulso' }, { icon: 'mask', name: 'Egos', text: 'Seu lado forte contra o fraco' },
];
const PRESET_ICONS: Record<string, IconName> = { essential: 'target', balanced: 'grid' };

/** Primeiro acesso: nome, tamanho do app, vícios para vencer e hábitos para começar. */
@Component({ selector: 'sigo-onboarding', imports: [Field, FilePick, FormsModule, Icon], templateUrl: './onboarding.html', styleUrl: './onboarding.scss' })
export class Onboarding {
  protected readonly backup = inject(BackupService);
  private readonly navigation = inject(NavigationService);
  private readonly profile = inject(ProfileService);
  private readonly toast = inject(ToastService);
  private readonly life = inject(StateService).life;

  protected readonly pillars = PILLARS;
  protected readonly suggestedVices = SUGGESTED_VICES;
  protected readonly suggestedHabits = SUGGESTED_HABITS;
  protected readonly presets = computed(() => Object.entries(this.life().catalog.module_presets).map(([id, preset]) => ({ id, ...preset, icon: PRESET_ICONS[id] ?? 'sparkle' as IconName })));

  private readonly position = signal(0);
  protected readonly name = signal('');
  protected readonly preset = signal('essential');
  protected readonly vices = signal<string[]>([]);
  protected readonly habits = signal<string[]>([]);

  /** Sem o módulo de vícios no conjunto escolhido, o passo deles não aparece. */
  private readonly tracksVices = computed(() => this.life().catalog.module_presets[this.preset()]?.on.includes('vices') ?? true);
  private readonly steps = computed<Step[]>(() => ['welcome', 'size', ...(this.tracksVices() ? ['vices' as Step] : []), 'habits']);
  protected readonly step = computed(() => this.steps()[this.position()]);

  protected move(by: number): void { this.position.update(position => position + by); }
  protected toggle(list: typeof this.vices, item: string): void {
    list.update(items => (items.includes(item) ? items.filter(other => other !== item) : [...items, item]));
  }

  /** O que a pessoa escolheu é gravado na língua em que ela leu. */
  protected async finish(): Promise<void> {
    const habits = SUGGESTED_HABITS.filter(habit => this.habits().includes(habit.label)).map(habit => ({ ...habit, label: t(habit.label) }));
    const vices = this.vices().map(vice => t(vice));
    await this.run(() => this.profile.finishOnboarding(this.name().trim(), { preset: this.preset(), vices: this.tracksVices() ? vices : [], habits }));
  }
  protected async explore(): Promise<void> {
    await this.run(() => this.profile.loadDemo(this.name().trim(), 'Dados de exemplo carregados. Explore à vontade!'));
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    try { if (await action()) await this.navigation.go('dashboard'); } catch (error) { this.toast.error(error); }
  }
}
