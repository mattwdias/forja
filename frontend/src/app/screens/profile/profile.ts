import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { mediaUrl } from '../../core/base-path';
import { deviceTimeZone, lastDays, timeOf, today } from '../../core/dates';
import { initial, plural, signed, sum } from '../../core/format';
import { t } from '../../core/i18n/translator';
import { readImage } from '../../core/images';
import { AVATAR } from '../../model/appearance';
import { TIERS, tierOf } from '../../model/labels';
import { ProfileService } from '../../service/profile.service';
import { type SoundName, SoundService } from '../../service/sound.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';
import { Count } from '../../ui/count/count';
import { FilePick } from '../../ui/file-pick/file-pick';
import { Hero } from '../../ui/hero/hero';
import { Icon } from '../../ui/icon/icon';
import type { IconName } from '../../ui/icon/icons';
import { LanguageSwitch } from '../../ui/language-switch/language-switch';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { HeroRing } from '../../ui/rings/hero-ring';
import { Stat } from '../../ui/stat/stat';
import { Switch } from '../../ui/switch/switch';
import { AccountCard } from './account-card/account-card';
import { ApiCard } from './api-card/api-card';
import { AppearanceCard } from './appearance-card/appearance-card';
import { BadgesCard } from './badges-card/badges-card';
import { DataCard } from './data-card/data-card';
import { MediaCard } from './media-card/media-card';
import { ModulesCard } from './modules-card/modules-card';
import { NameForm } from './name-form/name-form';
import { TIME_ZONES } from './time-zones';

