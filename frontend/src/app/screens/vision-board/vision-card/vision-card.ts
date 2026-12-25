import { Component, computed, inject, input, output } from '@angular/core';
import { mediaUrl } from '../../../core/base-path';
import type { VisionItemDto } from '../../../model/api.types';
import { AREA_COLOR } from '../../../model/labels';
import { StateService } from '../../../service/state.service';
import { AreaTag } from '../../../ui/area-tag/area-tag';
import { Icon } from '../../../ui/icon/icon';
import { MediaImage } from '../../../ui/media/media-image';

/** Um item do quadro: imagem com legenda, frase ou texto, na cor da área. */
@Component({
  selector: 'sigo-vision-card',
  imports: [AreaTag, Icon, MediaImage],
  templateUrl: './vision-card.html',
  host: { class: 'vcard', role: 'button', '[class.vq]': 'item().kind === "quote"', '[class.vt]': 'item().kind === "text"', '[style.--c]': 'color()' },
})
export class VisionCard {
  readonly item = input.required<VisionItemDto>();
  /** a imagem carregou ou desistiu */
  readonly settled = output<void>();
  private readonly life = inject(StateService).life;
  protected readonly image = computed(() => mediaUrl(this.item().image));
  protected readonly color = computed(() => AREA_COLOR[this.item().area]);
  protected readonly goal = computed(() => this.life().goal(this.item().goal_id));
}
