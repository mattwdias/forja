import { Injectable } from '@angular/core';

const TARGETS = '.btn,.chip,.iconbtn,.as-corner,.vc-tab,.vc-cta,.vc-plan,.helpbtn';

/** Realce que se abre de onde a pessoa tocou, em qualquer botão do app. */
@Injectable({ providedIn: 'root' })
export class Ripple {
  start(): void {
    document.addEventListener('pointerdown', event => {
      const button = (event.target as Element).closest<HTMLButtonElement>(TARGETS);
      if (!button || button.disabled) return;
      const box = button.getBoundingClientRect(), size = Math.max(box.width, box.height) * 2.2, wave = document.createElement('span');
      wave.className = 'ripple';
      wave.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - box.left - size / 2}px;top:${event.clientY - box.top - size / 2}px`;
      button.appendChild(wave);
      setTimeout(() => wave.remove(), 600);
    }, { passive: true });
  }
}
