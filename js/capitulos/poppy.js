import { carta } from './bilhete.js';

export const capitulo = {
  id: 'poppy',
  montar(raiz, api) {
    const dados = api.conteudo.poppy;
    raiz.classList.add('maquina');
    raiz.innerHTML = `<div class="gabinete">
      <header><small></small><h1></h1></header>
      <div class="vitrine">
        <div class="premio"><img draggable="false" src="assets/images/coelhinho.webp" alt="Coelhinho com uma cartinha no coração"></div>
        <div class="trilho" aria-hidden="true"><div class="garra">
          <svg viewBox="0 0 160 116">
            <defs><linearGradient id="aco"><stop stop-color="#344353"/><stop offset=".22" stop-color="#e7fdff"/><stop offset=".4" stop-color="#739099"/><stop offset=".7" stop-color="#faf7da"/><stop offset="1" stop-color="#465664"/></linearGradient></defs>
            <g stroke="url(#aco)" stroke-width="11" fill="none" stroke-linejoin="round">
              <path d="M65 24L18 53L11 86L31 108"/>
              <path d="M95 24L142 53L149 86L129 108"/>
            </g>
            <rect x="55" width="50" height="41" rx="12" fill="url(#aco)"/>
            <path fill="#c82e32" d="M54 9h52v15H54z"/>
            <circle cx="80" cy="17" r="5" fill="#fff1aa"/>
          </svg>
        </div></div>
      </div>
      <footer><p role="status"></p><div><button aria-label="Mover para a esquerda">◀</button><button>Pegar</button><button aria-label="Mover para a direita">▶</button></div></footer>
    </div>`;
    const q = s => raiz.querySelector(s);
    q('small').textContent = dados.subtitulo;
    q('h1').textContent = dados.titulo;
    const painel = q('.gabinete');
    const [esq, pegar, dir] = painel.querySelectorAll('button');
    const papel = carta(raiz, api, 'poppy');
    let x, timer, fase;
    function mover(n) {
      x = Math.max(-1, Math.min(1, n));
      painel.style.setProperty('--x', x * 27 + '%');
      q('p').textContent = x ? 'Alinhe a garra com o coelhinho.' : 'Bem em cima dele! Agora aperta “Pegar”.';
    }
    function inicio() {
      clearTimeout(timer);
      fase = 'livre';
      painel.dataset.fase = fase;
      pegar.textContent = 'Pegar';
      esq.hidden = dir.hidden = false;
      pegar.disabled = esq.disabled = dir.disabled = false;
      mover(-1);
      papel.reiniciar();
    }
    function jogar() {
      if (fase === 'ganhou') return papel.abrir();
      if (fase !== 'livre') return;
      api.som?.efeito?.('toque');
      pegar.disabled = esq.disabled = dir.disabled = true;
      painel.dataset.fase = fase = 'descendo';
      timer = setTimeout(() => {
        painel.dataset.fase = fase = x ? 'livre' : 'ganhou';
        pegar.disabled = false;
        if (x) {
          esq.disabled = dir.disabled = false;
          mover(0);
          q('p').textContent = 'Quase! Ajustei a garra pra você. Tenta de novo?';
        } else {
          api.progresso(.55);
          esq.hidden = dir.hidden = true;
          q('p').textContent = 'Tem um envelope costurado no coração…';
          pegar.textContent = 'Abrir a cartinha';
        }
      }, api.amb.reduzido ? 90 : 960);
    }
    esq.onclick = () => mover(x - 1);
    dir.onclick = () => mover(x + 1);
    pegar.onclick = jogar;
    papel.voltar.onclick = inicio;
    inicio();
    const soltar = api.rolagem.aoIrPara(p => { inicio(); if (p >= .5) papel.abrir(); });
    return { destruir() { clearTimeout(timer); soltar(); } };
  },
};