/** Nível (com gamificação), estatísticas, aparência, módulos, ajustes da conta e medalhas. */
@Component({
  selector: 'sigo-profile',
  imports: [AccountCard, ApiCard, AppearanceCard, BadgesCard, Count, DataCard, FilePick, Hero, HeroRing, Icon, LanguageSwitch, MediaCard, ModulesCard, PageHead, Stat, Switch],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Profile {
  protected readonly profile = inject(ProfileService);
  protected readonly sound = inject(SoundService);
  private readonly modal = inject(ModalService);
  private readonly toast = inject(ToastService);
  protected readonly life = inject(StateService).life;
  protected readonly signed = signed;
  protected readonly plural = plural;

  protected readonly settings = computed(() => this.life().settings);
  protected readonly progress = computed(() => this.life().progress);
  protected readonly rules = computed(() => this.life().rules);
  protected readonly avatar = computed(() => mediaUrl(this.settings().avatar_url));
  protected readonly letter = computed(() => initial(this.life().user.name));
  /** O anel em volta da foto: quanto falta para o próximo nível ou, sem gamificação, o checklist de hoje. */
  protected readonly ring = computed(() => {
    const { xp_in_level, xp_for_next_level } = this.progress(), { empty, done, total } = this.life().dayStatus(today());
    return this.life().gamified ? xp_in_level / xp_for_next_level : empty ? 1 : done / total;
  });
  protected readonly tier = computed(() => tierOf(this.progress().level));
  /** `next`: a próxima a alcançar */
  protected readonly tiers = computed(() => TIERS.map((tier, i) => {
    const { level } = this.progress(), reached = level >= tier.level;
    return { ...tier, reached, next: !reached && (i === 0 || level >= TIERS[i - 1].level) };
  }));
  protected readonly week = computed(() => {
    const life = this.life(), week = lastDays(7), days = week.map(day => life.dayXp(day));
    return {
      gained: sum(days.map(day => day.gained)), lost: sum(days.map(day => day.lost)),
      done: sum(week.map(day => life.doneCount(day))), complete: week.filter(day => life.combos.has(day)).length,
    };
  });
  protected readonly earnedBadges = computed(() => this.life().badges.filter(badge => badge.earned).length);
  protected readonly stats = computed((): { label: string; value: number; icon: IconName; color: string }[] => [
    { label: 'Dias ativos', value: this.life().activeDays, icon: 'calendar', color: '#60a5fa' },
    this.life().gamified ? { label: 'XP total', value: this.progress().total, icon: 'bolt', color: '#fbbf24' }
      : { label: 'Dias completos', value: this.life().combos.size, icon: 'bolt', color: '#fbbf24' },
    { label: 'Hábitos feitos', value: this.life().habitsDone, icon: 'checksq', color: '#4ade80' },
    { label: 'Melhor sequência limpa', value: this.life().bestClean, icon: 'noentry', color: '#34d399' },
    { label: 'Vontades vencidas', value: this.life().channelings.length, icon: 'waves', color: '#fb923c' },
    { label: 'Reflexões', value: this.life().reflections.size, icon: 'mask', color: '#a78bfa' },
  ] as const);
  protected readonly losses = computed(() => {
    const rules = this.rules();
    return [
      { name: 'Recaída', text: `por recaída registrada; revisar em até 24h devolve +${rules.relapse_reviewed}`, xp: rules.relapse },
      { name: 'Checklist incompleto', text: 'por dia que fecha incompleto', xp: rules.checklist_incomplete },
      { name: 'Sequência zerada', text: 'dois dias incompletos seguidos, sem escudo; o escudo segura a sequência e evita essa perda', xp: rules.streak_lost },
      { name: 'Diário não escrito', text: 'por dia sem escrever', xp: rules.diary_missed },
      { name: 'Quest abandonada', text: 'por quest abandonada', xp: rules.quest_abandoned },
    ];
  });
  protected readonly sounds = computed((): { id: SoundName; name: string; text: string }[] => (this.life().gamified ? [
    { id: 'complete', name: 'Checklist completo', text: 'vitória curta' }, { id: 'levelup', name: 'Subiu de nível', text: 'fanfarra' }, { id: 'channel', name: 'Fluir', text: 'impulso' },
    { id: 'streak', name: 'Sequência', text: 'combo' }, { id: 'lose', name: 'XP perdido', text: 'baque' }, { id: 'relapse', name: 'Recaída', text: 'tom neutro' },
    { id: 'prestige', name: 'Prestígio', text: 'ascensão' }, { id: 'badge', name: 'Medalha nova', text: 'conquista' }, { id: 'reflection', name: 'Reflexão', text: 'sino suave' },
  ] : [
    { id: 'complete', name: 'Conclusão', text: 'vitória curta' }, { id: 'prestige', name: 'Meta alcançada', text: 'ascensão' }, { id: 'channel', name: 'Fluir', text: 'impulso' },
    { id: 'streak', name: 'Fim do descanso', text: 'no treino' }, { id: 'badge', name: 'Lembrete', text: 'aviso' }, { id: 'reflection', name: 'Reflexão', text: 'sino suave' },
  ]));

  protected readonly now = computed(() => { this.life(); return timeOf(); });
  protected readonly timeZones = computed(() => {
    const { timezone } = this.settings();
    return TIME_ZONES.some(([zone]) => zone === timezone) ? TIME_ZONES : [...TIME_ZONES, [timezone, timezone] as const];
  });
  protected useDeviceZone(): void { void this.profile.save({ timezone: deviceTimeZone() }, 'Fuso atualizado'); }

  protected editName(): void { this.modal.open(NameForm); }
  protected async setAvatar([file]: File[]): Promise<void> { await this.profile.setPhoto('avatar', await readImage(file, AVATAR.side, AVATAR.quality)); }

  protected readonly canPrestige = computed(() => this.progress().level >= this.rules().prestige_level && this.progress().prestige < this.rules().prestige_max);
  protected async prestige(): Promise<void> {
    const text = 'Você volta ao nível 1 com uma estrela. É irreversível. Medalhas, histórico e sequências continuam.';
    if (await this.modal.confirm({ title: 'Fazer prestígio?', text, ok: 'Fazer prestígio', danger: false }) && await this.profile.prestige()) this.sound.play('prestige', { force: true });
  }
  protected async share(): Promise<void> {
    const { level, total, streak } = this.progress();
    const summary = t(this.life().gamified ? `Sigo: nível ${level}, ${total} XP, ${streak.current} dias de sequência e ${this.earnedBadges()} medalhas.`
      : `Sigo: ${streak.current} dias de sequência e ${this.life().habitsDone} hábitos feitos.`);
    try { await navigator.clipboard.writeText(summary); this.toast.show('Resumo copiado'); }
    catch { this.toast.show({ text: 'O navegador não deixou copiar.', bad: true }); }
  }
}
