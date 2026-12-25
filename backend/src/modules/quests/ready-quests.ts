// Quests prontas: o sorteio de "Gerar quest" quando a IA está desligada ou falha (quest-generator.ts).
// [categoria, dificuldade, título, detalhe, passos, prazo em dias]. {em_cidade} vira "em <cidade do Perfil>" ou "na sua cidade".
// Ideias de pesquisa por trás: conversar com desconhecidos costuma ser melhor do que se imagina (Epley e Schroeder, 2014);
// amizade nasce de tempo repetido com as mesmas pessoas (Hall, 2018: umas 50 horas até a amizade casual);
// o desconforto funciona em degraus, do mais fácil ao mais difícil (exposição gradual).
import type { Difficulty, QuestCategory } from '../../../../shared/api.types.ts';

const LIST: [category: QuestCategory, difficulty: Difficulty, title: string, detail: string, steps: string[], days: number][] = [
  /* ---------- social ---------- */
  ['social', 'easy', 'Puxar conversa com um desconhecido', 'Na fila, na academia ou no ônibus: um comentário sobre algo que vocês dois estão vendo e uma pergunta. Conta se a conversa passar de duas trocas. Quase sempre é melhor do que a gente imagina.', ['Escolher onde vai ser', 'Fazer o comentário e uma pergunta', 'Anotar como foi'], 3],
  ['social', 'easy', 'Mandar mensagem para um amigo sumido', 'Alguém com quem você não fala há mais de 6 meses. Nada de "sumido!": lembre de algo que viveram juntos e pergunte como ele está.', ['Escolher a pessoa', 'Mandar a mensagem', 'Puxar um assunto se ele responder'], 2],
  ['social', 'easy', 'Ligar em vez de mandar mensagem', 'Uma ligação de verdade, de pelo menos 10 minutos, para alguém querido: pais, avós, um amigo antigo.', ['Escolher para quem', 'Ligar'], 3],
  ['social', 'easy', 'Fazer uma pergunta de verdade', 'Numa conversa com alguém que você conhece pouco, saia do "e o trabalho?": pergunte o que a pessoa anda gostando de fazer e escute sem puxar o assunto para você.', ['Escolher a conversa', 'Perguntar e escutar'], 3],
  ['social', 'normal', 'Chamar um colega para um café', 'Alguém do trabalho, da faculdade ou da academia com quem você só fala o básico. Café ou almoço de 30 minutos, com dia e hora no convite.', ['Escolher a pessoa', 'Convidar com dia e hora', 'Ir'], 7],
  ['social', 'hard', 'Voltar ao mesmo grupo por 3 semanas', 'Corrida, pelada, xadrez, coral, igreja, curso: amizade nasce de tempo repetido com as mesmas pessoas. Vá uma vez por semana, aprenda o nome de alguém a cada ida e, na terceira, chame alguém para algo depois.', ['Escolher o grupo', 'Ir na 1ª semana', 'Ir na 2ª semana', 'Ir na 3ª semana e chamar alguém para algo depois'], 21],
  ['social', 'hard', 'Ir sozinho a um lugar cheio e conhecer alguém', 'Bar, show, festa de bairro ou evento. Fique pelo menos uma hora e saia com o nome (e, se rolar, o contato) de uma pessoa nova.', ['Escolher o lugar', 'Ir sozinho', 'Conversar com alguém novo', 'Ficar pelo menos 1 hora'], 10],
  ['social', 'hard', 'Organizar um encontro', 'Junte 3 ou mais pessoas em volta de algo simples: churrasco, jogo, trilha. Quem organiza vira o centro da roda.', ['Escolher o programa e a data', 'Convidar', 'Confirmar na véspera', 'Fazer acontecer'], 14],

  /* ---------- coragem ---------- */
  ['coragem', 'easy', 'Pedir um desconto', 'Numa loja, feira ou serviço, peça com educação um desconto ou um brinde. O objetivo é pedir, não conseguir: ouvir não faz parte.', ['Escolher onde', 'Pedir', 'Anotar a resposta e como se sentiu'], 5],
  ['coragem', 'easy', 'Pedir uma recomendação a um estranho', 'Numa livraria, mercado ou loja, pergunte a outro cliente (não ao vendedor) o que ele recomenda e por quê.', ['Escolher o lugar', 'Perguntar'], 3],
  ['coragem', 'normal', 'Ouvir 3 nãos', 'Faça 3 pedidos que podem ser recusados: trocar de lugar, provar algo de graça, pedir para ver a cozinha. Respeite cada não e siga em frente.', ['1º pedido', '2º pedido', '3º pedido'], 7],
  ['coragem', 'normal', 'Pedir feedback sincero', 'Pergunte a alguém em quem você confia: "o que eu poderia fazer melhor?". Escute sem se defender e agradeça.', ['Escolher a pessoa', 'Perguntar', 'Anotar o que ouviu e um passo para mudar'], 7],
  ['coragem', 'normal', 'Dizer o que você pensa num grupo', 'Numa reunião ou conversa em grupo em que você costuma ficar quieto, dê sua opinião ou discorde com respeito.', ['Escolher a ocasião', 'Falar'], 7],
  ['coragem', 'hard', 'Falar em público', 'Uma fala de 3 a 5 minutos para um grupo: reunião, aula, igreja, aniversário, microfone aberto.', ['Escolher a ocasião', 'Preparar a fala', 'Treinar em voz alta 3 vezes', 'Falar'], 21],
  ['coragem', 'hard', 'Ter a conversa que você vem adiando', 'Aquela conversa difícil com alguém próximo: um limite, um pedido de desculpas, um assunto mal resolvido. Fale do que você sente, sem acusar.', ['Escrever o que quer dizer em 3 frases', 'Marcar a conversa', 'Conversar'], 14],

  /* ---------- corpo ---------- */
  ['corpo', 'easy', 'Banho gelado por 3 dias', '30 segundos de água fria no fim do banho, três dias seguidos. Respire devagar.', ['Dia 1', 'Dia 2', 'Dia 3'], 5],
  ['corpo', 'easy', 'Um dia sem açúcar', 'Do café ao jantar, nada de doce nem refrigerante. Repare na vontade e deixe passar.', ['Escolher o dia', 'Passar o dia sem açúcar'], 3],
  ['corpo', 'normal', 'Caminhar 10 mil passos sem fone', 'Um dia inteiro com 10 mil passos, com uma caminhada de 30 minutos sem fone, prestando atenção na rua.', ['Caminhar 30 minutos sem fone', 'Fechar os 10 mil passos'], 3],
  ['corpo', 'normal', 'Experimentar um esporte novo', 'Uma aula experimental de algo que você nunca fez: jiu-jítsu, escalada, natação, dança, tênis.', ['Escolher o esporte', 'Marcar a aula', 'Ir'], 14],
  ['corpo', 'hard', 'Correr 5 km', 'Sem parar, no seu ritmo. Se ainda não dá, treine até dar: alterne corrida e caminhada três vezes por semana.', ['Correr 2 km', 'Correr 3 km', 'Correr 5 km'], 30],
  ['corpo', 'hard', 'Subir uma trilha', 'Uma trilha com subida de verdade, de manhã cedo. Leve água e avise alguém do roteiro.', ['Escolher a trilha', 'Separar água e lanche', 'Ir'], 21],

  /* ---------- mente ---------- */
  ['mente', 'easy', 'Uma manhã sem celular', 'Nas duas primeiras horas do dia, celular longe: em outro cômodo ou na gaveta.', ['Deixar o celular longe na noite anterior', 'Passar a manhã sem ele'], 3],
  ['mente', 'easy', '20 minutos com seus pensamentos', 'Sem tela, sem música, sem livro. Num banco de praça ou no quarto. Depois, anote o que apareceu.', ['Ficar 20 minutos', 'Anotar o que apareceu'], 2],
  ['mente', 'normal', 'Um dia sem redes sociais', 'Tire os atalhos do celular por 24 horas e conte quantas vezes a mão foi sozinha.', ['Tirar os atalhos', 'Passar 24 horas', 'Anotar quantas vezes quis abrir'], 3],
  ['mente', 'normal', 'Ler um livro inteiro em 2 semanas', 'Um livro de até 250 páginas, 20 páginas por dia.', ['Escolher o livro', 'Chegar na metade', 'Terminar e anotar 3 ideias'], 14],
  ['mente', 'normal', 'Escrever uma carta para você daqui a 5 anos', 'Quem você quer ser, o que quer ter vivido e o que espera ter largado. Guarde num lugar em que vai achar.', ['Escrever', 'Guardar com a data para abrir'], 7],
  ['mente', 'hard', 'Aprender o básico de algo novo em 30 dias', 'Instrumento, idioma, desenho, programação: 15 minutos por dia e uma prova no fim (tocar uma música, ter uma conversa simples, desenhar um rosto).', ['Escolher a habilidade e a prova', 'Praticar 10 dias', 'Praticar 20 dias', 'Fazer a prova'], 30],

  /* ---------- aventura ---------- */
  ['aventura', 'easy', 'Voltar para casa por outro caminho', 'A pé, de bike ou de ônibus, por um caminho que você nunca fez. Pare num lugar que chamar a atenção.', ['Escolher o caminho', 'Fazer e parar em um lugar'], 3],
  ['aventura', 'easy', 'Comer algo que você nunca provou', 'Uma cozinha de outro país ou um prato que você sempre evitou.', ['Escolher o quê e onde', 'Provar'], 7],
  ['aventura', 'normal', 'Conhecer um bairro novo', 'Vá até um bairro {em_cidade} onde você nunca andou e passe duas horas a pé por lá, sem roteiro.', ['Escolher o bairro', 'Ir', 'Comer algo de lá'], 10],
  ['aventura', 'normal', 'Fazer um programa sozinho', 'Cinema, museu ou restaurante, sozinho e sem o celular na mão. Estar bem com a própria companhia também é coragem.', ['Escolher o programa', 'Ir'], 7],
  ['aventura', 'hard', 'Viagem de um dia', 'Uma cidade a menos de 3 horas: vá e volte no mesmo dia. Decida só o destino e a hora de voltar.', ['Escolher o destino', 'Ir', 'Voltar com uma história'], 21],
  ['aventura', 'legendary', 'Viajar sozinho', 'Pelo menos 3 dias num lugar onde você não conhece ninguém. Planeje o básico e deixe espaço para o acaso.', ['Escolher o destino e as datas', 'Reservar', 'Ir', 'Escrever o que aprendeu'], 90],

  /* ---------- gentileza ---------- */
  ['gentileza', 'easy', 'Fazer um elogio específico', 'Diga a alguém algo específico que ele faz bem: "gostei de como você explicou aquilo", não "você é legal".', ['Escolher a pessoa', 'Elogiar'], 2],
  ['gentileza', 'easy', 'Agradecer quem sempre está lá', 'Uma mensagem ou ligação para alguém que te ajudou e nunca ouviu um obrigado de verdade. Diga o quê e quanto importou.', ['Escolher a pessoa', 'Agradecer'], 3],
  ['gentileza', 'normal', 'Ajudar alguém sem ser pedido', 'Carregar uma compra, explicar um caminho, ajudar um vizinho. Só faça e siga.', ['Ficar atento', 'Ajudar'], 5],
  ['gentileza', 'normal', 'Doar o que você não usa', 'Separe 10 roupas ou objetos em bom estado e leve a quem precisa.', ['Separar', 'Escolher para onde', 'Entregar'], 10],
  ['gentileza', 'normal', 'Um turno de voluntariado', 'ONG, abrigo de animais, sopão, mutirão: umas 3 horas ajudando sem esperar nada.', ['Achar onde', 'Marcar', 'Ir'], 21],
  ['gentileza', 'hard', 'Ensinar algo que você sabe', 'Uma aula de 1 hora para alguém que quer aprender: um amigo, um jovem, um colega. Prepare um roteiro.', ['Escolher o quê e para quem', 'Preparar', 'Ensinar'], 21],

  /* ---------- responsa ---------- */
  ['responsa', 'easy', 'Resolver uma pendência pequena', 'Aquele e-mail, conta, ligação ou conserto pequeno que está na cabeça há semanas. Faça hoje.', ['Escolher a pendência', 'Resolver'], 1],
  ['responsa', 'easy', 'Cama feita e quarto em ordem por 7 dias', 'Antes de sair do quarto: cama feita e nada no chão. Sete dias seguidos.', ['3 dias', '7 dias'], 8],
  ['responsa', 'normal', 'Cozinhar uma refeição completa', 'Do mercado ao prato, para você e mais alguém: uma base, uma proteína e uma salada.', ['Escolher o cardápio', 'Fazer as compras', 'Cozinhar e servir'], 7],
  ['responsa', 'normal', 'Saber para onde foi seu dinheiro', 'Some os gastos do último mês por categoria e escolha um corte para o próximo.', ['Juntar os gastos', 'Somar por categoria', 'Escolher o corte'], 7],
  ['responsa', 'hard', 'Consertar algo você mesmo', 'Uma torneira, uma tomada, um móvel, a corrente da bike: pesquise, compre a peça e conserte.', ['Escolher o conserto', 'Aprender como faz', 'Consertar'], 14],
  ['responsa', 'hard', 'Fazer um check-up', 'Marque e vá: clínico geral, exames de sangue, dentista. Cuidar do corpo também é responsabilidade.', ['Marcar a consulta', 'Ir', 'Fazer os exames pedidos'], 30],

  /* ---------- evento ---------- */
  ['evento', 'easy', 'Ir a uma feira de rua', 'Uma feira de rua, de artesanato ou gastronômica {em_cidade}. Prove algo e converse com um feirante.', ['Achar a feira e o dia', 'Ir', 'Conversar com um feirante'], 7],
  ['evento', 'normal', 'Ir a um evento gratuito', 'Show, feira, palestra, exposição ou sarau {em_cidade}, nesta semana ou na próxima. Procure no Sympla, no Meetup, na agenda da prefeitura ou nos centros culturais.', ['Achar o evento e a data', 'Ir', 'Falar com uma pessoa lá'], 14],
  ['evento', 'normal', 'Participar de um meetup', 'Um encontro sobre algo que te interessa (tecnologia, negócios, livros, jogos) {em_cidade}. Chegue cedo: antes de começar é mais fácil puxar conversa.', ['Achar o meetup', 'Se inscrever', 'Ir e conversar com alguém'], 21],
  ['evento', 'normal', 'Assistir a um jogo ao vivo', 'Futebol, vôlei, basquete: o time da cidade ou a várzea. De arquibancada, não de TV.', ['Achar o jogo', 'Ir'], 21],
  ['evento', 'hard', 'Fazer um workshop de um dia', 'Fotografia, cerâmica, culinária, teatro: uma aula de um dia {em_cidade} com gente que você não conhece.', ['Escolher e se inscrever', 'Ir', 'Trocar contato com alguém da turma'], 30],
  ['evento', 'hard', 'Correr uma corrida de rua', 'Uma corrida de 5 km {em_cidade}: inscreva-se e treine até o dia.', ['Achar a corrida', 'Se inscrever', 'Treinar', 'Correr'], 60],
];

export interface ReadyQuest { category: QuestCategory; difficulty: Difficulty; title: string; detail: string; steps: string[]; days: number }
export const READY_QUESTS: ReadyQuest[] = LIST.map(([category, difficulty, title, detail, steps, days]) => ({ category, difficulty, title, detail, steps, days }));
