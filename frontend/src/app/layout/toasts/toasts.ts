import { Component, ViewEncapsulation, inject } from '@angular/core';
import { ToastService } from '../../service/toast.service';
import { Icon } from '../../ui/icon/icon';

@Component({
  selector: 'sigo-toasts',
  imports: [Icon],
  templateUrl: './toasts.html',
  styleUrl: './toasts.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Toasts { protected readonly toasts = inject(ToastService).toasts; }
