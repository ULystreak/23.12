import { el } from './nucleo/util.js';

// Cada player tem seu próprio volume, separado da trilha sonora.
export function volumeMensagem(som) {
  const controle = el('input', {
    type: 'range', min: 0, max: 100, value: 85, 'aria-label': 'Volume da mensagem',
  });
  const valor = el('span', 'mensagem-nivel', '85%');
  const painel = el('label', 'mensagem-volume', [el('span', '', 'Volume'), controle, valor]);
  const canais = new Map();
  const aplicar = (canal, midia) => {
    const nivel = controle.valueAsNumber / 100;
    if (canal) canal.volume(nivel);
    else midia.volume = nivel;
  };
  controle.addEventListener('input', () => {
    valor.textContent = controle.value + '%';
    canais.forEach(aplicar);
  });
  function ligar(midia, analisar = false) {
    som?.destravar?.();
    if (!canais.has(midia)) {
      const canal = som?.canalMensagem?.(midia, analisar);
      canais.set(midia, canal);
      aplicar(canal, midia);
    }
    return canais.get(midia);
  }
  function fechar() {
    canais.forEach(c => c?.fechar());
    canais.clear();
  }
  return { painel, ligar, fechar };
}
