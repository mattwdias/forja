// O Bem-te-vi escreve os números por extenso ("às três e meia", "cinquenta e dois reais"). Aqui eles viram algarismos, como o Whisper
// já escrevia: é assim que o app entende a hora de um lembrete, e é mais fácil de ler. "Um", "uma" e números pequenos soltos ficam como estão.

const words = (text: string, first: number, step = 1) => text.split(' ').map((word, i): [string, number] => [word, first + i * step]);
const UNITS = new Map([...words('um dois três quatro cinco seis sete oito nove', 1), ...words('uma duas', 1)]);
const TEENS = new Map([...words('dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove', 10), ['catorze', 14] as [string, number]]);
const TENS = new Map(words('vinte trinta quarenta cinquenta sessenta setenta oitenta noventa', 20, 10));
const HUNDREDS = new Map([...words('cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos', 100, 100), ...words('duzentas trezentas quatrocentas quinhentas seiscentas setecentas oitocentas novecentas', 200, 100), ['cem', 100] as [string, number]]);
/** o que se mede: aqui até "três" vira 3 */
const MEASURED = /^(minutos?|horas?|dias?|semanas?|m[eê]s|meses|anos?|reais|real|centavos?|por|quilos?|quil[oô]metros?|gramas?|litros?|metros?|p[aá]ginas?|vezes)$/;
const LAST_HOUR = 23;

interface Spoken { value: number; next: number }

/** O número que começa em `at`: "dois mil e vinte e seis" = 2026. */
function numberAt(said: string[], at: number): Spoken | null {
  const thousands = said[at] === 'mil' ? { value: 1, next: at } : belowThousand(said, at);
  if (!thousands || said[thousands.next] !== 'mil') return thousands;
  const after = thousands.next + 1, rest = belowThousand(said, said[after] === 'e' ? after + 1 : after);
  return { value: thousands.value * 1000 + (rest?.value ?? 0), next: rest?.next ?? after };
}
function belowThousand(said: string[], at: number): Spoken | null {
  const hundreds = HUNDREDS.get(said[at]);
  if (hundreds === undefined) return belowHundred(said, at);
  const rest = said[at + 1] === 'e' && said[at] !== 'cem' ? belowHundred(said, at + 2) : null;
  return { value: hundreds + (rest?.value ?? 0), next: rest?.next ?? at + 1 };
}
function belowHundred(said: string[], at: number): Spoken | null {
  const tens = TENS.get(said[at]), single = tens ?? TEENS.get(said[at]) ?? UNITS.get(said[at]);
  if (single === undefined) return null;
  const unit = tens !== undefined && said[at + 1] === 'e' ? UNITS.get(said[at + 2]) : undefined;
  return unit === undefined ? { value: single, next: at + 1 } : { value: single + unit, next: at + 3 };
}

const BEFORE_HOUR = /^(às|as|nas|pelas)$/;
/** Ele ouve "as" e "nas" no lugar de "às". Só é hora com minutos, "horas" ou "da tarde": "as duas tarefas" não é. */
const isSurelyClock = (said: string[], { text, next }: { text: string; next: number }) => /\D/.test(text) || (/^d[ae]$/.test(said[next] ?? '') && /^(manhã|tarde|noite|madrugada)$/.test(said[next + 1] ?? ''));
/** Depois de "às": "três e meia" = 3:30, "dezoito e quinze" = 18:15, "vinte e cinco" = 20:05 (não existe 25h). */
function clockAt(said: string[], at: number): { text: string; next: number } | null {
  let hour = belowHundred(said, at);
  if (hour && hour.value > LAST_HOUR) hour = TENS.get(said[at]) === 20 ? { value: 20, next: at + 1 } : null;
  if (!hour) return null;
  const next = /^horas?$/.test(said[hour.next] ?? '') ? hour.next + 1 : hour.next, minutes = said[next] === 'e' ? minutesAt(said, next + 1) : null;
  return minutes ? { text: `${hour.value}:${String(minutes.value).padStart(2, '0')}`, next: minutes.next } : { text: next > hour.next ? `${hour.value}h` : String(hour.value), next };
}
function minutesAt(said: string[], at: number): Spoken | null {
  if (said[at] === 'meia') return { value: 30, next: at + 1 };
  const minutes = belowHundred(said, at);
  return minutes && minutes.value < 60 ? { value: minutes.value, next: /^minutos?$/.test(said[minutes.next] ?? '') ? minutes.next + 1 : minutes.next } : null;
}

export function numbersToDigits(text: string): string {
  const said = text.replace(/\bmeio[- ]dia e meia\b/g, 'doze e meia').replace(/\bao doze e meia\b/g, 'às doze e meia').split(/\s+/).filter(Boolean), written: string[] = [];
  for (let at = 0; at < said.length;) {
    const word = said[at], clock = BEFORE_HOUR.test(word) ? clockAt(said, at + 1) : null;
    if (clock && (word === 'às' || word === 'pelas' || isSurelyClock(said, clock))) { written.push('às', clock.text); at = clock.next; continue; }
    if (word === 'à' && said[at + 1] === 'uma') { written.push('à', '1h'); at += said[at + 2] === 'hora' ? 3 : 2; continue; }
    const number = numberAt(said, at), measured = number !== null && MEASURED.test(said[number.next] ?? '');
    if (number && isWorthDigits(word, number, number.next - at, measured || said[at - 1] === 'dia')) { written.push(String(number.value)); at = number.next; continue; }
    written.push(word);
    at++;
  }
  return written.join(' ');
}
function isWorthDigits(word: string, { value }: Spoken, length: number, measured: boolean): boolean {
  if (length === 1 && (word === 'um' || word === 'uma')) return false; // quase sempre é o artigo: "um copo"
  if (length === 1 && word === 'cento') return false; // "por cento"
  return measured || (value >= 10 && !(length === 1 && word === 'mil')); // "mil coisas"
}
