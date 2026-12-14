// Escanear (Notas e Diário): a foto ou o PDF de uma página vira texto. Quem lê é a IA: o app não tem OCR.
// Um pedido avulso, sem ferramentas nem conversa. O texto volta para a tela, e a pessoa revisa antes de guardar.
const ai = require('./brain-ai');

const COMMON = [
  'Transcreva fielmente todo o texto escrito nas imagens (fotos de caderno, papel ou print), na ordem em que aparece.',
  'Não resuma, não reescreva o estilo, não traduza e não acrescente comentários. Corrija só o que for claramente erro de leitura.',
  'Palavra que não dá para ler: escreva [ilegível]. Várias imagens são páginas em sequência: junte tudo num texto só.',
  'Se não houver texto legível em nenhuma imagem, responda só: SEM_TEXTO',
  'Responda só com a transcrição, sem cercas de código e sem frases antes ou depois.',
];
const SYSTEM = {
  note: [...COMMON,
    'O texto vai virar uma nota em Markdown: mantenha títulos, listas, caixas de seleção (- [ ] e - [x]) e tabelas simples.',
    'A primeira linha é "# " seguido de um título curto (até 60 caracteres): o título escrito na página, se houver, ou um que descreva o conteúdo.'].join('\n'),
  diary: [...COMMON,
    'O texto vai para o diário, que é texto simples: sem título e sem Markdown. Mantenha os parágrafos da página.',
    'Se a página começar com a data, deixe a data de fora.'].join('\n'),
};

// devolve { title, text } (title só na nota); lança erro com code no_text se não houver o que ler
async function transcribe(u, atts, kind) {
  const content = ai.userContent(u, 'Transcreva estas páginas.', atts);
  let out = await ai.complete([{ role: 'system', content: SYSTEM[kind] }, { role: 'user', content }], { max_tokens: 6000, temperature: 0.1, timeout: 120000 });
  out = out.replace(/^```\w*\n?|\n?```$/g, '').trim();
  if (!out || /^SEM_TEXTO\b/.test(out)) { const e = new Error('Não achei texto legível nessas imagens.'); e.code = 'no_text'; throw e; }
  if (kind !== 'note') return { title: null, text: out };
  const m = out.match(/^#\s+(.+)\n*/);
  return m ? { title: m[1].trim().slice(0, 80), text: out.slice(m[0].length).trim() } : { title: 'Página escaneada', text: out };
}

module.exports = { transcribe };
