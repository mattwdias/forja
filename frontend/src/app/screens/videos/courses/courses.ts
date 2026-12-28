import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { CourseLinkDto } from '../../../model/api.types';
import { StateService } from '../../../service/state.service';
import { ToastService } from '../../../service/toast.service';
import { VideoService } from '../../../service/video.service';
import { Empty } from '../../../ui/empty/empty';
import { Icon } from '../../../ui/icon/icon';
import { LoadError } from '../../../ui/load-error/load-error';
import { Loading } from '../../../ui/loading/loading';
import { ModalService } from '../../../ui/modal/modal.service';
import { CourseSecretDialog } from './secret-dialog/secret-dialog';

/** Cursos de outras plataformas: link, meta à qual pertencem, concluído e certificado. */
@Component({
  selector: 'sigo-courses',
  imports: [Empty, FormsModule, Icon, LoadError, Loading],
  templateUrl: './courses.html',
})
export class Courses implements OnInit {
  private readonly api = inject(VideoService);
  private readonly toast = inject(ToastService);
  private readonly modal = inject(ModalService);
  private readonly life = inject(StateService).life;
  protected readonly goals = computed(() => this.life().goals.filter(goal => goal.status !== 'dropped'));
  protected readonly courses = signal<CourseLinkDto[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly url = signal('');
  protected readonly title = signal('');
  protected readonly busy = signal(false);
  /** o formulário de adicionar fica escondido até o + do alto */
  readonly adding = signal(false);

  ngOnInit(): void { void this.load(); }

  protected async load(): Promise<void> {
    this.failed.set(false);
    try { this.courses.set(await this.api.courses()); } catch (error) { this.toast.error(error); this.failed.set(true); }
  }
  protected async add(): Promise<void> {
    const url = this.url().trim();
    if (!url || this.busy()) return;
    this.busy.set(true);
    try {
      await this.api.addCourse(url, this.title().trim());
      this.url.set('');
      this.title.set('');
      this.adding.set(false);
      await this.load();
    } catch (error) { this.toast.error(error); } finally { this.busy.set(false); }
  }
  /** Troca a meta (vazio solta do curso) e recarrega, porque a meta também mostra o curso. */
  protected async setGoal(course: CourseLinkDto, goalId: string): Promise<void> {
    await this.change(course, { goal_id: goalId || null }, 'Meta atualizada');
  }
  protected async toggleDone(course: CourseLinkDto): Promise<void> {
    await this.change(course, { done: !course.done_at }, course.done_at ? 'Marcado como não concluído' : 'Curso concluído!');
  }
  private async change(course: CourseLinkDto, changes: { goal_id?: string | null; done?: boolean }, message: string): Promise<void> {
    try {
      const updated = await this.api.patchCourse(course.id, changes);
      this.courses.update(list => list?.map(item => (item.id === course.id ? updated : item)) ?? null);
      this.toast.show(message);
    } catch (error) { this.toast.error(error); }
  }
  /** O certificado: um arquivo, PDF ou imagem. Troca o que já existe. */
  protected async attach(course: CourseLinkDto, input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      await this.api.uploadCertificate(course.id, file);
      this.toast.show('Certificado anexado');
      await this.load();
    } catch (error) { this.toast.error(error); }
  }
  protected async removeCertificate(course: CourseLinkDto): Promise<void> {
    if (!(await this.modal.confirm({ title: 'Tirar o certificado?', text: 'O arquivo sai do curso.', ok: 'Tirar' }))) return;
    try {
      await this.api.removeCertificate(course.id);
      await this.load();
    } catch (error) { this.toast.error(error); }
  }
  /** Login e senha: qualquer sessão logada vê. */
  protected async openSecret(course: CourseLinkDto): Promise<void> {
    try {
      const secret = await this.api.courseSecret(course.id);
      this.modal.open(CourseSecretDialog, { inputs: { course, secret } });
    } catch (error) { this.toast.error(error); }
  }
  protected async remove(course: CourseLinkDto): Promise<void> {
    if (!(await this.modal.confirm({ title: 'Tirar da lista?', text: 'O curso no site dele não é afetado.', ok: 'Tirar' }))) return;
    try {
      await this.api.removeCourse(course.id);
      this.courses.update(list => list?.filter(item => item.id !== course.id) ?? null);
    } catch (error) { this.toast.error(error); }
  }
}
