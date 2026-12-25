// O Bem-te-vi escreve números por extenso; o app só entende a hora de um lembrete em algarismos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { numbersToDigits } from '../src/voice/spoken-numbers.ts';

const cases = (pairs: Record<string, string>) => { for (const [said, written] of Object.entries(pairs)) assert.equal(numbersToDigits(said), written); };

test('horas', () => cases({
  'reunião amanhã às três e meia': 'reunião amanhã às 3:30',
  'academia às dezoito e quinze': 'academia às 18:15',
  'remédio às sete da noite': 'remédio às 7 da noite',
  'dormir às vinte e três horas': 'dormir às 23h',
  'acordar às seis horas e quarenta e cinco minutos': 'acordar às 6:45',
  'chega às vinte e cinco': 'chega às 20:05',
  'almoço ao meio dia e meia': 'almoço às 12:30',
  'consulta à uma da tarde': 'consulta à 1h da tarde',
  'reunião amanhã as três e meia da tarde': 'reunião amanhã às 3:30 da tarde',
  'reunião amanhã nas três e meia da tarde': 'reunião amanhã às 3:30 da tarde',
  'jantar as oito da noite': 'jantar às 8 da noite',
  'as duas tarefas de hoje': 'as duas tarefas de hoje',
  'pensei nas três metas': 'pensei nas três metas',
}));
test('quantidades, dinheiro, datas e anos', () => cases({
  'gastei cinquenta e dois reais e noventa centavos no mercado': 'gastei 52 reais e 90 centavos no mercado',
  'daqui a vinte e cinco minutos': 'daqui a 25 minutos',
  'daqui a oito horas': 'daqui a 8 horas',
  'dentista dia vinte e sete às nove': 'dentista dia 27 às 9',
  'dia dois de janeiro': 'dia 2 de janeiro',
  'em dois mil e vinte e seis': 'em 2026',
  'mil e duzentos reais': '1200 reais',
  'cento e trinta e cinco quilos': '135 quilos',
  'trinta e duas páginas': '32 páginas',
  'cem por cento': '100 por cento',
}));
test('o que não é conta fica como foi dito', () => cases({
  'me lembra de tomar um copo de água': 'me lembra de tomar um copo de água',
  'uma das três metas': 'uma das três metas',
  'tenho mil coisas para fazer': 'tenho mil coisas para fazer',
  'sigo como está o meu dia': 'sigo como está o meu dia',
  '': '',
}));
