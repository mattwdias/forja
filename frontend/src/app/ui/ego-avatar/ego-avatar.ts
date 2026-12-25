import { Component, computed, inject, input } from '@angular/core';
import { initial } from '../../core/format';
import { mediaUrl } from '../../service/api.service';
import { StateService } from '../../service/state.service';
import type { EgoSide } from '../../model/api.types';

/** Bolinha de um dos egos: a foto da pessoa no lado forte, a inicial do nome no resto. */
@Component({
  selector: 'sigo-ego-avatar',
  host: { '[class]': '"ego-av " + side()', '[style.width.px]': 'size()', '[style.height.px]': 'size()', '[style.font-size.px]': 'fontSize()' },
  template: `@if (photo(); as url) { <img [src]="url" alt=""> } @else { {{ letter() }} }`,
})
export class EgoAvatar {
  readonly side = input.required<EgoSide>();
  readonly size = input(34);
  private readonly life = inject(StateService).life;
  protected readonly fontSize = computed(() => Math.round(this.size() * .42));
  protected readonly photo = computed(() => (this.side() === 'good' ? mediaUrl(this.life().settings.avatar_url) : ''));
  protected readonly letter = computed(() => initial(this.life().egoName(this.side())));
}
