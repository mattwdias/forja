// Escanear (Notas e Diário): a foto ou o PDF de uma página vira texto. Quem lê é a IA: o app não tem OCR.
// Um pedido avulso, sem ferramentas nem conversa. O texto volta para a tela, e a pessoa revisa antes de guardar.
import type { AttachmentDto } from '../../../shared/api.types.ts';
import type { User } from '../game/user.ts';
import { MINUTE } from '../lib/dates.ts';
import { complete, withAttachments } from './llm.ts';
import { system } from './roles/role.ts';

export type PageKind = 'note' | 'diary';
const COMMON = [
  'Transcreva fielmente todo o texto escrito nas imagens (fotos de caderno, papel ou print), na ordem em que aparece.',
  'Não resuma, não reescreva o estilo, não traduza e não acrescente comentários. Corrija só o que for claramente erro de leitura.',
  'Palavra que não dá para ler: escreva [ilegível]. Várias imagens são páginas em sequência: junte tudo num texto só.',
  'Se não houver texto legível em nenhuma imagem, responda só: SEM_TEXTO',
  'Responda só com a transcrição, sem cercas de código e sem frases antes ou depois.',
];
const INSTRUCTIONS: Record<PageKind, string[]> = {
  note: [
    ...COMMON,
    'O texto vai virar uma nota em Markdown: mantenha títulos, listas, caixas de seleção (- [ ] e - [x]) e tabelas simples.',
    'A primeira linha é "# " seguido de um título curto (até 60 caracteres): o título escrito na página, se houver, ou um que descreva o conteúdo.',
  ],
  diary: [
    ...COMMON,
    'O texto vai para o diário, que é texto simples: sem título e sem Markdown. Mantenha os parágrafos da página.',
    'Se a página começar com a data, deixe a data de fora.',
  ],
};

/** null = não há texto legível. O título só vem na nota. */
export async function transcribe(user: User, pages: AttachmentDto[], kind: PageKind): Promise<{ title: string | null; text: string } | null> {
  const messages = [system(INSTRUCTIONS[kind].join('\n')), { role: 'user' as const, content: withAttachments(user, 'Transcreva estas páginas.', pages) }];
  const written = (await complete(messages, { max_tokens: 6000, temperature: 0.1, timeout: 2 * MINUTE })).replace(/^```\w*\n?|\n?```$/g, '').trim();
  if (!written || /^SEM_TEXTO\b/.test(written)) return null;
  if (kind === 'diary') return { title: null, text: written };
  const heading = written.match(/^#\s+(.+)\n*/);
  return heading ? { title: heading[1]!.trim().slice(0, 80), text: written.slice(heading[0].length).trim() } : { title: 'Página escaneada', text: written };
}
