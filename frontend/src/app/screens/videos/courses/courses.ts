import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { CourseLinkDto } from '../../../model/api.types';
import { ApiError } from '../../../service/api.service';
import { ToastService } from '../../../service/toast.service';
import { VideoService } from '../../../service/video.service';
import { Empty } from '../../../ui/empty/empty';
import { Icon } from '../../../ui/icon/icon';
import { LoadError } from '../../../ui/load-error/load-error';
import { Loading } from '../../../ui/loading/loading';
import { askVaultPassword } from '../../notes/vault-dialog/vault-dialog';
import { ModalService } from '../../../ui/modal/modal.service';
import { CourseSecretDialog } from './secret-dialog/secret-dialog';

/** Cursos de outras plataformas: a pessoa guarda o link e abre o curso no site dele. */
@Component({
  selector: 'sigo-courses',
  imports: [Empty, FormsModule, Icon, LoadError, Loading],
  templateUrl: './courses.html',
})
export class Courses implements OnInit {
  private readonly api = inject(VideoService);
  private readonly toast = inject(ToastService);
  private readonly modal = inject(ModalService);
  protected readonly courses = signal<CourseLinkDto[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly url = signal('');
  protected readonly title = signal('');
  protected readonly busy = signal(false);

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
      await this.load();
    } catch (error) { this.toast.error(error); } finally { this.busy.set(false); }
  }
  /** Login e senha só com o cofre aberto: sem ele, pede a senha do login antes. */
  protected async openSecret(course: CourseLinkDto, retry = true): Promise<void> {
    try {
      const secret = await this.api.courseSecret(course.id);
      this.modal.open(CourseSecretDialog, { inputs: { course, secret } });
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'vault_locked')) return this.toast.error(error);
      if (retry && await askVaultPassword(this.modal, 'Digite a senha do login para ver o acesso deste curso.')) await this.openSecret(course, false);
    }
  }
  protected async remove(course: CourseLinkDto): Promise<void> {
    if (!(await this.modal.confirm({ title: 'Tirar da lista?', text: 'O curso no site dele não é afetado.', ok: 'Tirar' }))) return;
    try {
      await this.api.removeCourse(course.id);
      this.courses.update(list => list?.filter(item => item.id !== course.id) ?? null);
    } catch (error) { this.toast.error(error); }
  }
}
