import { Component, inject } from '@angular/core';
import { BackupService } from '../../../service/backup.service';
import { SessionService } from '../../../service/session.service';
import { FilePick } from '../../../ui/file-pick/file-pick';
import { Icon } from '../../../ui/icon/icon';

/** Backup, dados de exemplo, sair e apagar tudo. */
@Component({
  selector: 'sigo-data-card',
  imports: [FilePick, Icon],
  host: { class: 'card' },
  template: `
    <div class="ctitle">Seus dados</div>
    <p class="small muted mb12">Tudo fica no banco SQLite do servidor (arquivo data/forja.db). Exportar gera um .zip com todos os dados (backup.json) e as notas em .md, por pasta.</p>
    <div class="col">
      <button class="btn block" (click)="backup.export()"><sigo-icon name="download" [size]="15" /> Exportar tudo (.zip)</button>
      <label class="btn block" sigoFile accept=".zip,.json,application/zip,application/json" (picked)="backup.restore($event[0])"><sigo-icon name="upload" [size]="15" /> Importar backup (.zip ou .json)</label>
      <button class="btn block" (click)="backup.reloadDemo()"><sigo-icon name="sparkle" [size]="15" /> Recarregar dados de exemplo</button>
      <button class="btn block" (click)="session.leave()"><sigo-icon name="logout" [size]="15" /> Sair da conta</button>
      <button class="btn danger block" (click)="backup.eraseAll()"><sigo-icon name="trash" [size]="15" /> Apagar tudo e começar do zero</button>
    </div>`,
})
export class DataCard {
  protected readonly backup = inject(BackupService);
  protected readonly session = inject(SessionService);
}
