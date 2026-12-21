import { volumeMensagem } from '../volume-mensagem.js';
// Quatro cartas na alameda. A voz e os vídeos podem ser reabertos pela bolsa.
import { el, espera, svg, clamp, ritmoDeQuadros } from '../nucleo/util.js';
import { curvas, comoPromise } from '../nucleo/movimento.js';
import { cartasDoChao, temEncontro } from '../nucleo/diretor.js?v=cartas-4';
import { criarEle } from '../mundo/ele.js';

const DIST_ELE = 5.25; // m: onde ele fica quando ela para (igual a mao.js)
const ABAFAR = 0.04; // a música a 4% enquanto o vídeo fala
const ABAFAR_MS = 30 * 60 * 1000; // teto do abafo; abafar(1, 0) desfaz antes
const CHAVE = 'carta2312:postais';
const LUZ_LIVRE_MS = 2500; // toque livre no chão: no máximo uma luz por este tempo
// Cada aba traz um céu diferente, do pôr do sol até a madrugada.
const ceus = [
  ['#692f58','#ef9478','#ffda96','#be3c4c'],
  ['#30376c','#9383cb','#ffb39e','#75448b'],
  ['#0e3860','#368bac','#cfe3cb','#246882'],
  ['#191637','#563759','#da7267','#a82038'],
];
const selos = [
  'M0 0C-23 -12 -8 -25 0 -6C7 -28 23 -12 4 -2C27 0 13 21 2 5C9 28 -12 22 -3 5C-19 22 -25 1 0 0Z',
  'M3 -16A16 16 0 1 0 15 7A14 14 0 0 1 3 -16Z',
  'M0 -18Q2 -2 16 0Q2 2 0 18Q-2 2 -16 0Q-2 -2 0 -18',
  'M0 15C-32 -7 -9 -23 0 -9C9 -23 32 -7 0 15Z',
];

function envelope(k) {
  const [noite,meio,luz,cera] = ceus[k];
  const id = 'postal-' + k;
  const estrelas = Array.from({length: 38}, (_,i) => {
    const x = 16 + ((i*137 + k*51) % 368);
    const y = 10 + ((i*39 + k*17) % 120);
    return '<circle cx="'+x+'" cy="'+y+'" r="'+(i%6 ? 1.15 : 2.1)+'"/>';
  }).join('');
  return svg(`<svg viewBox="0 0 400 280" aria-hidden="true" class="postal-arte">
    <defs>
      <linearGradient id="${id}-papel" x2=".4" y2="1">
        <stop stop-color="#efd2a5"/><stop offset=".65" stop-color="#fff7de"/><stop offset="1" stop-color="#e4c28e"/>
      </linearGradient>
      <linearGradient id="${id}-ceu" x2=".12" y2="1">
        <stop stop-color="${noite}"/><stop offset=".65" stop-color="${meio}"/><stop offset="1" stop-color="${luz}"/>
      </linearGradient>
      <radialGradient id="${id}-cera" cx=".35" cy=".18" r=".84">
        <stop stop-color="${cera}"/><stop offset=".72" stop-color="${cera}"/><stop offset="1" stop-color="#42192e"/>
      </radialGradient>
      <clipPath id="${id}-aba"><path d="M2 5Q2 2 9 2H391Q398 2 398 5L213 145Q200 154 187 145Z"/></clipPath>
    </defs>
    <rect x="1" y="2" width="398" height="276" rx="8" fill="url(#${id}-papel)" stroke="#ffdfa1" stroke-width="2"/>
    <path d="M2 272L200 104L398 272V6H2Z" fill="#855632" opacity=".16"/>
    <path d="M5 269L200 117L395 269" stroke="#ac8155" stroke-width="2" fill="none"/>
    <path d="M6 273L200 121L394 273" stroke="#fffbe2" stroke-width="3" fill="none"/>
    <path d="M2 7L190 162Q200 170 210 162L398 7" fill="#57202b" opacity=".22"/>
    <g clip-path="url(#${id}-aba)">
      <rect width="400" height="158" fill="url(#${id}-ceu)"/>
      <g fill="#fff8d8">${estrelas}</g>
      <path d="M0 119L70 64L98 85L116 77L150 101L203 119L246 90L261 94L306 60L400 111V160H0Z" fill="${noite}" opacity=".48"/>
      <path d="M0 132L100 71L162 119L196 128L236 114L264 112L332 62L400 120V160H0Z" fill="${noite}" opacity=".7"/>
      <path d="M12 4L200 145L388 4" stroke="#ffe2a3" fill="none" stroke-width="3"/>
      <path d="M${k%2 ? '110 0L234 68' : '287 0L162 69'}" stroke="#ffeccf" stroke-width="1.7"/>
      <path transform="translate(${k%2 ? 234 : 162} 68)" d="M0 -12L3 -2L13 0L3 2L0 12L-3 2L-13 0L-3 -2Z" fill="#fffce4"/>
    </g>
    <rect x="10" y="11" width="380" height="256" rx="4" fill="none" stroke="#d7ad69" stroke-width="2"/>
    <path d="M1 136Q200 151 399 136M1 144Q200 142 399 144" fill="none" stroke="#ad243b" stroke-width="3"/>
    <g transform="translate(200 142)">
      <ellipse cy="6" rx="39" ry="38" fill="#54202c" opacity=".38"/>
      <path d="M0 -40Q15 -40 22 -32Q38 -27 38 -12Q44 4 36 15Q30 35 14 36Q-3 45 -15 37Q-36 34 -37 17Q-46 0 -38 -14Q-35 -32 -19 -34Q-9 -42 0 -40" fill="url(#${id}-cera)" stroke="#ffcf8c" stroke-width="2"/>
      <circle r="30" fill="none" stroke="#4b1328" stroke-width="4" opacity=".6"/>
      <circle r="27" fill="none" stroke="#fcd597" stroke-width="1.6"/>
      <path d="${selos[k]}" fill="#ffe0a1"/>
    </g>
    <g fill="#a87445"><path d="M37 229l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><path d="M363 229l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/></g>
  </svg>`);
}

