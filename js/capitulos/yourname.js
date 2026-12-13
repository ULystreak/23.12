import { carta } from './bilhete.js';

export const capitulo = {
  id: 'yourname',
  montar(raiz, api) {
    const dados = api.conteudo.yourname;
    raiz.classList.add('vagao');
    raiz.innerHTML = `<div class="viagem">
      <header><small></small><h1></h1></header>
      <div class="janela">
        <div class="toquio"></div><div class="postes"></div>
        <div class="vidro"><span>Larissa</span>
          <svg viewBox="0 0 320 50" aria-hidden="true"><path d="M0 27Q110 5 150 28C202 60 189 -5 160 23S126 5 151 24Q195 49 320 12" fill="none" stroke="#ff4351" stroke-width="3"/></svg>
        </div>
        <canvas width="600" height="750" aria-hidden="true"></canvas>
      </div>
      <div class="passagem">
        <small>東京　 TOKYO　　→　　糸守　 ITOMORI</small>
        <div>Bilhete para dois <b>23.12</b></div>
        <small>CARRO　07　 /　 ASSENTOS　 A・B</small>
      </div>
      <p role="status"></p><button>Embarcar</button>
    </div>
    <div class="palma" hidden>
      <div><svg viewBox="0 0 350 520" aria-hidden="true">
        <defs><linearGradient id="pele" x2=".8" y2="1"><stop stop-color="#ffb997"/><stop offset=".5" stop-color="#ffdfbb"/><stop offset="1" stop-color="#dc8182"/></linearGradient></defs>
        <path d="M118 530L118 455Q112 425 75 387L9 280C-4 251 17 236 41 259L90 310L58 104C54 69 89 64 96 96L126 222L118 47C116 12 155 10 158 42L173 213L181 31C183 -4 224 -3 222 35L218 219L247 76C255 43 290 54 286 86L265 243L302 159C316 127 349 147 338 178L310 275Q299 370 257 424Q246 438 250 530" fill="url(#pele)" stroke="#ffdeae" stroke-width="3"/>
        <path d="M122 249Q190 275 265 241M103 315Q155 335 152 401M136 293Q212 286 255 316" fill="none" stroke="#b857613d" stroke-width="2"/>
        <path d="M-20 494Q65 507 117 465Q190 490 250 460Q269 449 255 441Q242 437 249 458Q255 479 364 430M118 471Q192 496 251 466" fill="none" stroke="#cf263f" stroke-width="5"/>
      </svg><p></p></div><button></button>
    </div>`;
    const q = s => raiz.querySelector(s);
    q('h1').textContent = dados.titulo;
    q('small').textContent = dados.subtitulo;
    q('.palma p').textContent = dados.mao;
    const btn = q('.viagem button');
    const palma = q('.palma');
    const guardar = q('.palma button');
    guardar.textContent = dados.fechar;
    guardar.onclick = () => api.fechar();
    const papel = carta(raiz, api, 'yourname', () => {
      palma.hidden = false;
      guardar.focus({preventScroll:true});
      api.progresso(1);
    });
    const canvas = q('canvas');
    const ctx = canvas.getContext('2d');
    let ultima, distancia;
    function estado(nome, aviso, acao, progresso) {
      raiz.dataset.trem = nome;
      q('.viagem p').textContent = aviso;
      btn.textContent = acao;
      api.progresso(progresso);
    }
    function inicio() {
      palma.hidden = true;
      ultima = null;
      distancia = 0;
      papel.reiniciar();
      estado('estacao', 'Guardei o lugar da janela pra você.', 'Embarcar', 0);
    }
    function limpar() {
      ultima = null;
      estado('nome', 'Mesmo se eu esquecesse seu nome, minha mão ia lembrar.', 'Ler a carta', .53);
    }
    btn.onclick = () => {
      api.som?.efeito?.('toque');
      if (raiz.dataset.trem === 'nome') return papel.abrir();
      if (raiz.dataset.trem === 'nevoa') return limpar();
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0,0,600,750);
      const g = ctx.createLinearGradient(0,0,0,750);
      g.addColorStop(0,'#d9f1ff40');
      g.addColorStop(.49,'#d4e9fbee');
      g.addColorStop(1,'#d2dff045');
      ctx.fillStyle = g;
      ctx.fillRect(0,0,600,750);
      for(let i=0;i<650;i++) {
        ctx.fillStyle = i%2 ? '#ffffff66' : '#617c951e';
        ctx.beginPath();
        ctx.arc(Math.random()*600,Math.random()*750,Math.random()*3,0,Math.PI*2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'destination-out';
      estado('nevoa', 'Passe o dedo no vidro embaçado…', 'Limpar a janela', .25);
    };
    function riscar(e) {
      const r = canvas.getBoundingClientRect();
      const x = 600*(e.clientX-r.left)/r.width;
      const y = 750*(e.clientY-r.top)/r.height;
      const [a,b] = ultima || [x,y];
      ctx.lineWidth = 108;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a,b);
      ctx.lineTo(x,y);
      ctx.stroke();
      distancia += Math.hypot(x-a,y-b);
      ultima = [x,y];
      if (distancia > 380) limpar();
    }
    canvas.onpointerdown = e => {
      if (!e.isPrimary || raiz.dataset.trem !== 'nevoa') return;
      canvas.setPointerCapture(e.pointerId);
      riscar(e);
    };
    canvas.onpointermove = e => { if (e.isPrimary && ultima) riscar(e); };
    canvas.onlostpointercapture = () => { ultima = null; };
    papel.voltar.onclick = inicio;
    inicio();
    const soltar = api.rolagem.aoIrPara(p => { inicio(); if (p >= .5) { limpar(); papel.abrir(); } });
    return { destruir: soltar };
  },
};
