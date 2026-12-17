/* ============================================================================
   CAPÍTULO 1: O JOGO (uma fita VHS gravada dentro da fábrica de brinquedos)
   ============================================================================
   Exporta `capitulo = { id: 'poppy', montar(raiz, api) }`; montar devolve
   { destruir() }. api = { conteudo, amb, som, rolagem, fundo, gsap, recursos,
   fechar(), aberto }.
   A folha vira um corredor de fábrica em 3D (poppy/corredor.js), num canvas
   próprio dentro do fundo do pergaminho. O capítulo anda como um filminho, em
   PASSOS: a folha não rola. Cada bloco do content.js é uma PARADA do corredor;
   a câmera vai sozinha, no tempo, de uma parada à seguinte, pousa e espera o
   toque em "Avançar" (ou "Voltar", que refaz o caminho ao contrário). O HTML
   de cada parada (cartaz, monitor de tubo, etiqueta) fica num palco do tamanho
   da janela e é projetado no ponto do mundo em que o suporte está pendurado:
   chega pequeno na névoa, para no foco em tamanho real e é recolhido para o
   teto quando ela passa. Com a câmera pousada nada é escrito no DOM: só o
   canvas segue desenhando (lâmpadas, esteira, poeira).
   Todas as paradas contam como passo (as mãos, a fita e a esteira têm o que
   ver); só a esteira sem etiquetas é passagem: a câmera cruza direto. As mãos
   (SEGUE_SOZINHA) não esperam o toque: indo para a frente, seguem sozinhas.
   Sem WebGL (?webgl=0, html.sem-webgl) ou com movimento reduzido, a classe
   `pp-plano` mostra uma parada de cada vez, em 2D, com os mesmos botões: a
   troca é um fade curto, sem viagem.
   Estado para fora: data-passo (0 … n-1) e data-viagem (enquanto a câmera
   anda), na raiz e em <html>. api.progresso(p) leva o fio da folha;
   rolagem.aoIrPara() faz o capítulo pular para a primeira ou a última parada.
   Cada trecho tem o seu plano de câmera (PLANOS, SAIDAS) e, na última parada,
   a porta abre, a câmera atravessa e a carta se fecha sozinha (sair); o botão
   de fechar faz o mesmo antes, pela mesma via (guardar), uma vez só.
   Classes de estado postas aqui: aguardando, pp-plano, pp-calmo, pp-rew, foco,
   pp-chegou, pp-direto, pp-saindo, guardando (raiz); visivel (rótulo do OSD e
   botões dos passos).
   ========================================================================== */

import { ritmoDeQuadros, carregarImagem, clamp, el, espera, lerp, svg } from '../nucleo/util.js';
import { criarCorredor, D, DF, OLHO } from './poppy/corredor.js';

const PRAZO_IMAGENS = 7000;
// s: quanto dura a viagem até cada tipo de parada (ida e volta levam o mesmo)
const DURACAO = { cartaz: 4.6, monitor: 5, imagem: 5.2, maos: 5.6, fita: 5.4, esteira: 6, fim: 6.5 };
const VIAGEM_TETO = 7; // s: mesmo cruzando uma passagem
const LEITURA_FIM = 1.3; // s: a porta abre, o botão cai; depois a câmera atravessa sozinha
const LEITURA_PLANO = 2.6; // s: na versão plana não há travessia, só o tempo de ler
const TRAVESSIA = 3.8; // s: da última parada até a luz da porta tomar a tela
const TRAVESSIA_M = 5.4; // m: quanto a câmera anda depois da última parada
const PISO_DIRETO = 1.2; // s de relógio: quem chegou ao fim por um pulo (irPara) tem esse tempo, no mínimo, de botão
const TROCA = 0.26; // s: na versão plana não há viagem, só um fade curto
const ASSENTA = 0.22; // s: entre a câmera pousar e os botões aparecerem
const ABERTURA = 1.05; // s: a placa do título cai antes do primeiro "Avançar"
const PLAY = 3600; // ms que o PLAY fica na tela depois de pousar
// s: paradas que seguem sozinhas, como um trecho de vídeo (o "Avançar" ainda adianta)
const SEGUE_SOZINHA = { maos: 3 };
const TIQUE_CONTADOR = 0.07; // s: o contador da fita, durante a viagem, anda aos saltos

const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const suave = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Duas mãos de brinquedo que se encontram: só aparecem na versão plana.
const MAOS_2D = `<svg class="pp-maos2d" viewBox="0 0 240 96" aria-hidden="true" focusable="false">
  <path class="cabo" d="M0 30 Q30 52 62 48"/><path class="cabo" d="M240 30 Q210 52 178 48"/>
  <g class="mao azul"><rect x="56" y="36" width="16" height="24" rx="4"/><rect class="anel" x="70" y="33" width="6" height="30" rx="3"/>
    <ellipse cx="88" cy="48" rx="14" ry="16"/><rect x="94" y="33" width="24" height="8" rx="4"/><rect x="96" y="42" width="24" height="8" rx="4"/>
    <rect x="94" y="51" width="24" height="8" rx="4"/><rect x="92" y="60" width="20" height="7" rx="3.5"/><rect x="80" y="22" width="9" height="18" rx="4.5"/></g>
  <g class="mao rubra"><rect x="168" y="36" width="16" height="24" rx="4"/><rect class="anel" x="164" y="33" width="6" height="30" rx="3"/>
    <ellipse cx="152" cy="48" rx="14" ry="16"/><rect x="122" y="33" width="24" height="8" rx="4"/><rect x="120" y="42" width="24" height="8" rx="4"/>
    <rect x="122" y="51" width="24" height="8" rx="4"/><rect x="128" y="60" width="20" height="7" rx="3.5"/><rect x="151" y="22" width="9" height="18" rx="4.5"/></g>
  <path class="faisca" d="M120 8v14M108 14l7 9M132 14l-7 9M120 88V74M108 82l7-9M132 82l-7-9"/>
</svg>`;

