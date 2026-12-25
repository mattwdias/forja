/** "+5 XP" subindo de onde a pessoa tocou. */
export function floatXp(target: Element, text: string): void {
  const box = target.getBoundingClientRect(), label = document.createElement('div');
  label.className = 'xp-float';
  label.textContent = text;
  label.style.left = `${box.left + box.width / 2}px`;
  label.style.top = `${box.top - 6}px`;
  document.body.appendChild(label);
  setTimeout(() => label.remove(), 1200);
}
