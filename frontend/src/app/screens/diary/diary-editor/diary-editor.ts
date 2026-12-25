import { afterNextRender, Component, computed, ElementRef, inject, input, type OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { today } from '../../../core/dates';
import { longDay } from '../../../core/format';
import { pickedFiles } from '../../../core/images';
import type { Day } from '../../../model/api.types';
import { DiaryService } from '../../../service/diary.service';
import { ScanService } from '../../../service/scan.service';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { EmotionPicker } from '../../../ui/emotion-picker/emotion-picker';
import { Field } from '../../../ui/field/field';
import { Icon } from '../../../ui/icon/icon';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';

/** Escrever um dia do diário. A foto de uma página de papel vira texto no fim do que já está escrito, e só é gravada ao salvar. */
@Component({ selector: 'sigo-diary-editor', imports: [EmotionPicker, Field, FormsModule, Icon, ModalHead], templateUrl: './diary-editor.html' })
export class DiaryEditor implements OnInit {
  readonly day = input.required<Day>();
  /** já abre escolhendo a foto da página */
  readonly scan = input(false);
  protected readonly modal = inject(ModalService);
  private readonly diary = inject(DiaryService);
  private readonly scanner = inject(ScanService);
  private readonly toast = inject(ToastService);
  private readonly life = inject(StateService).life;
  private readonly textField = viewChild.required<ElementRef<HTMLTextAreaElement>>('textField');
  private readonly picker = viewChild<ElementRef<HTMLInputElement>>('picker');

  protected readonly text = signal('');
  protected readonly gratitude1 = signal('');
  protected readonly gratitude2 = signal('');
  protected readonly gratitude3 = signal('');
  protected readonly milestone = signal('');
  protected readonly emotions = signal<string[]>([]);
  protected readonly reading = signal(false);

  protected readonly title = computed(() => longDay(this.day()));
  protected readonly isToday = computed(() => this.day() === today());
  protected readonly canScan = computed(() => this.life().isOn('assistant'));
  protected readonly worth = computed(() => {
    if (!this.isToday()) return 'Escrevendo atrasado: não pontua.';
    if (this.life().settings.paper_diary) return 'Modo diário de papel: não dá nem tira XP.';
    return this.life().diary.has(this.day()) ? 'Editando a entrada de hoje.' : `Vale +${this.life().rules.diary_written} XP.`;
  });

  constructor() { afterNextRender(() => { if (this.scan()) this.picker()?.nativeElement.click(); }); }

  ngOnInit(): void {
    const entry = this.life().diary.get(this.day());
    if (!entry) return;
    this.text.set(entry.text);
    [this.gratitude1, this.gratitude2, this.gratitude3].forEach((field, i) => field.set(entry.gratitude?.[i] ?? ''));
    this.milestone.set(entry.milestone || '');
    this.emotions.set(entry.emotions ?? []);
  }

  protected async read(event: Event): Promise<void> {
    const files = pickedFiles(event);
    this.reading.set(true);
    try {
      const page = await this.scanner.readPages(files, 'diary');
      if (!page) return;
      this.text.update(text => (text.trim() ? `${text.trim()}\n\n` : '') + page.text);
      this.textField().nativeElement.focus();
      this.toast.show('Página transcrita. Confira o texto antes de salvar.');
    } catch (error) { this.toast.error(error); } finally { this.reading.set(false); }
  }

  protected save(): void {
    const text = this.text().trim();
    if (!text) return this.textField().nativeElement.focus();
    const gratitude = [this.gratitude1(), this.gratitude2(), this.gratitude3()].map(item => item.trim());
    void this.modal.closeAfter(this.diary.save(this.day(), { text, gratitude, milestone: this.milestone().trim(), emotions: this.emotions() }));
  }
}
