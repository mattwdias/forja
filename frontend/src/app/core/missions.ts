// Sem gamificação, "quest" vira "missão" (em inglês, "mission"). Só a palavra muda: as duas são femininas e o resto da frase serve igual.
const PT: Record<string, string> = { Quests: 'Missões', quests: 'missões', Quest: 'Missão', quest: 'missão' };
const EN: Record<string, string> = { Quests: 'Missions', quests: 'missions', Quest: 'Mission', quest: 'mission' };
const swap = (text: string, words: Record<string, string>) => text.replace(/\b[Qq]uests?\b/g, word => words[word]);

export const toMissions = (text: string): string => swap(text, PT);
/** Uma linha do dicionário ("português = inglês") com a palavra trocada dos dois lados, ou null se ela não fala de quest. */
export function missionLine(line: string): string | null {
  const cut = line.indexOf(' = ');
  return cut > 0 && /\bquests?\b/i.test(line) ? swap(line.slice(0, cut), PT) + swap(line.slice(cut), EN) : null;
}
