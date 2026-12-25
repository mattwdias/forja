const icon = (paths: string, width = 1.8) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const ICON = {
  mic: icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  send: icon('<path d="M12 19V5M6 11l6-6 6 6"/>', 2.2),
  stop: icon('<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  leave: icon('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>'),
};
/** O símbolo do Sigo, na cor do texto, como dentro do app (o laranja fica no ícone instalado). */
export const MARK = `<span class="mark">${icon('<path d="M7.0 18.48H14.03A2.97 2.97 0 0 0 14.03 12.54H10.24A2.97 2.97 0 0 1 10.24 6.6H16.45M14.84 4.57L17.0 6.6L14.84 8.62M5.9 18.48a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0"/>', 2.4)}</span>`;