// Com a carta ainda fechada, o logo e o motor 3D já ficam no cache.
carregarImagem(texto(window.CONTEUDO?.poppy?.logo));
const pedirTres = () => import('../../lib/three.module.min.js');

function segundos(marca) {
  const partes = texto(marca).split(':').map(Number);
  if (!partes.length || partes.some((p) => !Number.isFinite(p))) return 0;
  return partes.reduce((soma, p) => soma * 60 + p, 0);
}
function relogio(s) {
  const t = Math.max(0, Math.round(s));
  const dois = (x) => String(x).padStart(2, '0');
  return `${Math.floor(t / 3600)}:${dois(Math.floor(t / 60) % 60)}:${dois(t % 60)}`;
}

const macio = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const POUSO = 0.85; // a fração do tempo em que a câmera chega; o resto é ela assentando
/** O andar da câmera num trecho, com peso: arranca devagar (g > 1 demora mais a
    embalar), anda, passa `a` do ponto e volta a assentar. Devolve 0 … 1 (+a). */
function comPeso(x, g, a) {
  if (x >= POUSO) return 1 + a * (0.5 + 0.5 * Math.cos((Math.PI * (x - POUSO)) / (1 - POUSO)));
  return macio(Math.pow(x / POUSO, g)) * (1 + a);
}
/** Uma janela que abre e fecha entre a e b (0 nas pontas, 1 no meio). */
function sino(a, b, x) {
  const s = Math.sin(Math.PI * clamp((x - a) / (b - a)));
  return s * s;
}
/** O mesmo, balançando `voltas` vezes lá dentro (fase 0: seno; 0.25: cosseno). */
function onda(a, b, x, voltas, fase = 0) {
  const t = clamp((x - a) / (b - a));
  const s = Math.sin(Math.PI * t);
  return s * s * Math.sin(2 * Math.PI * (voltas * t + fase));
}

/* Os planos: o que a câmera faz, além de andar, no trecho que CHEGA a cada tipo
   de parada. q: onde ela está no trecho (0 na parada de trás, 1 na da frente);
   L: para que lado a parada da frente pende (±1); k: quantas iguais já houve.
   Tudo vale 0 em q = 0 e q = 1: pousada, a câmera está sempre na pose de repouso,
   e a volta (REW) refaz o mesmo caminho ao contrário. Metros e radianos;
   guinada + olha para a esquerda, rolo + inclina para a esquerda. */
const PLANOS = {
  // Cartaz: um S entre as paredes, deitando nas curvas, de olho na porta lateral.
  cartaz(q, L, k, T) {
    const m = k % 2 ? -1 : 1;
    T.x += onda(0.04, 0.9, q, 1) * 0.5 * -L * m;
    T.rolo += onda(0.04, 0.9, q, 1, 0.25) * 0.06 * L * m;
    T.guinada += sino(0.12, 0.6, q) * (k % 2 ? -0.24 : 0.26) - sino(0.55, 0.96, q) * 0.07 * L;
    T.arfagem += sino(0.5, 0.96, q) * 0.07 - sino(0.1, 0.45, q) * 0.04;
    T.y += sino(0.3, 0.8, q) * 0.08;
  },
  // Monitor: rasante, seguindo o fio no chão, e sobe de grua até a tela.
  monitor(q, L, k, T) {
    T.y -= sino(0.06, 0.82, q) * 0.44;
    T.arfagem += -sino(0.06, 0.7, q) * 0.21 + sino(0.62, 0.97, q) * 0.08;
    T.guinada += onda(0.08, 0.8, q, 1) * 0.11;
    T.x += sino(0.1, 0.86, q) * 0.24 * -L;
    T.rolo += onda(0.08, 0.86, q, 1.5) * 0.04;
    T.fov += sino(0.1, 0.7, q) * 4;
  },
  // Foto: um arco aberto por um lado, o rosto virado para onde ela está.
  imagem(q, L, k, T) {
    T.x += sino(0.04, 0.93, q) * 0.58 * -L;
    T.guinada += sino(0.08, 0.95, q) * 0.27 * -L;
    T.rolo += onda(0.04, 0.93, q, 1) * 0.065 * L;
    T.y += sino(0.2, 0.9, q) * 0.1;
    T.fov -= sino(0.3, 0.97, q) * 3;
  },
  // Mãos: o olhar sobe pelos cabos, de uma parede à outra.
  maos(q, L, k, T) {
    T.guinada += onda(0.05, 0.88, q, 1) * 0.3;
    T.arfagem += sino(0.1, 0.82, q) * 0.13;
    T.rolo -= onda(0.05, 0.88, q, 1) * 0.05;
    T.x += onda(0.05, 0.88, q, 1, 0.25) * 0.16 - sino(0.05, 0.88, q) * 0.1;
    T.y += sino(0.25, 0.75, q) * 0.1;
  },
  // Fita: a grua sobe para o teto e a câmera balança como a fita no barbante.
  fita(q, L, k, T) {
    T.y += sino(0.1, 0.78, q) * 0.2;
    T.arfagem += sino(0.14, 0.84, q) * 0.17;
    T.rolo += onda(0.08, 0.92, q, 2) * 0.06;
    T.x += onda(0.08, 0.92, q, 2, 0.25) * 0.12 - sino(0.08, 0.92, q) * 0.1;
    T.guinada += onda(0.1, 0.7, q, 1) * 0.09;
  },
  // Esteira: encosta nela, desce à altura dos brinquedos e acompanha a lona.
  esteira(q, L, k, T) {
    T.guinada -= sino(0.06, 0.92, q) * 0.44;
    T.x += sino(0.1, 0.86, q) * 0.4;
    T.y -= sino(0.14, 0.82, q) * 0.3;
    T.arfagem -= sino(0.14, 0.82, q) * 0.13;
    T.rolo += -sino(0.08, 0.5, q) * 0.055 + sino(0.5, 0.92, q) * 0.045;
    T.fov += sino(0.2, 0.8, q) * 3;
  },
  // Fim: um avanço longo e solene, a lente fechando na porta.
  fim(q, L, k, T) {
    T.fov -= sino(0.08, 0.97, q) * 8;
    T.y += sino(0, 1, q) * 0.11;
    T.arfagem += -sino(0.05, 0.5, q) * 0.11 + sino(0.5, 0.98, q) * 0.05;
    T.x += onda(0.08, 0.92, q, 1) * 0.22;
    T.rolo += onda(0.08, 0.92, q, 1, 0.25) * -0.03;
    T.guinada -= sino(0.02, 0.4, q) * 0.16;
  },
};
/* E o que ela faz ao SAIR de cada tipo de parada (soma-se ao plano de chegada). */
const SAIDAS = {
  // Da placa do título: levanta do chão olhando a primeira lâmpada.
  titulo(q, T) {
    T.y -= sino(0, 0.46, q) * 0.24;
    T.arfagem += sino(0, 0.5, q) * 0.15;
  },
  // Das mãos: abaixa para passar entre elas.
  maos(q, T) {
    T.y -= sino(0.16, 0.62, q) * 0.3;
    T.arfagem += sino(0.1, 0.5, q) * 0.06;
  },
  // Da fita: passa por baixo dela, olhando para cima.
  fita(q, T) {
    T.y -= sino(0.16, 0.6, q) * 0.26;
    T.arfagem += sino(0.08, 0.46, q) * 0.16;
  },
};
// Como cada plano arranca (g) e quanto passa do ponto ao pousar (m).
const PESO = {
  cartaz: [1.25, 0.15], monitor: [1.4, 0.1], imagem: [1.2, 0.13], maos: [1.3, 0.12],
  fita: [1.35, 0.16], esteira: [1.5, 0.1], fim: [1.6, 0.05],
};

