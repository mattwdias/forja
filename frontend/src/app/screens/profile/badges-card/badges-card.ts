import { Component, computed, inject, signal } from '@angular/core';
import { BADGE_CATEGORIES, RARITY } from '../../../model/labels';
import { StateService } from '../../../service/state.service';
import { Icon } from '../../../ui/icon/icon';

/** As medalhas, conquistadas ou não, por categoria. */
@Component({
  selector: 'sigo-badges-card',
  imports: [Icon],
  host: { class: 'card' },
  template: `
    <div class="row wrap mb12">
      <button class="chip" [class.on]="!category()" (click)="category.set('')">Todas</button>
      @for (item of categories(); track item.id) { <button class="chip" [class.on]="category() === item.id" (click)="category.set(item.id)">{{ item.name }} {{ item.earned }}/{{ item.total }}</button> }
    </div>
    <div class="badges">
      @for (badge of badges(); track badge.id) {
        <div [class]="'badge rar-' + badge.look.css" [class.got]="badge.earned" [title]="badge.name + ' · ' + badge.look.label + ' · ' + (badge.earned ? 'conquistada' : 'fechada') + '. ' + badge.description">
          <div class="bi"><sigo-icon [name]="badge.earned ? 'trophy' : 'lock'" [size]="20" /></div><div class="bn">{{ badge.name }}</div><div class="tiny dim">{{ badge.look.label }}</div>
        </div>
      }
    </div>
    <div class="small muted mt12">As medalhas atualizam sozinhas conforme você usa o app.</div>`,
})
export class BadgesCard {
  private readonly life = inject(StateService).life;
  /** vazio: todas */
  protected readonly category = signal('');
  protected readonly categories = computed(() => BADGE_CATEGORIES.map(([id, name]) => {
    const badges = this.life().badges.filter(badge => badge.category === id);
    return { id, name, total: badges.length, earned: badges.filter(badge => badge.earned).length };
  }).filter(item => item.total));
  protected readonly badges = computed(() => this.life().badges.filter(badge => !this.category() || badge.category === this.category()).map(badge => ({ ...badge, look: RARITY[badge.rarity] })));
}
