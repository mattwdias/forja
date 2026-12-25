import { Injectable, inject } from '@angular/core';
import { ApiError, ApiService } from './api.service';
import { NavigationService } from './navigation.service';
import { NoteService } from './note.service';
import { ProfileService } from './profile.service';
import { StateService } from './state.service';
import { ToastService } from './toast.service';
import { type Backup, backupFiles } from '../core/backup-files';
import { today } from '../core/dates';
import { plural } from '../core/format';
import { LOCALE } from '../core/i18n/language';
import { createZip, readFromZip } from '../core/zip';
import { askVaultPassword } from '../screens/notes/vault-dialog/vault-dialog';
import { ModalService } from '../ui/modal/modal.service';

/** Exportar, importar, recarregar os dados de exemplo e apagar tudo. */
@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly api = inject(ApiService);
  private readonly modal = inject(ModalService);
  private readonly navigation = inject(NavigationService);
  private readonly notes = inject(NoteService);
  private readonly profile = inject(ProfileService);
  private readonly store = inject(StateService);
  private readonly toast = inject(ToastService);

  /** Baixa um .zip com todos os dados e cada nota em Markdown. */
  async export(): Promise<void> {
    try {
      const backup = await this.read();
      if (!backup) return;
      const link = document.createElement('a'), count = backup.tables.notes?.length ?? 0;
      link.href = URL.createObjectURL(await createZip(backupFiles(backup)));
      link.download = `sigo-backup-${today()}.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
      this.toast.show(`Backup salvo: todos os dados${count ? ` e ${count} ${plural(count, 'nota', 'notas')} em .md` : ''}`);
    } catch (error) { this.toast.error(error); }
  }

  /** Aceita o .zip do Exportar ou só o .json. Pergunta antes, porque importar substitui tudo. */
  async restore(file: File): Promise<void> {
    let backup: Backup;
    try {
      const isZip = /\.zip$/i.test(file.name) || /zip/.test(file.type);
      backup = JSON.parse(isZip ? await readFromZip(await file.arrayBuffer(), 'backup.json') : await file.text()) as Backup;
      if (!backup?.tables) throw new Error();
    } catch { return this.toast.show({ text: 'Arquivo inválido: escolha o .zip ou o .json gerado por Exportar', bad: true }); }
    const count = backup.tables.notes?.length ?? 0, date = backup.exported_at ? new Date(backup.exported_at).toLocaleString(LOCALE) : 'data desconhecida';
    const yes = await this.modal.confirm({
      title: 'Importar este backup?', ok: 'Importar e substituir',
      text: `Backup de ${date}${count ? `, com ${count} ${plural(count, 'nota', 'notas')}` : ''}. Ele substitui todos os seus dados atuais. Exporte antes se quiser guardar o que tem agora.`,
    });
    if (yes) await this.store.write('POST', '/api/import', backup, 'Backup importado');
  }

  async reloadDemo(): Promise<void> {
    const text = 'Seus dados atuais serão substituídos por dados fictícios. Exporte antes se quiser guardar.';
    if (await this.modal.confirm({ title: 'Recarregar dados de exemplo?', text, ok: 'Recarregar' }) && await this.profile.loadDemo()) await this.navigation.go('dashboard');
  }
  async eraseAll(): Promise<void> {
    const text = 'Todos os seus registros somem do banco. A conta continua. Não tem volta.';
    if (await this.modal.confirm({ title: 'Apagar tudo?', text, ok: 'Apagar tudo' }) && await this.store.write('DELETE', '/api/data')) await this.navigation.go('dashboard');
  }

  /** O backup leva as notas do cofre: se ele estiver trancado, pede a senha, exporta e tranca de novo. */
  private async read(): Promise<Backup | null> {
    try { return await this.api.get<Backup>('/api/export'); }
    catch (error) { if (!(error instanceof ApiError && error.code === 'vault_locked')) throw error; }
    if (!(await askVaultPassword(this.modal, 'O backup leva as notas do cofre. Digite a senha do login para exportar.'))) return null;
    try { return await this.api.get<Backup>('/api/export'); } finally { void this.notes.lockVault(); }
  }
}