const icone = (d) => `<svg class="ui-icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
const ICONE = {
  fechar: icone('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  seta: icone('<path d="M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5"/>'),
  anterior: icone('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
  proxima: icone('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
  tocar: icone('<path class="cheio" d="M8.5 6.2v11.6a.9.9 0 0 0 1.4.8l9-5.8a.9.9 0 0 0 0-1.6l-9-5.8a.9.9 0 0 0-1.4.8z"/>'),
};
const glifo = (d) => `<svg class="cartao-glifo" viewBox="0 0 40 30" aria-hidden="true" focusable="false">${d}</svg>`;
const GLIFO_VIDEO = glifo('<rect x="3.5" y="7" width="22" height="16" rx="3.5"/><path d="M25.5 13l9-4.8v13.6l-9-4.8z"/><circle cx="10" cy="12.5" r="1.6"/>');
const GLIFO_CORACAO = glifo('<path d="M20 26.5C10 19.4 6.5 14.6 6.5 10.4a6.3 6.3 0 0 1 13.5-2.6 6.3 6.3 0 0 1 13.5 2.6c0 4.2-3.5 9-13.5 16.1z"/>');

const COM_PREFIXO = 'webkitClipPath' in document.documentElement.style;

/** Linhas → palavras (que não quebram) → letras. Devolve as letras, na ordem. */
function montarLetras(caixa, texto) {
  caixa.textContent = '';
  const letras = [];
  for (const linha of String(texto ?? '').split('\n')) {
    const l = el('span', 'cc-linha');
    linha.split(/\s+/).filter(Boolean).forEach((termo, i) => {
      if (i) l.append(' ');
      const palavra = el('span', 'cc-palavra');
      for (const c of termo) {
        const letra = el('span', { class: 'cc-letra', texto: c });
        palavra.append(letra);
        letras.push(letra);
      }
      l.append(palavra);
    });
    caixa.append(l);
  }
  return letras;
}

/** Escreve letra por letra, com a caneta. `aoMontar` mede antes de a tinta correr. */
function escrever(gsap, alvo, texto, { calmo = false, som = null, intensidade = 0.6, aoMontar = null } = {}) {
  const letras = montarLetras(alvo, texto);
  aoMontar?.();
  if (!letras.length || !gsap) return Promise.resolve();
  const passo = clamp(1.5 / letras.length, 0.05, 0.11);
  som?.efeito?.('caneta', { duracao: Math.min(2.4, letras.length * passo + 0.2), intensidade });
  if (calmo) {
    return comoPromise(gsap.fromTo(letras, { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: passo * 0.5, ease: 'none' }));
  }
  // O recorte abre da esquerda para a direita, como a ponta da caneta. Onde o
  // prefixo -webkit- existe (Safari), os dois correm juntos.
  const fechado = 'inset(-10% 100% -10% 0%)';
  const aberto = 'inset(-10% 0% -10% 0%)';
  const de = { clipPath: fechado, opacity: 0.4 };
  const para = { clipPath: aberto };
  if (COM_PREFIXO) {
    de.webkitClipPath = fechado;
    para.webkitClipPath = aberto;
  }
  return comoPromise(gsap.fromTo(letras, de,
    {
      ...para,
      opacity: 1,
      duration: passo * 1.9,
      stagger: passo,
      ease: 'power1.inOut',
      // Texto parado com recorte custa composição à toa.
      onComplete: () => letras.forEach((l) => { l.style.clipPath = ''; l.style.webkitClipPath = ''; }),
    }));
}

/* ---- memória das cartas abertas (para a retomada) ------------------------------ */

function lembradas() {
  try {
    const ids = JSON.parse(localStorage.getItem(CHAVE) || '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

function lembrarNaBolsa(id) {
  try {
    const ids = [...lembradas()];
    if (!ids.includes(id)) ids.push(id);
    localStorage.setItem(CHAVE, JSON.stringify(ids));
  } catch {
    /* aba anônima ou armazenamento cheio: a retomada fica sem as cartas */
  }
}

function esquecerChao() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento */
  }
}

/* ---- o visor: vídeo, galeria ou cartão de exemplo ------------------------------- */

// O papel envelhecido e o pó acompanham a mesma foto, inclusive no zoom.
function revelarMemoria(retrato, ampliada, suave) {
  const camada = el('span', { class: 'memoria-antiga', 'aria-hidden': 'true' });
  const antiga = retrato.querySelector('img').cloneNode();
  antiga.alt = '';
  const po = document.createElement('canvas');
  const w = 362, h = 640;
  po.width = w;
  po.height = h;
  const ctx = po.getContext('2d');
  if (!ctx) return;
  camada.append(antiga, po);
  let ativo = true;
  const acompanhar = () => ativo && (ampliada.parentNode.hidden ? retrato : ampliada).append(camada);
  acompanhar();

  // Textura fixa: fibras, manchas e desgaste das bordas. O ruído não pisca.
  const papel = ctx.createImageData(w,h);
  const dados = papel.data;
  for (let y=0; y<h; y++) {
    const fibra = 6 * Math.random();
    for (let x=0; x<w; x++) {
      const i = (y*w+x)*4;
      const borda = Math.pow(Math.max(Math.abs(x/w*2-1),Math.abs(y/h*2-1)),5);
      const nuvem = Math.sin(.031*x + Math.cos(.047*y)) * 14
        + Math.sin(.021*y + x*.008)*17 + Math.sin(.11*y + .09*x)*5;
      const luz = 157 + nuvem + fibra - 72*borda + 95*(Math.random()-.5);
      dados[i] = luz+26;
      dados[i+1] = luz-8;
      dados[i+2] = luz-49;
      dados[i+3] = 134 + 84*borda + Math.random()*47;
    }
  }
  ctx.putImageData(papel,0,0);
  for (let i=0; i<4700; i++) {
    ctx.fillStyle = Math.random()<.52 ? '#42220f50' : '#fff3cd85';
    const raio = .3 + Math.random()**6 * 2.5;
    ctx.beginPath();
    ctx.arc(Math.random()*w,Math.random()*h,raio,0,2*Math.PI);
    ctx.fill();
  }
  for (let i=0;i<34;i++) {
    ctx.strokeStyle = '#fff4cf55';
    const x = Math.random()*w, y = Math.random()*h;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+Math.random()*7-3,y+Math.random()*190);
    ctx.stroke();
  }

  // O pincel apaga o pó em passadas curvas. A pressão cai nas bordas.
  const pincel = document.createElement('canvas');
  pincel.width = pincel.height = 240;
  const c = pincel.getContext('2d');
  const ponta = c.createRadialGradient(120,120,0,120,120,120);
  ponta.addColorStop(0,'#000');
  ponta.addColorStop(.48,'#000b');
  ponta.addColorStop(.78,'#0003');
  ponta.addColorStop(1,'#0000');
  c.fillStyle = ponta;
  c.fillRect(0,0,240,240);
  c.globalCompositeOperation = 'destination-out';
  for (let i=0;i<150;i++) {
    c.fillStyle = 'rgba(0,0,0,' + Math.random()*.85 + ')';
    c.fillRect(0,Math.random()*240,240,Math.random()*3);
  }
  ctx.globalCompositeOperation = 'destination-out';

  const ar = document.createElement('canvas');
  ar.width = w+180;
  ar.height = h+180;
  ar.className = 'memoria-ar';
  const vento = ar.getContext('2d');
  camada.append(ar);
  const graos = [];
  const inicio = performance.now();
  let id, ultimo = -100, passo = -1;
  function parar() {
    cancelAnimationFrame(id);
    ativo = false;
    camada.remove();
  }
  function pintar(agora) {
    // A foto entra por 6 s. Só depois aceleram as seis passadas de limpeza.
    const tempo = Math.max(0, (agora-inicio)/1000 - 3.6);
    const t = tempo + Math.max(0, tempo - 2.4) * .25;
    if (t >= 21) return parar();
    id = requestAnimationFrame(pintar);
    if (agora-ultimo < 30) return;
    ultimo = agora;
    // O sépia continua visível depois da limpeza e recupera a cor aos poucos.
    antiga.style.opacity = String(1 - clamp((t-10)/10.8));
    po.style.opacity = String(1 - clamp((t-15.8)/4.8));
    if (suave) {
      po.style.opacity = String(1-clamp(t/13));
      return;
    }
    const alvo = Math.min(719,Math.floor((t-2.4)*48));
    while (passo < alvo) {
      passo++;
      const faixa = Math.floor(passo/120);
      const u = (passo%120)/119;
      const lado = faixa%2 ? -1 : 1;
      const x = w/2 - lado*(w/2+52)*Math.cos(Math.PI*u);
      const y = 46 + faixa*108 + 52*(u-.5) - 35*Math.sin(Math.PI*u) + 7*Math.sin(u*9+faixa);
      ctx.drawImage(pincel,x-120,y-120);
      if (x < 0 || x > w) continue;
      for (let j=0;j<6;j++) {
        graos.push({x:x+90+Math.random()*58-29,y:y+90+Math.random()*126-63,
          inicio:2.4+passo/48, vida:1+Math.random()*2.2, dx:lado*(30+Math.random()*96),
          dy:55+Math.random()*130, r:.6+Math.random()**4*3.8, fase:Math.random()*6.28});
      }
    }
    vento.clearRect(0,0,ar.width,ar.height);
    for (let i=graos.length-1;i>=0;i--) {
      const g = graos[i], p = (t-g.inicio)/g.vida;
      if (p>=1) { graos.splice(i,1); continue; }
      const x = g.x+g.dx*p+18*p*Math.sin(g.fase+8*p);
      const y = g.y-g.dy*p;
      const a = Math.sin(Math.PI*p)*(.7+.3*Math.cos(g.fase+12*p));
      if (g.r>3) {
        vento.fillStyle = '#ffbc65';
        vento.globalAlpha = a*.16;
        vento.beginPath();
        vento.arc(x,y,g.r*3,0,Math.PI*2);
        vento.fill();
      }
      vento.fillStyle = g.r>2 ? '#fff1ba' : '#efc796';
      vento.globalAlpha = a;
      vento.beginPath();
      vento.arc(x,y,g.r,0,Math.PI*2);
      vento.fill();
    }
  }
  pintar(inicio);
  return { parar, acompanhar };
}

/** Solta o vídeo ao fechar o visor. */
function soltar(video) {
  if (!video) return;
  try {
    video.pause();
    video.removeAttribute('src');
    video.load();
  } catch {
    /* já estava solto */
  }
}

/** De onde a moldura sai e para onde volta: o centro e o tamanho da carta no chão. */
function saidaPara(no, q) {
  if (!no?.isConnected || !q?.width) return null;
  const r = no.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  return {
    x: r.left + r.width / 2 - (q.left + q.width / 2),
    y: r.top + r.height / 2 - (q.top + q.height / 2),
    scale: clamp(r.width / q.width, 0.16, 0.8),
    rotation: -5,
  };
}

const visivel = (n) => !!n?.isConnected && !n.disabled && n.getClientRects().length > 0;

/** O foco volta de onde saiu; se lá sumiu (a folha da bolsa fechou), vai ao botão da bolsa. */
function devolverFoco(no) {
  if (!no || no === document.body) return;
  const alvo = visivel(no) ? no : document.querySelector('[data-acao="inventario"]');
  if (visivel(alvo)) alvo.focus({ preventScroll: true });
}

// Um visor só por página: a cena e a bolsa (retomada, fim, menu) abrem o mesmo.
let visorFora = null;
const visorDe = (ctx) => (visorFora ||= criarVisor(ctx));

function criarVisor(ctx) {
  const { conteudo, som, amb, musica, inventario, diretor } = ctx;
  const gsap = ctx.gsap || window.gsap;
  const calmo = !!amb?.reduzido;
  const dados = conteudo?.cartasChao || {};
  const rotulos = dados.rotulos || {};
  let aberto = false;
  let atual = null;
  let abafada = false;
  let pausouMusica = false;

  // A música abaixa a 4% enquanto o vídeo fala; sem Web Audio não há volume
  // fino, e ela pausa de verdade.
  function abaixarMusica() {
    if (abafada) return;
    abafada = true;
    const diag = som?.diagnostico?.();
    // No mudo não há o que pausar: cai no abafar, que é vazio.
    if (diag && !diag.webAudio && !diag.volumeNativo && !diag.mudo && som.estado?.tocando) {
      pausouMusica = true;
      som.pausar?.();
    } else {
      som?.abafar?.(ABAFAR, ABAFAR_MS);
    }
  }

  function voltarMusica() {
    if (!abafada) return;
    abafada = false;
    if (pausouMusica) {
      pausouMusica = false;
      som?.retomar?.();
      return;
    }
    som?.abafar?.(1, 0);
    // O iPhone para a música quando um vídeo toca, e o motor continua achando que ela toca.
    if (som?.diagnostico?.()?.pausado && som.estado?.tocando) {
      som.pausar?.();
      som.retomar?.();
    }
  }

  function cartao(carta, { semGlifo = false } = {}) {
    const galeria = carta.tipo === 'galeria';
    const modelo = galeria ? dados.vazioSurpresinha : dados.vazio;
    // O vídeo que falhou mostra só o nome (no rodapé); aqui ele é dito ao leitor de tela.
    const texto = semGlifo ? carta.nome : String(modelo || '').replaceAll('{nome}', carta.nome);
    const caixa = el('div', { class: 'visor-cartao', dataset: semGlifo ? { falhou: '1' } : null });
    // "Nossos momentos" com texto dele: a carta escrita à mão, no lugar do aviso de vazio.
    if (!semGlifo && carta.texto) {
      caixa.classList.add('visor-escrita');
      caixa.tabIndex = 0;
      for (const paragrafo of carta.texto.split(/\n\s*\n/)) {
        if (paragrafo.trim()) caixa.append(el('p', { class: 'carta-chao-escrita', texto: paragrafo.trim() }));
      }
      return caixa;
    }
    if (!semGlifo) caixa.append(svg(galeria ? GLIFO_CORACAO : GLIFO_VIDEO));
    if (texto) caixa.append(el('p', { class: 'carta-chao-vazio', texto }));
    return caixa;
  }

  /** Abre a carta. Tem de ser chamado dentro do toque: o Safari só deixa o vídeo tocar com som assim. */
  function mostrar(carta, { de = null } = {}) {
    if (aberto) return atual;
    aberto = true;
    atual = new Promise((resolve) => abrir(carta, de, resolve));
    return atual;
  }

  function abrir(carta, de, resolve) {
    const palco = document.getElementById('palco') || document.body;
    const sinal = new AbortController();
    const ouvir = (alvo, evento, fn, op) => alvo.addEventListener(evento, fn, { ...op, signal: sinal.signal });
    const focoAntes = document.activeElement;
    const { nome } = carta;
    const tipo = carta.audio ? 'audio' : carta.video ? 'video' : carta.midias?.length ? 'galeria' : 'vazio';
    let falhou = false; // Reabrir pela bolsa permite tentar de novo.
    let fechando = false;
    let terminou = false;
    let quadroId = 0;
    let fecharFoto;
    let alternar = null;
    let tocarVideo = null;
    let saida = null;
    let seguranca = null;
    let escrita = null;
    let repouso = null;
    let mundoParado = false;
    const videos = [];

    const nomeEl = el('p', { class: 'visor-nome ui-titulo', 'aria-hidden': 'true' });
    const rodape = el('div', 'visor-rodape', nomeEl);
    const miolo = el('div', 'visor-miolo');
    const papel = el('div', 'visor-papel ui-folha', [
      el('span', { class: 'ui-laco', dataset: { onde: 'topo' }, 'aria-hidden': 'true' }),
      miolo,
      rodape,
    ]);
    const quadro = el('div', 'visor-quadro', papel);
    const veu = el('div', { class: 'visor-veu', 'aria-hidden': 'true' });
    const fechar = el('button', {
      type: 'button',
      class: 'carta-chao-fechar ui-redondo',
      'aria-label': rotulos.fechar || 'Fechar',
      dataset: { acao: 'fechar-carta', tom: 'noite' },
    }, svg(ICONE.fechar));
    const raiz = el('div', {
      class: 'carta-chao-visor',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': nome,
      dataset: { tipo },
    }, [veu, quadro, fechar]);

    const virarCartao = (semGlifo) => {
      const tinhaFoco = miolo.contains(document.activeElement);
      miolo.replaceChildren(cartao(carta, { semGlifo }));
      rodape.querySelector('.ui-coracao')?.remove();
      // Se o navegador não decodificar a mensagem, preserve o download.
      papel.classList.remove('visor-carregando', 'visor-pausado', 'visor-galeria');
      raiz.dataset.tipo = 'vazio';
      if (tinhaFoco) fechar.focus({ preventScroll: true });
    };

    // Vídeo que não carrega vira cartão com o nome e conta como visto: nada trava.
    const falhar = () => {
      if (falhou || fechando) return;
      falhou = true;
      alternar = null;
      cancelAnimationFrame(quadroId);
      videos.forEach(soltar);
      voltarMusica();
      virarCartao(true);
    };

    /* -- vídeo: sem controles nativos; tocar na imagem pausa e toca -- */
    function montarMidia() {
      const soAudio = tipo === 'audio';
      const arquivo = carta.audio || carta.video;
      papel.classList.add('visor-carregando');
      const video = el(soAudio ? 'audio' : 'video', {
        class: 'visor-video',
        playsinline: true,
        'webkit-playsinline': true,
        disablepictureinpicture: true,
        disableremoteplayback: true,
        preload: 'auto',
        poster: soAudio ? null : carta.capa || null,
        'aria-hidden': 'true',
      });
      video.playsInline = true;
      video.controls = false;
      video.src = arquivo;
      rodape.append(el('a', {
        class: 'postal-baixar', href: arquivo, download: arquivo.split('/').pop().split('?')[0],
        dataset: { acao: soAudio ? 'baixar-audio' : 'baixar-video' },
      }, soAudio ? 'Baixar áudio' : rotulos.baixar || 'Baixar vídeo'));
      videos.push(video);
      const tocarTexto = soAudio ? 'Tocar o áudio' : rotulos.tocar || 'Tocar o vídeo';
      const pausarTexto = soAudio ? 'Pausar o áudio' : rotulos.pausar || 'Pausar o vídeo';
      const tela = el('div', { class: 'visor-tela', role: 'button', tabindex: '0', 'aria-label': pausarTexto }, [
        video,
        el('span', { class: 'visor-pausa', 'aria-hidden': 'true' }, svg(ICONE.tocar)),
      ]);
      const volume = volumeMensagem(som);
      const canal = volume.ligar(video, soAudio);
      sinal.signal.addEventListener('abort', volume.fechar, { once: true });
      let animarVoz;
      if (soAudio) {
        tela.classList.add('visor-fala');
        const retrato = el('img', { class: 'fala-retrato', src: carta.capa, alt: '' });
        const halo = el('span', 'fala-halo');
        const barras = Array.from({length: 29}, () => el('i'));
        tela.prepend(halo, retrato, el('span', {class:'fala-onda', 'aria-hidden':true}, barras));
        const niveis = atob(carta.niveis || '');
        let nivel = 0, ultima = 0;
        animarVoz = () => {
          const agora = performance.now();
          if (agora - ultima < 33 && !video.paused) return;
          ultima = agora;
          const sinal = canal?.intensidade() ?? (niveis.charCodeAt(Math.floor(video.currentTime * 20)) / 255 || 0);
          nivel = video.paused ? 0 : nivel*.54 + sinal*.46;
          halo.style.opacity = String(.2 + nivel*.8);
          if (calmo) return;
          halo.style.transform = 'scale(' + (1 + nivel*.14) + ')';
          retrato.style.transform = 'scale(' + (1 + nivel*.032) + ')';
          barras.forEach((barra,i) => {
            const onda = Math.abs(Math.cos(i*.73 + video.currentTime*6));
            const altura = .08 + nivel*(.2+.8*onda)*Math.sin(Math.PI*(i+1)/30);
            barra.style.transform = 'scaleY(' + altura + ')';
          });
        };
        animarVoz();
      }
      const tocar = el('button', { type: 'button', class: 'visor-tocar ui-redondo', hidden: true, 'aria-label': tocarTexto }, svg(ICONE.tocar));
      const linha = el('span', 'visor-progresso-fio');
      const conta = el('span', 'visor-progresso-conta');
      if (carta.janela) tela.classList.add('visor-janela');
      const tempo = el('span', { class: 'visor-tempo', role: 'timer' }, '0:00 / --:--');
      const formatar = (t) => Number.isFinite(t)
        ? Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
        : '--:--';
      const busca = el('input', {
        type: 'range', class: 'visor-busca', min: 0, max: 1, step: .1, value: 0,
        disabled: true, 'aria-label': soAudio ? 'Posição do áudio' : 'Posição do vídeo',
      });
      let arrastando = false;
      let retomar = false;
      const moverMarcador = (agora) => {
        const p = video.duration > 0 ? clamp(agora / video.duration) : 0;
        linha.style.transform = 'scaleX(' + p.toFixed(4) + ')';
        conta.style.transform = 'translateX(' + (p * 100).toFixed(2) + '%)';
      };
      ouvir(busca, 'pointerdown', () => {
        arrastando = true;
        retomar = !video.paused;
        video.pause();
      });
      ouvir(busca, 'input', () => {
        if (!arrastando) video.currentTime = busca.valueAsNumber;
        moverMarcador(busca.valueAsNumber);
        atualizarTempo();
      });
      const soltarBusca = (e) => {
        if (!arrastando) return;
        arrastando = false;
        if (e.type !== 'pointercancel') video.currentTime = busca.valueAsNumber;
        retomarPintura();
        if (retomar && !fechando) tocarVideo();
      };
      ouvir(window, 'pointerup', soltarBusca);
      ouvir(window, 'pointercancel', soltarBusca);
      ouvir(busca, 'keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        video.currentTime = clamp(video.currentTime + (e.key === 'ArrowLeft' ? -5 : 5), 0, video.duration);
        retomarPintura();
      });
      let ultimoSegundo = -1;
      let duracao;
      const atualizarTempo = () => {
        if (!Number.isFinite(video.duration)) return;
        if (duracao !== video.duration) {
          busca.max = video.duration;
          busca.disabled = false;
        }
        if (!arrastando && Math.abs(busca.valueAsNumber - video.currentTime) >= .1) busca.value = video.currentTime;
        const segundo = Math.floor(arrastando ? busca.valueAsNumber : video.currentTime);
        if (segundo === ultimoSegundo && duracao === video.duration) return;
        ultimoSegundo = segundo;
        duracao = video.duration;
        busca.setAttribute('aria-valuetext', formatar(segundo) + ' de ' + formatar(duracao));
        tempo.textContent = formatar(segundo) + ' / ' + formatar(duracao);
      };
      miolo.append(tela, tocar, el('div', 'visor-andamento', [
        el('div', 'visor-progresso', [linha, conta, busca]),
        tempo,
      ]), volume.painel);

      const rotular = (tocando) => tela.setAttribute('aria-label', tocando ? pausarTexto : tocarTexto);
      const recusou = (erro) => {
        if (fechando || falhou) return;
        if (erro?.name === 'NotAllowedError') {
          // O navegador não deixou tocar sozinho: o botão pede o toque dela.
          voltarMusica();
          papel.classList.remove('visor-carregando');
          tocar.hidden = false;
          rotular(false);
        } else if (erro?.name !== 'AbortError') {
          falhar();
        }
      };
      tocarVideo = () => {
        if (fechando || falhou) return;
        som?.destravar?.();
        try {
          video.play()?.catch?.(recusou);
        } catch (erro) {
          recusou(erro);
        }
      };
      alternar = () => {
        if (fechando || falhou) return;
        if (video.paused || video.ended) tocarVideo();
        else video.pause();
      };
      const foto = carta.foto;
      let sincronizarFoto;
      if (foto?.src) {
        const imagem = el('img', { class: 'visor-foto', src: foto.src, alt: foto.alt });
        const retrato = el('button', { class: 'visor-retrato', type: 'button', hidden: true, 'aria-label': 'Ampliar foto' }, imagem);
        miolo.append(el('div', 'visor-lembranca', retrato));
        const ampliada = el('span', 'visor-ampliada', imagem.cloneNode());
        const zoom = el('button', {
          class: 'visor-zoom', type: 'button', hidden: true, 'aria-label': 'Voltar ao vídeo',
        }, [ampliada, el('span', 'visor-voltar', 'Voltar ao vídeo')]);
        raiz.append(zoom);
        let continuar = false;
        let recolhendo = false;
        function animarFoto(volta) {
          const origem = retrato.getBoundingClientRect();
          const destino = ampliada.getBoundingClientRect();
          const x = origem.left + origem.width/2 - destino.left - destino.width/2;
          const y = origem.top + origem.height/2 - destino.top - destino.height/2;
          const suave = calmo || matchMedia('(prefers-reduced-motion: reduce)').matches;
          const inicio = suave ? {opacity: 0} : {
            transform: 'translate(' + x + 'px,' + y + 'px) scale(' + origem.width/destino.width + ')',
            opacity: .4,
          };
          const fim = {transform:'none', opacity:1};
          const duracao = suave ? 240 : volta ? 480 : 950;
          zoom.animate([{opacity:volta ? 1 : 0}, {opacity:volta ? 0 : 1}], {duration: duracao, easing:'ease-out'});
          return ampliada.animate(volta ? [fim,inicio] : [inicio,fim], {
            duration: duracao, easing: 'cubic-bezier(.22,.75,.2,1)',
          });
        }
        ouvir(retrato, 'click', () => {
          if (!zoom.hidden || fechando) return;
          continuar = !video.paused;
          video.pause();
          zoom.hidden = false;
          memoria?.acompanhar();
          quadro.inert = fechar.inert = true;
          zoom.focus({preventScroll:true});
          animarFoto(false);
        });
        fecharFoto = () => {
          if (zoom.hidden) return false;
          if (recolhendo) return true;
          recolhendo = true;
          ampliada.getAnimations().forEach(a => a.finish());
          animarFoto(true).onfinish = () => {
            recolhendo = false;
            zoom.hidden = true;
            memoria?.acompanhar();
            quadro.inert = fechar.inert = false;
            retrato.focus({preventScroll:true});
            if (continuar && !fechando && !document.hidden) tocarVideo();
          };
          return true;
        };
        ouvir(zoom, 'click', fecharFoto);
        let memoria;
        sinal.signal.addEventListener('abort', () => memoria?.parar(), { once: true });
        sincronizarFoto = () => {
          const ocultar = video.currentTime < foto.segundos;
          if (retrato.hidden === ocultar || fechando || falhou) return;
          memoria?.parar();
          retrato.hidden = ocultar;
          if (!ocultar) {
            memoria = revelarMemoria(retrato, ampliada, calmo);
          }
        };
        ouvir(video, 'seeked', sincronizarFoto);
        ouvir(video, 'timeupdate', sincronizarFoto);
      }

      ouvir(video, 'durationchange', atualizarTempo);
      ouvir(video, 'timeupdate', atualizarTempo);
      ouvir(video, 'seeked', retomarAoBuscar);
      function retomarAoBuscar() {
        atualizarTempo();
        retomarPintura();
      }

      // O andamento: escala da linha e passo da conta, só transform.
      // Parado ou no fim, pinta a última posição e dorme até o próximo 'play'.
      const desenharControles = ritmoDeQuadros(30);
      const pintar = (agora) => {
        if (!video.paused && !video.ended && !fechando && !falhou && !desenharControles(agora)) {
          quadroId = requestAnimationFrame(pintar);
          return;
        }
        quadroId = 0;
        atualizarTempo();
        animarVoz?.();
        sincronizarFoto?.();
        if (!arrastando) moverMarcador(video.currentTime);
        if (!video.paused && !video.ended && !fechando && !falhou) quadroId = requestAnimationFrame(pintar);
      };
      const retomarPintura = () => {
        if (!quadroId && !fechando && !falhou) quadroId = requestAnimationFrame(pintar);
      };

      ouvir(video, 'loadedmetadata', () => {
        if (video.videoWidth && video.videoHeight) {
          papel.style.setProperty('--aspecto', (video.videoWidth / video.videoHeight).toFixed(4));
        }
      });
      ouvir(video, 'waiting', () => {
        if (!video.paused) papel.classList.add('visor-carregando');
      });
      ouvir(video, 'play', () => {
        // O evento playing pode demorar enquanto a mensagem carrega.
        if (!video.paused && !fechando && !falhou) abaixarMusica();
        retomarPintura();
      });
      ouvir(video, 'playing', () => {
        if (!video.paused && !fechando && !falhou) abaixarMusica();
        retomarPintura();
        papel.classList.remove('visor-carregando', 'visor-pausado');
        if (document.activeElement === tocar) tela.focus({ preventScroll: true });
        tocar.hidden = true;
        rotular(true);
      });
      ouvir(video, 'pause', () => {
        if (video.paused) voltarMusica();
        animarVoz?.();
        if (fechando || falhou || video.ended) return;
        papel.classList.remove('visor-carregando');
        papel.classList.add('visor-pausado');
        rotular(false);
      });
      ouvir(video, 'ended', () => { voltarMusica(); fecharVisor(); });
      ouvir(video, 'error', falhar);
      ouvir(tela, 'click', () => alternar?.());
      ouvir(tela, 'keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        alternar?.();
      });
      ouvir(tocar, 'click', () => tocarVideo());
      // O app saiu da tela: o vídeo espera por ela, pausado.
      ouvir(document, 'visibilitychange', () => {
        if (document.hidden && !video.paused) video.pause();
      });
      quadroId = requestAnimationFrame(pintar);
    }

    /* -- galeria: trilho com scroll-snap, polaroides, setas e pontos -- */
    function montarGaleria() {
      papel.classList.add('visor-galeria');
      rodape.append(el('span', { class: 'ui-coracao', 'aria-hidden': 'true' }));
      const trilho = el('div', { class: 'carta-chao-galeria', tabindex: '0', role: 'group', 'aria-label': nome });
      const pontos = el('div', { class: 'galeria-pontos', 'aria-hidden': 'true' });
      const seta = (lado) => el('button', {
        type: 'button',
        class: 'galeria-seta ui-redondo',
        'aria-label': rotulos[lado] || (lado === 'anterior' ? 'Anterior' : 'Próxima'),
        dataset: { lado },
      }, svg(ICONE[lado]));
      const anterior = seta('anterior');
      const proxima = seta('proxima');
      miolo.append(el('div', 'galeria-moldura', [trilho, anterior, proxima]), pontos);

      const lista = [];
      let indice = 0;
      let agendado = 0;

      const desabilitar = (botao, sim) => {
        // A seta que some com o foco largaria o foco no nada.
        if (sim && document.activeElement === botao) trilho.focus({ preventScroll: true });
        botao.disabled = sim;
      };
      const atualizar = () => {
        agendado = 0;
        if (!lista.length || fechando) return;
        indice = clamp(Math.round(trilho.scrollLeft / (trilho.clientWidth || 1)), 0, lista.length - 1);
        const varios = lista.length > 1;
        pontos.hidden = !varios;
        anterior.hidden = !varios;
        proxima.hidden = !varios;
        desabilitar(anterior, indice <= 0);
        desabilitar(proxima, indice >= lista.length - 1);
        lista.forEach((r, i) => {
          r.ponto.toggleAttribute('data-atual', i === indice);
          // Só toca o que está à vista.
          if (i !== indice && r.midia.tagName === 'VIDEO' && !r.midia.paused) r.midia.pause();
        });
      };
      const ir = (i) => {
        if (!lista.length) return;
        trilho.scrollTo({ left: clamp(i, 0, lista.length - 1) * trilho.clientWidth, behavior: calmo ? 'auto' : 'smooth' });
      };
      // Imagem ou vídeo que não abre sai da lista; sem nada, o cartão de exemplo.
      const tirar = (registro) => {
        const i = lista.indexOf(registro);
        if (i < 0 || fechando) return;
        lista.splice(i, 1);
        registro.item.remove();
        registro.ponto.remove();
        if (registro.midia.tagName === 'VIDEO') soltar(registro.midia);
        if (lista.length) atualizar();
        else virarCartao(false);
      };

      for (const m of carta.midias) {
        const midia = m.foto
          ? el('img', { src: m.foto, alt: '', decoding: 'async', draggable: 'false' })
          : el('video', {
            src: m.video,
            controls: true,
            playsinline: true,
            'webkit-playsinline': true,
            disablepictureinpicture: true,
            preload: 'metadata',
          });
        const legenda = m.legenda?.trim() ? el('figcaption', { texto: m.legenda.trim() }) : null;
        const item = el('div', 'galeria-item', el('figure', 'galeria-polaroide', [el('div', 'galeria-midia', midia), legenda]));
        const registro = { item, midia, ponto: el('span', 'galeria-ponto') };
        lista.push(registro);
        trilho.append(item);
        pontos.append(registro.ponto);
        ouvir(midia, 'error', () => tirar(registro));
        if (midia.tagName === 'VIDEO') {
          midia.playsInline = true;
          videos.push(midia);
          ouvir(midia, 'play', abaixarMusica);
        }
      }
      ouvir(trilho, 'scroll', () => {
        agendado ||= requestAnimationFrame(atualizar);
      }, { passive: true });
      ouvir(trilho, 'keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        ir(indice + (e.key === 'ArrowLeft' ? -1 : 1));
      });
      ouvir(anterior, 'click', () => ir(indice - 1));
      ouvir(proxima, 'click', () => ir(indice + 1));
      atualizar();
    }

    if (tipo === 'video' || tipo === 'audio') montarMidia();
    else if (tipo === 'galeria') montarGaleria();
    else miolo.append(cartao(carta, { semGlifo: falhou }));

    /* -- teclado: Esc fecha, Tab fica dentro, Espaço e k alternam o vídeo -- */
    const focaveis = () => [...raiz.querySelectorAll('button, input, [tabindex="0"], video[controls], a[href]')].filter(visivel);
    ouvir(document, 'keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!fecharFoto?.()) fecharVisor();
      } else if (quadro.inert) {
        if (e.key === 'Tab') e.preventDefault();
      } else if (e.key === 'Tab') {
        const lista = focaveis();
        if (!lista.length) return;
        e.preventDefault();
        const i = lista.indexOf(document.activeElement);
        const proximo = i < 0 ? lista[0] : lista[(i + (e.shiftKey ? -1 : 1) + lista.length) % lista.length];
        proximo.focus({ preventScroll: true });
      } else if (alternar && (e.key === 'k' || e.key === 'K'
        // Espaço num botão de verdade (fechar, tocar) é o clique dele.
        || (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON'))) {
        e.preventDefault();
        e.stopPropagation();
        alternar();
      }
    }, { capture: true });
    ouvir(fechar, 'click', () => fecharVisor());

    // Com o véu já cheio, o 3D atrás para (só a GPU que ele gasta
    // por quadro); volta ao fechar, só se fomos nós que paramos e a cena é a mesma.
    const cenaAntes = diretor?.cena;
    const pararMundo = () => {
      if (fechando || terminou || !ctx.mundo?.ligado) return;
      mundoParado = true;
      ctx.mundo.desligar?.();
    };
    const religarMundo = () => {
      if (!mundoParado) return;
      mundoParado = false;
      if (diretor?.cena === cenaAntes && !ctx.mundo?.ligado) ctx.mundo?.ligar?.();
    };

    function fim() {
      if (terminou) return;
      terminou = true;
      escrita?.kill();
      saida?.kill();
      seguranca?.kill();
      sinal.abort();
      cancelAnimationFrame(quadroId);
      videos.forEach(soltar);
      gsap.killTweensOf([veu, fechar, quadro]);
      religarMundo();
      raiz.remove();
      aberto = false;
      atual = null;
      voltarMusica();
      musica?.mostrarMini?.();
      if (diretor?.cena === 'cartas') ctx.mundo?.petalas?.definirDensidade?.(1);
      if (inventario?.itens?.length) inventario.mostrarBotao?.();
      devolverFoco(focoAntes);
      resolve({ falhou });
    }

    // A saída é mais rápida que a entrada e sem mola.
    function fecharVisor() {
      if (fechando) return;
      fechando = true;
      escrita?.kill();
      cancelAnimationFrame(quadroId);
      // O mundo volta já, para estar vivo enquanto o véu se desfaz.
      religarMundo();
      for (const v of videos) {
        try { v.pause(); } catch { /* ignora */ }
      }
      // Uma animação de abrir não pode matar a de fechar (overwrite): as de
      // abrir saem antes, e a rede de segurança termina em 0,8 s de qualquer jeito.
      const emRepouso = !gsap.isTweening(quadro);
      gsap.killTweensOf([veu, fechar, quadro]);
      const volta = !calmo && de ? saidaPara(de, emRepouso ? quadro.getBoundingClientRect() : repouso) : null;
      saida = gsap.timeline({ onComplete: fim });
      saida.to(fechar, { opacity: 0, duration: 0.14, ease: 'none' }, 0);
      saida.to(veu, { autoAlpha: 0, duration: 0.32, ease: 'none' }, 0);
      if (volta) {
        saida.to(quadro, { x: volta.x, y: volta.y, scale: volta.scale, rotation: volta.rotation, duration: 0.36, ease: 'power2.inOut' }, 0);
        saida.to(quadro, { autoAlpha: 0, duration: 0.16, ease: 'none' }, 0.2);
      } else {
        saida.to(quadro, { autoAlpha: 0, scale: calmo ? 1 : 0.97, duration: calmo ? 0.3 : 0.2, ease: curvas.branco.sair }, 0);
      }
      seguranca = gsap.delayedCall(0.8, fim);
    }

    /* -- entrada -- */
    // O visor cobre o mini e a bolsa (estão acima do palco): os dois saem e voltam no fim.
    musica?.esconderMini?.();
    inventario?.esconderBotao?.();
    if (diretor?.cena === 'cartas') ctx.mundo?.petalas?.definirDensidade?.(0.3);
    palco.append(raiz);
    repouso = quadro.getBoundingClientRect();
    const origem = calmo ? null : saidaPara(de, repouso);
    gsap.fromTo(veu, { autoAlpha: 0 }, { autoAlpha: 1, duration: calmo ? 0.4 : 0.5, ease: 'none', onComplete: pararMundo });
    // Só opacidade: com autoAlpha o botão não receberia o foco agora.
    gsap.fromTo(fechar, { opacity: 0 }, { opacity: 1, duration: 0.3, delay: calmo ? 0 : 0.3, ease: 'none' });
    if (origem) {
      // A moldura sobe da carta no chão.
      gsap.fromTo(quadro,
        { x: origem.x, y: origem.y, rotation: origem.rotation, autoAlpha: 0 },
        { x: 0, y: 0, rotation: 0, autoAlpha: 1, duration: 0.6, ease: curvas.branco.entrar });
      gsap.fromTo(quadro, { scale: origem.scale }, { scale: 1, duration: 0.62, ease: 'back.out(1.25)' });
    } else if (calmo) {
      gsap.fromTo(quadro, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45, ease: 'none' });
    } else {
      gsap.fromTo(quadro, { autoAlpha: 0, scale: 0.94 }, { autoAlpha: 1, scale: 1, duration: 0.42, ease: 'back.out(1.25)' });
    }
    escrita = gsap.delayedCall(calmo ? 0.3 : 0.55, () => {
      if (!fechando) escrever(gsap, nomeEl, nome, { calmo, som });
    });
    fechar.focus({ preventScroll: true });
    // Ainda dentro do toque dela: é o que o Safari exige para tocar com som.
    tocarVideo?.();
  }

  return {
    mostrar,
    voltarMusica,
    get aberto() { return aberto; },
  };
}

/** Reabre uma carta do chão (pela bolsa, fora da cena). Resolve quando o visor fecha. */
export function abrirCartaDoChao(ctx, id) {
  const carta = cartasDoChao(ctx?.conteudo).find((c) => c.id === id);
  if (!carta) return Promise.resolve();
  if (carta.tipo === 'voz') return ctx.voz.abrir();
  return visorDe(ctx).mostrar(carta);
}

/** Retomada depois da cena: as cartas lembradas voltam para a bolsa, na ordem em que ela as abriu. */
export function semearCartas(ctx) {
  const inv = ctx?.inventario;
  if (!inv?.guardar) return;
  const cartas = cartasDoChao(ctx.conteudo);
  for (const id of lembradas()) {
    const carta = cartas.find((c) => c.id === id);
    if (carta && carta.tipo !== "voz") inv.guardar({ id, tipo: carta.tipo, titulo: carta.nome, abrir: () => abrirCartaDoChao(ctx, id) });
  }
}

/* ---- a cena -------------------------------------------------------------------- */

export async function cenaCartas(ctx, { frio = false } = {}) {
  const { conteudo, diretor, mundo, musica, inventario, som, amb, estado } = ctx;
  const gsap = ctx.gsap || window.gsap;
  const calmo = !!amb?.reduzido;
  const dados = conteudo?.cartasChao || {};
  const visor = visorDe(ctx);
  const palco = document.getElementById('palco');
  const acoes = document.getElementById('acoes');
  const sinal = new AbortController();
  const ouvir = (alvo, evento, fn, op) => alvo?.addEventListener(evento, fn, { ...op, signal: sinal.signal });


  const campo = el('div', 'cartas-chao-campo');
  const leitor = el('p', { class: 'so-leitor', 'aria-live': 'polite' });
  const raiz = el('div', 'cartas-chao', [campo, leitor]);
  if (acoes?.parentNode) acoes.parentNode.insertBefore(raiz, acoes);
  else (palco || document.body).append(raiz);


  const abertas = new Set();
  const acesoAntes = Number(estado.fio?.acender?.()) || 0;
  const itens = [];

  let eleFrio = null;
  let frase = null;
  let fraseFora = false;
  let botaoSeguir = null;
  let ocupado = false;
  let saindo = false;
  let vivo = true;
  let pulsando = false;
  let pulsoAtual = null;
  let tweenLuz = null;
  let faisca = null;
  let ultimaLuz = -Infinity;

  let resolverFim;
  const fim = new Promise((resolve) => { resolverFim = resolve; });

  // O aviso precisa mudar de texto para o leitor de tela repetir o mesmo nome.
  const anunciar = (texto) => {
    leitor.textContent = '';
    requestAnimationFrame(() => {
      if (vivo) leitor.textContent = texto || '';
    });
  };

  function marcar(item, estadoNovo) {
    item.botao.dataset.estado = estadoNovo;
    item.desenho.querySelector('.postal-nome').textContent = item.carta.nome;
    item.botao.querySelector('.postal-numero').textContent = '✓';
    item.botao.setAttribute('aria-label', item.carta.nome + ' · aberta');
  }

  function guardarNaBolsa({ carta }) {
    if (carta.tipo === 'voz') return ctx.voz.liberar();
    inventario?.guardar?.({ id: carta.id, tipo: carta.tipo, titulo: carta.nome, abrir: () => visor.mostrar(carta) });
  }

  /* -- a luz do fio: responde a cada carta, sem anunciar nada -- */

  function nivelDoFio(fio, alvo, duracao, ease) {
    tweenLuz?.kill();
    const luz = { v: Number(fio.acender()) || 0 };
    tweenLuz = gsap.to(luz, { v: alvo, duration: duracao, ease, onUpdate: () => fio.acender(luz.v) });
    return tweenLuz;
  }

  function correrLuz() {
    const fio = estado.fio;
    if (!vivo || saindo || pulsando || typeof fio?.pulso !== 'function') return;
    const etapa = diretor.etapa();
    if (etapa !== 'escolhendo' && etapa !== 'assistindo') return;
    pulsando = true;
    ultimaLuz = performance.now();
    faisca?.kill();
    // Quando a luz chega ao fim do fio, uma faísca na mão dele.
    faisca = gsap.delayedCall(1.6, () => {
      const ancora = (estado.ele || eleFrio)?.ancora?.();
      if (ancora && !saindo) fio.faiscar?.(ancora, 14);
    });
    pulsoAtual = Promise.resolve(fio.pulso({ de: 0.1, ate: 1, duracao: 1.6, forca: 0.9, brasas: 10 }))
      .catch(() => {})
      .then(() => {
        pulsando = false;
        pulsoAtual = null;
        // Saindo, a luz não cria tween de nível: ele sobrescreveria o apagar
        // (era a carta presa depois do toque duplo em "Seguir em frente").
        if (saindo || !vivo) return;
        nivelDoFio(fio, acesoAntes + (0.4 * abertas.size) / Math.max(1, itens.length), 0.8, 'sine.out');
      });
  }

  // Ao seguir, a luz volta ao nível de antes da cena, com prazo para não prender.
  async function apagarLuz() {
    const fio = estado.fio;
    if (typeof fio?.acender !== 'function') return;
    faisca?.kill();
    if (pulsoAtual) await Promise.race([pulsoAtual, espera(3000)]);
    const durApagar = calmo ? 0.8 : 1.2;
    await Promise.race([comoPromise(nivelDoFio(fio, acesoAntes, durApagar, 'sine.inOut')), espera(durApagar * 1000 + 600)]);
    tweenLuz?.kill();
    fio.acender(acesoAntes);
  }

  /* -- seguir em frente -- */

  /** Aparece discreto depois da primeira carta, só com a frase do chão já fora; destaca-se com todas abertas. */
  function atualizarSeguir() {
    if (!vivo || saindo || !fraseFora || !abertas.size) return false;
    if (!botaoSeguir) {
      botaoSeguir = el('button', {
        type: 'button',
        class: 'ui-pilula cartas-chao-seguir cartas-chao-seguir-visivel ui-entra',
        dataset: { acao: 'seguir-cartas' },
      }, [el('span', { texto: dados.seguir || 'Seguir em frente' }), svg(ICONE.seta)]);
      // Sem a classe de entrada depois que ela acaba: o preenchimento da animação
      // seguraria o transform e a pílula não afundaria no dedo.
      ouvir(botaoSeguir, 'animationend', (e) => {
        if (e.target === botaoSeguir && !e.pseudoElement) botaoSeguir.classList.remove('ui-entra');
      });
      ouvir(botaoSeguir, 'touchstart', () => {}, { passive: true });
      ouvir(botaoSeguir, 'click', seguir);
      acoes?.append(botaoSeguir);
    }
    const todas = abertas.size >= itens.length;
    botaoSeguir.toggleAttribute('data-destaque', todas);
    if (todas) botaoSeguir.dataset.tom = 'fio';
    else delete botaoSeguir.dataset.tom;
    return todas;
  }

  // Com a bolsa ou o visor abertos, o botão não reage.
  function seguir() {
    if (saindo || !botaoSeguir || diretor.etapa() !== 'escolhendo' || inventario?.aberto || visor.aberto) return;
    botaoSeguir.disabled = true;
    resolverFim();
  }

  /* -- abrir uma carta -- */

  async function abrirCarta(item) {
    if (saindo || ocupado || visor.aberto || inventario?.aberto || diretor.etapa() !== 'escolhendo') return;
    ocupado = true;
    diretor.etapa('assistindo');
    som?.destravar?.();
    som?.efeito?.('papel');
    const { carta } = item;
    let falhou = false;
    try {
      anunciar(carta.nome);
      if (carta.tipo === 'voz') await ctx.voz.abrir();
      else ({ falhou } = await visor.mostrar(carta, { de: item.desenho }));
    } catch (erro) {
      falhou = true;
      console.error('[carta] abrir a carta', erro);
    }
    marcar(item, falhou ? 'falhou' : 'aberta');
    abertas.add(carta.id);
    guardarNaBolsa(item);
    lembrarNaBolsa(carta.id);
    const dica = raiz.querySelector('.postal-dica');
    dica.textContent = abertas.size === itens.length ? 'Guardei as quatro na sua bolsa.' : 'Você pode rever as cartas na bolsa.';
    inventario?.mostrarBotao?.();
    const todas = atualizarSeguir();
    ocupado = false;
    if (!saindo) diretor.etapa('escolhendo');
    correrLuz();
    if (!amb?.toque) (todas && botaoSeguir ? botaoSeguir : item.botao).focus({ preventScroll: true });
  }

  /* -- o roteiro -- */

  try {
    if (frio) {
      musica?.mostrarMini?.();
      mundo.petalas?.definirDensidade?.(1);
      // Ele ao fundo, no fim do caminho, como a corrida teria deixado.
      if (mundo.ok && temEncontro(conteudo) && !estado.ele) {
        try {
          eleFrio = criarEle(mundo);
          if (eleFrio) {
            mundo.cena.add(eleFrio.grupo);
            const rig = mundo.rig.position;
            eleFrio.grupo.position.set(rig.x + 0.1, 0, rig.z - DIST_ELE);
            eleFrio.mostrar(calmo ? 0.6 : 1.4);
          }
        } catch (erro) {
          console.error('[carta] ele ao fundo das cartas', erro);
          eleFrio = null;
        }
      }
    }

    const lista = cartasDoChao(conteudo);
    const vistas = frio ? lembradas() : new Set();
    if (!frio) esquecerChao();
    const titulo = el('h2', 'postal-titulo', dados.titulo);
    const indicacao = el('p', 'postal-dica', 'Toque em uma carta para abrir');
    const fio = svg(`<svg class="postal-fio" viewBox="0 0 420 360" preserveAspectRatio="none" aria-hidden="true">
      <path pathLength="1" d="M-80 0Q30 147 208 82T337 156C225 241 169 135 198 172S259 150 211 171C151 204 -32 157 66 267S258 187 500 348"/>
    </svg>`);
    const conjunto = el('div','postal-conjunto',[titulo, campo, indicacao]);
    conjunto.hidden = true;
    campo.append(fio);
    raiz.append(conjunto);
    for (const [k,carta] of lista.entries()) {
      const numero = String(k + 1).padStart(2, '0');
      const desenho = el('span','postal-papel',[
        envelope(k),
        el('span','postal-nome'),
      ]);
      const botao = el('button', {
        type: 'button', class: 'carta-chao',
        dataset: { acao: 'carta-chao', id: carta.id, tipo: carta.tipo, estado: 'fechada' },
        'aria-label': 'Carta ' + (k + 1),
      }, [desenho, el('span','postal-numero', numero)]);
      const item = { carta, desenho, botao };
      itens.push(item);
      if (vistas.has(carta.id)) {
        marcar(item,'aberta');
        abertas.add(carta.id);
        guardarNaBolsa(item);
      }
      ouvir(botao, 'click', () => abrirCarta(item));
      campo.append(botao);
    }
    if (abertas.size) inventario?.mostrarBotao?.();
    if (abertas.size === itens.length) indicacao.textContent = 'Guardei as quatro na sua bolsa.';
    ouvir(window, 'pointerup', (e) => {
      if (ocupado || visor.aberto || inventario?.aberto) return;
      if (e.target?.closest?.('button, a, input, textarea, #mini, #inventario, #voz, .carta-chao-visor')) return;
      if (performance.now() - ultimaLuz >= LUZ_LIVRE_MS) correrLuz();
    });

    diretor.etapa('pousando');
    if (dados.frase) {
      frase = el('div', 'postal-recado', [
        el('p', 'postal-frase', dados.frase),
        svg('<svg aria-hidden="true" viewBox="0 0 280 42"><path pathLength="1" d="M1 25Q65 5 140 31C103 3 136 0 140 16C150 -6 171 9 140 31Q205 5 279 25"/></svg>'),
      ]);
      raiz.append(frase);
      anunciar(dados.frase);
      await espera(calmo ? 3900 : 4500);
      await comoPromise(gsap.to(frase,{ opacity:0, y:calmo ? 0 : -12, duration:.48 }));
      frase.remove();
    }
    conjunto.hidden = false;
    campo.inert = true;
    if (!calmo) som?.efeito?.('papel', { intensidade:.4 });
    await comoPromise(gsap.fromTo(itens.map(i => i.botao),
      { opacity:0, y:calmo ? 0 : 55, rotationX:calmo ? 0 : -42 },
      { opacity:1, y:0, rotationX:0, duration:calmo ? .32 : .82, stagger:calmo ? 0 : .16, ease:'power3.out', clearProps:'transform,opacity' }));
    campo.inert = false;
    fraseFora = true;
    atualizarSeguir();
    if (!amb?.toque && (!document.activeElement || document.activeElement === document.body)) {
      itens[0]?.botao.focus({ preventScroll: true });
    }
    diretor.etapa('escolhendo');
    await fim;
    diretor.etapa('seguindo');
    saindo = true;
    som?.efeito?.('toque');
    await Promise.all([
      apagarLuz(),
      comoPromise(gsap.to([raiz, botaoSeguir], { opacity:0, duration:calmo ? .38 : .85 })),
    ]);
  } finally {
    vivo = false;
    sinal.abort();
    faisca?.kill();
    tweenLuz?.kill();
    eleFrio?.sair?.(.6);
    visor.voltarMusica();
    raiz.remove();
    botaoSeguir?.remove();
  }
}
