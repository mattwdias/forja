import { Component, computed, inject } from '@angular/core';
import { mediaUrl } from '../../../core/base-path';
import { initial } from '../../../core/format';
import { readImage } from '../../../core/images';
import { ACCENTS, AVATAR, BACKGROUND_PHOTO, BACKGROUNDS, DEFAULT_BACKGROUND } from '../../../model/appearance';
import { ProfileService } from '../../../service/profile.service';
import { StateService } from '../../../service/state.service';
import { FilePick } from '../../../ui/file-pick/file-pick';
import { Icon } from '../../../ui/icon/icon';

/** Cor de destaque, foto de perfil e fundo do app. */
@Component({ selector: 'sigo-appearance-card', imports: [FilePick, Icon], templateUrl: './appearance-card.html', host: { class: 'card hl' } })
export class AppearanceCard {
  protected readonly profile = inject(ProfileService);
  private readonly life = inject(StateService).life;
  protected readonly round = Math.round;
  protected readonly accents = ACCENTS;
  protected readonly backgrounds = BACKGROUNDS;
  protected readonly settings = computed(() => this.life().settings);
  protected readonly customAccent = computed(() => !ACCENTS.some(accent => accent.color === this.settings().accent_color));
  protected readonly letter = computed(() => initial(this.life().user.name));
  protected readonly avatar = computed(() => mediaUrl(this.settings().avatar_url));
  protected readonly photo = computed(() => mediaUrl(this.settings().background_url));
  protected readonly background = computed(() => this.settings().background_preset);

  protected setBackground(id: string): void { void this.profile.save({ background_preset: id }); }
  protected async setAvatar([file]: File[]): Promise<void> { await this.profile.setPhoto('avatar', await readImage(file, AVATAR.side, AVATAR.quality)); }
  protected async setPhoto([file]: File[]): Promise<void> { await this.profile.setPhoto('background', await readImage(file, BACKGROUND_PHOTO.side, BACKGROUND_PHOTO.quality)); }
  protected reset(): void {
    void this.profile.save({ accent_color: ACCENTS[0].color, background_preset: DEFAULT_BACKGROUND, background_dim: .6 }, 'Visual voltou ao padrão. Suas fotos continuam salvas.');
  }
}