// Os ícones dos passos são os do videocassete: avanço e retrocesso.
const ICONE_AVANCAR = '<svg class="ui-icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="cheio" d="M4.5 6.6v10.8L12 12zM12.5 6.6v10.8L20 12z"/></svg>';
const ICONE_VOLTAR = '<svg class="ui-icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="cheio" d="M19.5 6.6v10.8L12 12zM11.5 6.6v10.8L4 12z"/></svg>';

export const capitulo = {
  id: 'poppy',

  async montar(raiz, api) {
    const { conteudo, amb = {}, som, rolagem, recursos } = api;
    const c = conteudo?.poppy || {};
    const rotulos = c.osd && typeof c.osd === 'object' ? c.osd : {};
    const html = document.documentElement;
    let vivo = true;
    const limpezas = [];

    raiz.classList.add('poppy', 'aguardando');
    api.fundo?.classList.add('poppy-fundo');

    /* ---- pedidos, todos com o mesmo prazo ------------------------------------ */
    const prazo = espera(PRAZO_IMAGENS).then(() => null);
    const comPrazo = (pedido) => Promise.race([Promise.resolve(pedido).catch(() => null), prazo]);
    const blocos = Array.isArray(c.blocos) ? c.blocos : [];
    const pedidosImagem = blocos.map((b) => (b?.tipo === 'imagem' && texto(b.arquivo)
      ? comPrazo(recursos?.elementoImagem?.(texto(b.arquivo), texto(b.alt)))
      : null));
    const pedidoLogo = texto(c.logo) ? comPrazo(recursos?.elementoImagem?.(texto(c.logo), texto(c.logoAlt))) : null;
    const quer3d = !!amb.webgl && !amb.reduzido && !html.classList.contains('sem-webgl') && !html.classList.contains('reduzido');
    const pedidoTres = quer3d ? comPrazo(pedirTres()) : null;
    const [logo, imagens, THREE] = await Promise.all([pedidoLogo, Promise.all(pedidosImagem), pedidoTres]);

    /* ---- as paradas, na ordem do content.js ------------------------------------ */
    // { tipo, el, desvio (m, para que lado a câmera pende), olhar (rad), oy (m, altura do suporte) }
    const paradas = [];
    const parada = (tipo, tag, classe, filhos, extra = {}) => {
      const no = el(tag, { class: `pp-est ${classe}`, ...extra.attrs }, filhos);
      const plano = tipo === 'texto' || tipo === 'imagem' ? (classe.includes('pp-e-imagem') ? 'imagem' : classe.includes('pp-e-monitor') ? 'monitor' : 'cartaz') : tipo;
      const vez = paradas.filter((p) => p.plano === plano).length;
      paradas.push({ tipo, plano, vez, el: no, desvio: 0, olhar: 0, oy: 0, ox: 0, ...extra, attrs: undefined });
      return no;
    };

    const logoEl = logo ? (logo.classList.add('pp-logo'), logo) : null;
    parada('titulo', 'header', 'pp-e-titulo', el('div', 'pp-corpo', [
      logoEl,
      texto(c.titulo) ? el('h2', { class: 'pp-titulo', texto: texto(c.titulo) }) : null,
      texto(c.subtitulo) ? el('p', 'pp-sub', el('span', { texto: texto(c.subtitulo) })) : null,
    ]), { oy: 0.04 });

    let nTexto = 0;
    let nLado = 0;
    const lado = () => ((nLado++) % 2 ? 0.3 : -0.3);
    blocos.forEach((b, i) => {
      if (b?.tipo === 'texto' && texto(b.texto)) {
        const monitor = nTexto % 2 === 1;
        parada('texto', 'section', `${monitor ? 'pp-e-monitor' : 'pp-e-cartaz'} pp-v${nTexto % 4}`,
          el('div', 'pp-corpo', el('p', { class: 'pp-texto', texto: texto(b.texto) })), { desvio: lado() });
        nTexto += 1;
      } else if (b?.tipo === 'imagem' && imagens[i]) {
        imagens[i].classList.add('pp-imagem');
        parada('imagem', 'figure', 'pp-e-monitor pp-e-imagem', el('div', 'pp-corpo', [
          imagens[i],
          texto(b.legenda) ? el('figcaption', { class: 'pp-texto', texto: texto(b.legenda) }) : null,
        ]), { desvio: lado() });
      } else if (b?.tipo === 'cena' && b.cena === 'maos') {
        parada('maos', 'div', 'pp-e-maos', svg(MAOS_2D), { attrs: { 'aria-hidden': 'true' }, so2d: true });
      } else if (b?.tipo === 'cena' && b.cena === 'fita') {
        const tem = texto(b.etiqueta) || texto(b.data);
        parada('fita', 'section', 'pp-e-fita', el('div', 'pp-corpo', [
          el('i', { class: 'pp-cassete', 'aria-hidden': 'true' }),
          tem ? el('p', 'pp-etiqueta', [
            texto(b.etiqueta) ? el('strong', { texto: texto(b.etiqueta) }) : null,
            texto(b.data) ? el('span', { texto: texto(b.data) }) : null,
          ]) : null,
        ]), { oy: -0.5, so2d: !tem });
      } else if (b?.tipo === 'cena' && b.cena === 'esteira') {
        const itens = (Array.isArray(b.itens) ? b.itens : []).map(texto).filter(Boolean);
        parada('esteira', 'section', 'pp-e-esteira', el('ul', 'pp-corpo pp-tags',
          itens.map((t, k) => el('li', { class: `pp-tag pp-v${k % 4}`, style: `--i:${k}` }, el('span', { texto: t })))),
        // Sem etiquetas não há o que ver ali: a câmera cruza direto. Com elas, o
        // "Avançar" espera a última cair no fio.
        { desvio: -0.45, olhar: -0.2, ox: -0.3, so2d: !itens.length, passagem: !itens.length, assenta: 0.4 + itens.length * 0.11 });
      }
    });

    const textoFechar = texto(c.fechar);
    const botao = el('button', {
      type: 'button',
      class: 'pp-guardar',
      'data-acao': 'fechar-capitulo',
      'aria-label': textoFechar ? null : texto(rotulos.parar) || 'Fechar',
    }, [
      svg('<svg class="ui-icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z"/></svg>'),
      textoFechar ? el('span', { texto: textoFechar }) : null,
    ]);
    botao.addEventListener('touchstart', () => {}, { passive: true }); // sem isto o :active não acende no iPhone
    parada('fim', 'footer', 'pp-e-fim', el('div', 'pp-corpo', [el('i', { class: 'pp-no', 'aria-hidden': 'true' }), botao]));
    const n = paradas.length;

    /* ---- os passos: onde a câmera para -------------------------------------------- */
    const pontos = []; // o índice (em `paradas`) de cada parada em que ela para
    paradas.forEach((p, i) => { if (!p.passagem) pontos.push(i); });
    const N = pontos.length;
    const uIni = pontos[0];
    const uFim = pontos[N - 1];
    const ritmo = Number(amb.rapido) > 0 ? Number(amb.rapido) : 1;
    let passo = 0; // a parada em que ela está (ou para onde vai), índice em `pontos`
    let viagem = null; // { de, para, dur, t }: a câmera andando
    let assenta = Infinity; // s até os botões aparecerem; Infinity: a fita ainda não começou
    let pronto = false; // os botões estão na tela
    let seguir = 0; // s até a câmera seguir sozinha (SEGUE_SOZINHA); 0: espera o toque
    let deFrente = false; // a câmera chegou aqui andando para a frente
    let focoEm = null; // quem recebe o foco quando os botões voltam
    let porPonteiro = !!amb.toque; // o último gesto foi toque ou mouse: o foco não é mexido
    let u = uIni; // onde a câmera está (0 … n-1, fracionário)
    let sujo = 2; // quadros em que o HTML ainda precisa ser reposicionado
    const calmo = !!amb.reduzido || html.classList.contains('reduzido');
    raiz.classList.toggle('pp-calmo', calmo);
    // A tomada: o que a câmera faz além de andar (o corredor soma à pose de repouso).
    // anda: 0 … 1, a velocidade; vhs: 0 … 1, o tracking do FF/REW; sentido: ±1;
    // avanco (m) e luz (0 … 1): a travessia da porta, no fim.
    const tomada = { x: 0, y: 0, guinada: 0, arfagem: 0, rolo: 0, fov: 0, anda: 0, vhs: 0, sentido: 1, avanco: 0, luz: 0 };
    const zerarTomada = () => {
      tomada.x = 0; tomada.y = 0; tomada.guinada = 0; tomada.arfagem = 0; tomada.rolo = 0;
      tomada.fov = 0; tomada.anda = 0; tomada.vhs = 0; tomada.avanco = 0; tomada.luz = 0;
    };
    // A saída sozinha, na última parada. fase 0: nada; 1: lendo; 2: atravessando a porta; 3: fechou.
    const saida = { fase: 0, t: 0, real: 0, piso: 0 };

    const rotPassos = c.passos && typeof c.passos === 'object' ? c.passos : {};
    const textoVoltar = texto(rotPassos.voltar) || 'Voltar';
    const avancarBt = el('button', {
      type: 'button',
      class: 'ui-pilula pp-avancar',
      'data-acao': 'avancar-capitulo',
      'data-tom': 'fio',
      'aria-hidden': 'true',
      disabled: true,
    }, [el('span', { texto: texto(rotPassos.avancar) || 'Avançar' }), svg(ICONE_AVANCAR)]);
    const voltarBt = el('button', {
      type: 'button',
      class: 'ui-redondo pp-voltar',
      'data-acao': 'voltar-capitulo',
      'data-tom': 'noite',
      'aria-label': textoVoltar,
      title: textoVoltar,
      'aria-hidden': 'true',
      disabled: true,
    }, svg(ICONE_VOLTAR));
    botao.disabled = true; // só na última parada
    const passos = el('div', 'pp-passos', [avancarBt, voltarBt]);

    /* ---- a camada do videocassete e o palco -------------------------------------- */
    const modoEl = el('span', 'pp-modo');
    const contadorEl = el('span', { class: 'pp-contador', texto: relogio(0) });
    const osd = el('div', { class: 'pp-osd', 'aria-hidden': 'true' }, el('div', 'pp-tela', [
      el('i', 'pp-grao'), el('i', 'pp-varredura'), modoEl, contadorEl,
    ]));
    const luzFinal = el('i', { class: 'pp-luz', 'aria-hidden': 'true' });
    const palco = el('div', 'pp-palco', [luzFinal, ...paradas.map((p) => p.el)]);
    raiz.append(osd, palco, passos);

    const janela = rolagem?.el || raiz.parentElement || raiz;
    let alturaTela = janela.clientHeight || innerHeight;

    /* ---- o corredor (ou a versão plana) ------------------------------------------- */
    let corredor = null;
    // Na versão plana só a parada da vez está na tela (a classe foco).
    function trocarPlano() {
      const atual = pontos[passo];
      paradas.forEach((p, i) => p.el.classList.toggle('foco', i === atual));
      janela.scrollTop = 0;
    }
    function ficarPlano() {
      corredor?.destruir();
      corredor = null;
      raiz.classList.add('pp-plano');
      api.fundo?.classList.add('pp-plano');
      for (const p of paradas) {
        p.el.style.removeProperty('transform');
        p.el.style.removeProperty('opacity');
        p.el.style.removeProperty('z-index');
        p.el.classList.remove('pp-longe');
      }
      luzFinal.style.removeProperty('opacity');
      zerarTomada();
      if (viagem) { // a viagem que estava no meio vira uma troca
        u = viagem.para;
        viagem.t = 0;
        viagem.dur = TROCA;
      }
      trocarPlano();
      sujo = 2;
    }
    if (THREE && api.fundo) {
      try {
        corredor = criarCorredor({
          THREE,
          recipiente: api.fundo,
          amb,
          n,
          desvios: paradas.map((p) => p.desvio),
          olhares: paradas.map((p) => p.olhar),
          cenas: {
            maos: paradas.findIndex((p) => p.tipo === 'maos'),
            fita: paradas.findIndex((p) => p.tipo === 'fita'),
            esteira: paradas.findIndex((p) => p.tipo === 'esteira'),
          },
          aoFaiscar: () => som?.efeito?.('brilho'),
          aoPerder: () => { if (vivo) ficarPlano(); },
        });
      } catch (erro) {
        console.warn('[carta] a fábrica em 3D não subiu; segue a versão plana', erro);
        corredor = null;
      }
    }
    if (!corredor) ficarPlano();

    // Onde cada suporte está pendurado no mundo: DF metros à frente da câmera parada.
    paradas.forEach((p, i) => {
      const cos = Math.cos(p.olhar);
      const sen = Math.sin(p.olhar);
      p.ancora = i === n - 1 && corredor ? corredor.ancoraFim : {
        x: p.desvio + p.ox * cos - DF * sen,
        y: OLHO + p.oy,
        z: -i * D - p.ox * sen - DF * cos,
      };
      p.visto = null;
      p.tf = ''; // o que já está escrito no estilo: só se escreve o que mudou
      p.op = '';
      p.foco = null;
      if (corredor) p.el.style.zIndex = String(n - i);
    });

    function medir() {
      if (!vivo) return;
      alturaTela = janela.clientHeight || innerHeight;
      raiz.style.setProperty('--pp-h', `${alturaTela}px`);
      corredor?.medir();
      sujo = 2;
    }
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => medir());
      ro.observe(janela);
      limpezas.push(() => ro.disconnect());
    }

    /* ---- o videocassete: modo e contador --------------------------------------------- */
    const total = segundos(c.contadorFinal);
    let agora = 0;
    let modoAte = 0;
    let modoFixo = false;
    let modoAtual = '';
    let contadorAtual = '';
    let contadorEm = 0;
    function modo(nome, ms = 0) {
      if (modoFixo) return;
      const rotulo = nome ? texto(rotulos[nome]) : '';
      if (rotulo !== modoAtual) {
        modoAtual = rotulo;
        if (rotulo) {
          modoEl.textContent = rotulo;
          modoEl.dataset.modo = nome;
        }
        modoEl.classList.toggle('visivel', !!rotulo);
      }
      modoAte = ms ? agora + ms / 1000 : 0;
    }

    /* ---- o que depende de onde a câmera está ------------------------------------------- */
    let chegou = false;
    let progresso = -1;
    const tela = { x: 0, y: 0, prof: 0 };
    let luzEscrita = '';

    function posicionar() {
      for (let i = 0; i < n; i += 1) {
        const p = paradas[i];
        const r = i - u; // quantas paradas faltam (negativo: já passou)
        if (p.so2d || r > 0.96 || (r < -0.2 && !(i === n - 1 && saida.fase >= 2))) {
          if (p.visto !== false) {
            p.visto = false;
            p.op = '0';
            p.foco = false;
            p.el.style.opacity = '0';
            p.el.classList.remove('foco');
            p.el.classList.add('pp-longe'); // fora de vista: o balanço não gasta quadro
          }
          continue;
        }
        if (i === n - 1 && saida.fase >= 2) continue; // atravessando a porta: o botão fica onde está
        if (p.visto !== true) p.el.classList.remove('pp-longe');
        p.visto = true;
        corredor.projetar(p.ancora.x, p.ancora.y, p.ancora.z, tela);
        const escala = Math.min(1.14, DF / Math.max(0.5, tela.prof));
        // Depois do foco o suporte é recolhido para o teto.
        const some = i === n - 1 ? 0 : suave(0.03, 0.17, -r);
        const y = tela.y - some * alturaTela * 0.9;
        const opaco = Math.min(1 - some, 1 - suave(0.5, 0.95, r));
        const gira = clamp(r, 0, 1) * (i % 2 ? 2.5 : -2.5) + tomada.rolo * 57.3;
        const tf = `translate3d(${tela.x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) scale(${escala.toFixed(4)}) rotate(${gira.toFixed(2)}deg)`;
        if (tf !== p.tf) {
          p.tf = tf;
          p.el.style.transform = tf;
        }
        const op = opaco.toFixed(3);
        if (op !== p.op) {
          p.op = op;
          p.el.style.opacity = op;
        }
        const foco = Math.abs(r) < 0.2;
        if (foco !== p.foco) {
          p.foco = foco;
          p.el.classList.toggle('foco', foco);
        }
      }
    }

    // Só roda nos quadros em que a câmera andou (ou a janela mudou): parada, nada
    // disto é refeito e nada é escrito no DOM.
    function compor() {
      if (corredor) {
        posicionar();
        const luz = (suave(uFim - 0.5, uFim, u) * 0.2 + tomada.luz * 0.8).toFixed(3);
        if (luz !== luzEscrita) {
          luzEscrita = luz;
          luzFinal.style.opacity = luz;
        }
      }
      const noFim = u > uFim - 0.1;
      if (noFim !== chegou) {
        chegou = noFim;
        raiz.classList.toggle('pp-chegou', chegou);
      }
      // O fio da folha e o contador da fita andam com a câmera.
      const p = clamp((u - uIni) / Math.max(1e-6, uFim - uIni));
      if (p !== progresso) {
        progresso = p;
        api.progresso?.(p);
      }
      const marca = relogio(p * total);
      if (marca !== contadorAtual && (!viagem || agora - contadorEm >= TIQUE_CONTADOR)) {
        contadorAtual = marca;
        contadorEm = agora;
        contadorEl.textContent = marca;
      }
    }

    /* ---- andar: de uma parada à outra ---------------------------------------------------- */
    function marcar() {
      raiz.dataset.passo = String(passo);
      html.dataset.passo = String(passo);
    }
    function emViagem(sim) {
      raiz.toggleAttribute('data-viagem', sim);
      html.toggleAttribute('data-viagem', sim);
    }
    function mostrar(bt, sim) {
      bt.disabled = !sim;
      bt.classList.toggle('visivel', sim);
      if (sim) bt.removeAttribute('aria-hidden');
      else bt.setAttribute('aria-hidden', 'true');
    }
    let guardando = false;

    // Os botões somem enquanto a câmera anda; quem tinha o foco pelo teclado é
    // lembrado. Depois de um toque ou clique o foco não volta: o anel de foco
    // não acende no botão que ela acabou de tocar.
    function recolher() {
      if (pronto) {
        const ativo = document.activeElement;
        focoEm = porPonteiro ? null
          : ativo === voltarBt ? 'voltar' : ativo === avancarBt || ativo === botao ? 'avancar' : null;
      }
      pronto = false;
      seguir = 0;
      mostrar(avancarBt, false);
      mostrar(voltarBt, false);
      botao.disabled = true;
    }

    // A câmera pousou e o texto entrou: os botões aparecem.
    function aprontar() {
      assenta = 0;
      pronto = true;
      const ultimo = passo === N - 1;
      mostrar(avancarBt, !ultimo);
      mostrar(voltarBt, passo > 0);
      botao.disabled = !ultimo;
      if (ultimo) armarSaida(raiz.classList.contains('pp-direto'));
      // Indo para a frente, algumas paradas não esperam o toque: seguem sozinhas.
      seguir = !ultimo && deFrente ? SEGUE_SOZINHA[paradas[pontos[passo]].plano] || 0 : 0;
      // O foco só acompanha quem já estava com ele dentro do capítulo, pelo teclado.
      const quer = focoEm || (!porPonteiro && janela.contains(document.activeElement) ? 'avancar' : null);
      focoEm = null;
      if (!quer || guardando) return;
      const alvo = quer === 'voltar' && passo > 0 ? voltarBt : ultimo ? botao : avancarBt;
      try {
        alvo.focus({ preventScroll: true });
      } catch {
        /* sem foco, segue */
      }
    }

    /** Um passo para a frente (+1) ou para trás (-1). Durante a viagem, nada (sem fila). */
    function andar(sentido, sozinha = false) {
      if (!vivo || guardando || viagem || !pronto || saida.fase >= 2) return;
      const alvo = passo + sentido;
      if (alvo < 0 || alvo > N - 1) return;
      if (!sozinha) som?.efeito?.('toque');
      deFrente = sentido > 0;
      desarmarSaida();
      recolher();
      const a = Math.min(pontos[alvo], pontos[passo]); // a parada de trás e a da frente do trecho
      const b = Math.max(pontos[alvo], pontos[passo]);
      const frente = paradas[b];
      const [g, passa] = PESO[frente.plano] || [1.3, 0.1];
      passo = alvo;
      viagem = {
        de: u,
        para: pontos[alvo],
        t: 0,
        dur: corredor ? Math.min(VIAGEM_TETO, (DURACAO[frente.plano] || 5) + (b - a - 1) * 1.2 + (paradas[a].plano === 'titulo' ? 0.4 : 0)) : TROCA,
        a,
        b,
        chegada: PLANOS[frente.plano] || null,
        partida: SAIDAS[paradas[a].plano] || null,
        lado: frente.desvio < 0 ? -1 : frente.desvio > 0 ? 1 : (b % 2 ? 1 : -1),
        vez: frente.vez,
        g,
        passa: passa / ((b - a) * D),
        uAnt: u,
        anda: 0,
      };
      tomada.sentido = sentido;
      raiz.classList.remove('pp-direto');
      raiz.classList.toggle('pp-rew', sentido < 0);
      emViagem(true);
      modo(sentido > 0 ? 'avancar' : 'voltar');
      if (!corredor) {
        u = viagem.para;
        trocarPlano();
      }
    }

    /** A tomada do quadro: o plano do trecho, mais o que vem da velocidade. */
    function filmar(x, dtCena) {
      const v = viagem;
      const q = clamp((u - v.a) / (v.b - v.a));
      tomada.x = 0; tomada.y = 0; tomada.guinada = 0; tomada.arfagem = 0; tomada.rolo = 0; tomada.fov = 0;
      v.chegada?.(q, v.lado, v.vez, tomada);
      v.partida?.(q, tomada);
      if (tomada.y < -0.56) tomada.y = -0.56;
      const vel = dtCena > 0 ? (Math.abs(u - v.uAnt) * D) / dtCena : 0; // m/s, no tempo da cena
      v.uAnt = u;
      v.anda += (clamp(vel / 3) - v.anda) * 0.2;
      tomada.anda = v.anda;
      tomada.fov += v.anda * 5; // a lente abre com a velocidade
      tomada.vhs = suave(0, 0.07, x) * (1 - suave(0.86, 1, x)) * (0.45 + 0.55 * v.anda);
    }

    function pousar() {
      u = viagem.para;
      viagem = null;
      zerarTomada();
      marcar();
      emViagem(false);
      assenta = paradas[pontos[passo]].assenta || ASSENTA;
      modo('tocar', PLAY);
      sujo = 2; // o quadro seguinte ainda acerta o último milímetro
    }

    /** Sem viagem: a câmera já aparece na parada k (quem pede é a folha, por irPara). */
    function pular(k, imediato) {
      if (!vivo || guardando || saida.fase >= 2) return;
      const alvo = clamp(Math.round(k), 0, N - 1);
      if (alvo === passo && !viagem) {
        if (imediato && !pronto) aprontar();
        return;
      }
      desarmarSaida();
      recolher();
      zerarTomada();
      deFrente = false; // um pulo não vira vídeo
      const cortou = !!viagem; // o pulo interrompeu uma viagem: o FF/REW não fica preso na tela
      viagem = null;
      passo = alvo;
      u = pontos[alvo];
      marcar();
      emViagem(false);
      if (cortou) modo('tocar', PLAY);
      raiz.classList.toggle('pp-direto', !!imediato);
      if (corredor) corredor.quadro(0, u, agora, tomada); // dt 0: o salto não vira vento nas lâmpadas
      else trocarPlano();
      compor();
      sujo = 2;
      if (imediato) aprontar();
      else if (assenta !== Infinity) assenta = ASSENTA; // antes da abertura, quem solta os botões é ela
    }
    const soltarPedido = rolagem?.aoIrPara?.((fracao, { imediato = false } = {}) => {
      const f = Number(fracao) || 0;
      pular(f >= 0.999 ? N - 1 : f <= 0.001 ? 0 : f * (N - 1), imediato);
    });
    if (typeof soltarPedido === 'function') limpezas.push(soltarPedido);

    const aoAvancar = () => andar(1);
    const aoVoltar = () => andar(-1);
    const semNada = () => {}; // sem isto o :active não acende no iPhone
    avancarBt.addEventListener('click', aoAvancar);
    voltarBt.addEventListener('click', aoVoltar);
    avancarBt.addEventListener('touchstart', semNada, { passive: true });
    voltarBt.addEventListener('touchstart', semNada, { passive: true });

    // Teclado: seta direita, Espaço ou Enter avançam; seta esquerda volta.
    const aoTeclar = (e) => {
      porPonteiro = false;
      if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target;
      const aqui = t === document.body || t === html || (t instanceof Node && janela.contains(t));
      if (!aqui || t.closest?.('input, textarea, select, [contenteditable]')) return;
      let sentido = 0;
      if (e.key === 'ArrowRight') sentido = 1;
      else if (e.key === 'ArrowLeft') sentido = -1;
      else if ((e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') && !t.closest?.('button, a[href], [role="button"]')) sentido = 1;
      if (!sentido || assenta === Infinity) return;
      e.preventDefault();
      andar(sentido);
    };
    const aoApontar = () => { porPonteiro = true; };
    document.addEventListener('keydown', aoTeclar);
    document.addEventListener('pointerdown', aoApontar, { passive: true, capture: true });

    /* ---- o laço ------------------------------------------------------------------------ */
    let quadroId = 0;
    let anterior = 0;
    let parado = false;

    const desenhar = ritmoDeQuadros();
    const ler = ritmoDeQuadros(30, 2);
    function quadro(instante) {
      quadroId = requestAnimationFrame(quadro);
      if (parado || !vivo) return;
      const emLeitura = amb.rasterCPU && !viagem && !saida.fase;
      if (!(emLeitura ? ler : desenhar)(instante)) return;
      const passou = anterior ? Math.max(0, (instante - anterior) / 1000) : 0;
      anterior = instante;
      const dt = Math.min(0.05, passou);
      agora += Math.min(0.5, passou);

      let mexeu = sujo > 0;
      if (sujo > 0) sujo -= 1;
      if (viagem) {
        viagem.t += dt * ritmo;
        const x = clamp(viagem.t / viagem.dur);
        if (corredor) {
          u = lerp(viagem.de, viagem.para, comPeso(x, viagem.g, viagem.passa));
          filmar(x, dt * ritmo);
        }
        if (x >= 1) pousar();
        mexeu = true;
      } else if (!pronto && assenta !== Infinity && !guardando && saida.fase < 2) {
        assenta -= dt * ritmo;
        if (assenta <= 0) aprontar();
      } else if (seguir > 0 && pronto && !guardando) {
        seguir -= dt * ritmo; // o laço para com a aba escondida: o relógio também
        if (seguir <= 0) andar(1, true);
      }
      if (saida.fase === 1 || saida.fase === 2) mexeu = sair(dt) || mexeu;
      if (corredor) corredor.quadro(dt, u, agora, tomada); // as lâmpadas, a esteira e a poeira não param
      if (mexeu) compor();
      if (modoAte && agora >= modoAte) modo(null);
    }

    /* ---- a abertura: as lâmpadas acendem e a fita começa a tocar ---------------------- */
    async function abertura() {
      await Promise.race([Promise.resolve(api.aberto), espera(4200)]);
      await espera(240);
      if (!vivo) return;
      raiz.classList.remove('aguardando');
      corredor?.acender();
      som?.efeito?.('fita');
      modo('tocar', PLAY);
      if (assenta === Infinity) assenta = corredor ? ABERTURA : TROCA;
    }

    /* ---- a saída: a porta abriu, a câmera atravessa e a carta se fecha sozinha -------- */
    function armarSaida(direto) {
      if (guardando || saida.fase) return;
      saida.fase = 1;
      saida.t = 0;
      saida.real = 0;
      saida.piso = direto ? PISO_DIRETO : 0;
    }
    function desarmarSaida() {
      if (saida.fase !== 1) return; // depois que ela começa a atravessar, não tem volta
      saida.fase = 0;
    }
    function atravessar() {
      saida.fase = 2;
      saida.t = 0;
      pronto = false; // o "Voltar" sai; o botão de fechar continua valendo até o fim
      mostrar(avancarBt, false);
      mostrar(voltarBt, false);
      raiz.classList.add('pp-saindo');
    }
    /** Um quadro da saída; devolve true se a câmera andou. */
    function sair(dt) {
      saida.t += dt * ritmo;
      saida.real += dt;
      if (saida.fase === 1) {
        if (guardando || viagem || saida.t < (corredor ? LEITURA_FIM : LEITURA_PLANO) || saida.real < saida.piso) return false;
        if (corredor) atravessar();
        else {
          saida.fase = 3;
          guardar();
        }
        return false;
      }
      if (!corredor) { // o 3D caiu no meio da travessia: fecha como a versão plana
        saida.fase = 3;
        guardar();
        return false;
      }
      const e = clamp(saida.t / TRAVESSIA);
      const vai = Math.sin(Math.PI * e);
      tomada.avanco = TRAVESSIA_M * e * e * (1.7 - 0.7 * e); // arranca do zero e entra na luz embalada
      tomada.anda = Math.min(1, vai * 0.9 + e * 0.5);
      tomada.y = vai * 0.06;
      tomada.x = Math.sin(Math.PI * 2 * e) * (1 - e) * 0.1;
      tomada.rolo = Math.sin(Math.PI * 2 * e) * (1 - e) * 0.04;
      tomada.arfagem = vai * 0.04;
      tomada.fov = e * e * 11;
      tomada.vhs = suave(0.1, 0.8, e) * 0.9; // a fita acaba: o tracking se perde
      tomada.sentido = 1;
      tomada.luz = suave(0.3, 0.96, e);
      if (e >= 1) {
        saida.fase = 3;
        guardar();
      }
      return true;
    }

    /* ---- guardar: a luz da porta toma a tela ---------------------------------------- */
    async function guardar() {
      if (guardando || !vivo) return;
      guardando = true;
      pronto = false;
      mostrar(avancarBt, false);
      mostrar(voltarBt, false);
      // Fechou no toque, antes da travessia: a câmera entra na luz por baixo do papel.
      if (corredor && saida.fase < 2) atravessar();
      modo('parar');
      modoFixo = true;
      som?.efeito?.('fita');
      raiz.classList.remove('aguardando');
      raiz.classList.add('guardando');
      await espera(amb.reduzido ? 380 : 720);
      parado = true; // o corredor já está coberto pela luz: o laço para
      if (vivo) api.fechar?.();
    }
    botao.addEventListener('click', guardar);

    /* ---- começa -------------------------------------------------------------------------- */
    marcar();
    medir();
    quadroId = requestAnimationFrame(quadro);
    abertura().catch((erro) => console.error('[carta] a abertura da fita falhou', erro));

    return {
      destruir() {
        vivo = false;
        cancelAnimationFrame(quadroId);
        for (const fn of limpezas) {
          try {
            fn();
          } catch {
            /* segue limpando */
          }
        }
        botao.removeEventListener('click', guardar);
        avancarBt.removeEventListener('click', aoAvancar);
        voltarBt.removeEventListener('click', aoVoltar);
        document.removeEventListener('keydown', aoTeclar);
        document.removeEventListener('pointerdown', aoApontar, { capture: true });
        corredor?.destruir();
        corredor = null;
        api.fundo?.classList.remove('poppy-fundo', 'pp-plano');
        delete raiz.dataset.passo;
        delete html.dataset.passo;
        raiz.removeAttribute('data-viagem');
        html.removeAttribute('data-viagem');
        raiz.style.removeProperty('--pp-h');
        raiz.classList.remove('poppy', 'aguardando', 'pp-plano', 'pp-chegou', 'pp-direto', 'guardando', 'pp-saindo', 'pp-rew', 'pp-calmo');
        raiz.textContent = '';
      },
    };
  },
};
