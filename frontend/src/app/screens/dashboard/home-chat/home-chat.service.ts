import { Injectable, signal } from '@angular/core';
@Injectable({ providedIn: 'root' })
export class HomeChatService { readonly opened = signal(false); openFromLink(_voice: boolean): void { this.opened.set(true); } }
