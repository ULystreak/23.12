// node _dev/testar-letra.mjs — relógio controlado para testar buscas sem depender de MP3.
import assert from 'node:assert/strict';
import { abrir } from './lib.mjs';

const s = await abrir({ vp: 'iphone-safari', params: { mudo: 1 } });
try {
  const resultado = await s.page.evaluate(async () => {
    const { criarLetra } = await import('./js/letra.js');
    let avisarTempo, avisarTroca, tempo = 1, consultas = 0;
    const estado = { indice: 0, tocando: true };
    const som = {
      estado,
      segundos() { consultas++; return tempo; },
      aoTempo(fn) { avisarTempo = fn; },
      aoMudar(fn) { avisarTroca = fn; },
    };
    const faixas = [
      { letra: '[00:01]<00:01>um <00:02>dois\n[00:04]fim' },
      {},
      { letra: '[00:01]volta' },
    ];
    const letra = criarLetra({ som, conteudo: { musica: { faixas } }, amb: { reduzido: true } });
    const caixa = document.body.lastElementChild;
    const acesa = () => caixa.querySelector('[data-agora]')?.textContent;
    const ler = t => { tempo = t; avisarTempo(0, t); return acesa(); };
    const palavras = [1, 2, 4, 1, 2, 1].map(ler);
    estado.indice = 1;
    avisarTroca();
    ler(2);
    const quadro = () => new Promise(requestAnimationFrame);
    await quadro();
    await quadro();
    const semLetra = caixa.hasAttribute('data-vazia') && consultas === 0;
    estado.indice = 2;
    avisarTroca();
    await quadro();
    palavras.push(acesa());
    estado.tocando = false;
    avisarTroca();
    const pausa = caixa.hasAttribute('data-vazia');
    letra.parar();
    return { palavras, semLetra, pausa };
  });
  assert.deepEqual(resultado, { palavras: ['um', 'dois', 'fim', 'um', 'dois', 'um', 'volta'], semLetra: true, pausa: true });
  console.log('OK • busca, repetição, troca, pausa e faixa sem letra');
} finally {
  await s.fechar();
}
