import { Component, computed, inject } from '@angular/core';
import { moduleIcon } from '../../../model/navigation';
import { ProfileService } from '../../../service/profile.service';
import { StateService } from '../../../service/state.service';
import { Icon } from '../../../ui/icon/icon';
import { Switch } from '../../../ui/switch/switch';

/** Liga e desliga as partes do app, uma a uma ou por conjuntos prontos. */
@Component({ selector: 'sigo-modules-card', imports: [Icon, Switch], templateUrl: './modules-card.html', host: { class: 'card' } })
export class ModulesCard {
  protected readonly profile = inject(ProfileService);
  protected readonly life = inject(StateService).life;
  protected readonly iconOf = moduleIcon;
  private readonly modules = computed(() => this.life().catalog.modules);
  protected readonly core = computed(() => this.modules().filter(module => module.core));
  protected readonly extensions = computed(() => this.modules().filter(module => !module.core));
  protected readonly activeCount = computed(() => this.extensions().filter(module => this.life().isOn(module.id)).length);
  protected readonly presets = computed(() => Object.entries(this.life().catalog.module_presets).map(([id, preset]) => ({
    id, ...preset, current: this.extensions().every(module => this.life().isOn(module.id) === preset.on.includes(module.id)),
  })));
}
