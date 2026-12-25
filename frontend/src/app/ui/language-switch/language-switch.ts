import { Component } from '@angular/core';
import { EN, LANGUAGE, type Language, setLanguage } from '../../core/i18n/language';

/** Escolha do idioma. O nome de cada língua fica sempre na própria língua. */
@Component({
  selector: 'sigo-language-switch',
  host: { class: 'lang-sw', role: 'radiogroup', translate: 'no', '[attr.aria-label]': 'label' },
  template: `@for (option of options; track option[0]) {
    <button type="button" class="chip" [class.on]="option[0] === current" role="radio" [attr.aria-checked]="option[0] === current" (click)="choose(option[0])">{{ option[1] }}</button>
  }`,
})
export class LanguageSwitch {
  protected readonly options: [Language, string][] = [['pt', 'Português (Brasil)'], ['en', 'English (US)']];
  protected readonly current = LANGUAGE;
  protected readonly label = EN ? 'Language' : 'Idioma';
  protected choose(language: Language): void { if (language !== this.current) setLanguage(language); }
}
