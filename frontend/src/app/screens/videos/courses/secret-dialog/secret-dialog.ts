import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { CourseLinkDto } from '../../../../model/api.types';
import { ToastService } from '../../../../service/toast.service';
import { VideoService } from '../../../../service/video.service';
import { ModalHead } from '../../../../ui/modal/modal-parts';
import { ModalService } from '../../../../ui/modal/modal.service';

/** Login e senha de um curso. Quem abre já pediu o cofre: os valores chegam prontos. */
@Component({
  selector: 'sigo-course-secret-dialog',
  imports: [FormsModule, ModalHead],
  template: `
    <sigo-modal-head heading="Acesso ao curso" [sub]="course().title" translate="no" />
    <div class="flabel mb8">Login</div>
    <input class="input" [(ngModel)]="login" autocomplete="off" placeholder="E-mail ou usuário (pode ficar em branco)">
    <div class="flabel mb8 mt12">Senha</div>
    <input class="input" [type]="shown() ? 'text' : 'password'" [(ngModel)]="password" autocomplete="new-password" placeholder="Senha (pode ficar em branco)">
    <label class="row small mt8"><input type="checkbox" [checked]="shown()" (change)="shown.set(!shown())"> Mostrar senha</label>
    <p class="tiny dim mt8">Fica guardado no cofre: só aparece com ele aberto e a IA nunca lê.</p>
    <div class="row mt16 end gap8">
      <button class="btn" (click)="modal.close()">Cancelar</button>
      <button class="btn pri" (click)="save()" [disabled]="busy()">Salvar</button>
    </div>`,
})
export class CourseSecretDialog {
  readonly course = input.required<CourseLinkDto>();
  readonly secret = input.required<{ login: string; password: string }>();
  protected readonly modal = inject(ModalService);
  private readonly api = inject(VideoService);
  private readonly toast = inject(ToastService);
  protected readonly login = linkedSignal(() => this.secret().login);
  protected readonly password = linkedSignal(() => this.secret().password);
  protected readonly shown = signal(false);
  protected readonly busy = signal(false);

  protected async save(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.api.saveCourseSecret(this.course().id, this.login().trim(), this.password());
      this.toast.show('Acesso guardado no cofre');
      this.modal.close();
    } catch (error) { this.toast.error(error); } finally { this.busy.set(false); }
  }
}
