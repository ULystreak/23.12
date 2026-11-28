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
   ver); só a esteira sem etiquetas é passagem: a câmera cruza direto.
   Sem WebGL (?webgl=0, html.sem-webgl) ou com movimento reduzido, a classe
   `pp-plano` mostra uma parada de cada vez, em 2D, com os mesmos botões: a
   troca é um fade curto, sem viagem.
   Estado para fora: data-passo (0 … n-1) e data-viagem (enquanto a câmera
   anda), na raiz e em <html>. api.progresso(p) leva o fio da folha;
   rolagem.aoIrPara() faz o capítulo pular para a primeira ou a última parada.
   Classes de estado postas aqui: aguardando, pp-plano, foco, pp-chegou,
   pp-direto, guardando (raiz); visivel (rótulo do OSD e botões dos passos).
   ========================================================================== */

import { carregarImagem, clamp, el, espera, lerp, svg } from '../nucleo/util.js';
import { criarCorredor, D, DF, OLHO } from './poppy/corredor.js';

const PRAZO_IMAGENS = 7000;
const VIAGEM_PERTO = 1.8; // s: de uma parada à vizinha
const VIAGEM_LONGE = 2.6; // s: o teto, quando o trecho cruza uma passagem
const TROCA = 0.26; // s: na versão plana não há viagem, só um fade curto
const ASSENTA = 0.22; // s: entre a câmera pousar e os botões aparecerem
const ABERTURA = 1.05; // s: a placa do título cai antes do primeiro "Avançar"
const PLAY = 3600; // ms que o PLAY fica na tela depois de pousar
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

/** O andar da câmera num trecho: sai devagar, anda e pousa devagar (0 … 1). */
const macio = (x) => x * x * x * (x * (x * 6 - 15) + 10);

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
      paradas.push({ tipo, el: no, desvio: 0, olhar: 0, oy: 0, ox: 0, ...extra, attrs: undefined });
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
    let focoEm = null; // quem recebe o foco quando os botões voltam
    let porPonteiro = !!amb.toque; // o último gesto foi toque ou mouse: o foco não é mexido
    let u = uIni; // onde a câmera está (0 … n-1, fracionário)
    let sujo = 2; // quadros em que o HTML ainda precisa ser reposicionado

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
        if (p.so2d || r > 0.96 || r < -0.2) {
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
        if (p.visto !== true) p.el.classList.remove('pp-longe');
        p.visto = true;
        corredor.projetar(p.ancora.x, p.ancora.y, p.ancora.z, tela);
        const escala = Math.min(1.14, DF / Math.max(0.5, tela.prof));
        // Depois do foco o suporte é recolhido para o teto.
        const some = i === n - 1 ? 0 : suave(0.03, 0.17, -r);
        const y = tela.y - some * alturaTela * 0.9;
        const opaco = Math.min(1 - some, 1 - suave(0.5, 0.95, r));
        const gira = clamp(r, 0, 1) * (i % 2 ? 2.5 : -2.5);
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
        const luz = (suave(uFim - 0.5, uFim, u) * 0.2).toFixed(3);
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
      botao.disabled = !ultimo || guardando;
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
    function andar(sentido) {
      if (!vivo || guardando || viagem || !pronto) return;
      const alvo = passo + sentido;
      if (alvo < 0 || alvo > N - 1) return;
      som?.efeito?.('toque');
      recolher();
      const trecho = Math.abs(pontos[alvo] - pontos[passo]);
      passo = alvo;
      viagem = {
        de: u,
        para: pontos[alvo],
        t: 0,
        dur: corredor ? clamp(VIAGEM_PERTO + (trecho - 1) * 0.8, VIAGEM_PERTO, VIAGEM_LONGE) : TROCA,
      };
      raiz.classList.remove('pp-direto');
      emViagem(true);
      modo(sentido > 0 ? 'avancar' : 'voltar');
      if (!corredor) {
        u = viagem.para;
        trocarPlano();
      }
    }

    function pousar() {
      u = viagem.para;
      viagem = null;
      marcar();
      emViagem(false);
      assenta = paradas[pontos[passo]].assenta || ASSENTA;
      modo('tocar', PLAY);
      sujo = 2; // o quadro seguinte ainda acerta o último milímetro
    }

    /** Sem viagem: a câmera já aparece na parada k (quem pede é a folha, por irPara). */
    function pular(k, imediato) {
      if (!vivo || guardando) return;
      const alvo = clamp(Math.round(k), 0, N - 1);
      if (alvo === passo && !viagem) {
        if (imediato && !pronto) aprontar();
        return;
      }
      recolher();
      const cortou = !!viagem; // o pulo interrompeu uma viagem: o FF/REW não fica preso na tela
      viagem = null;
      passo = alvo;
      u = pontos[alvo];
      marcar();
      emViagem(false);
      if (cortou) modo('tocar', PLAY);
      raiz.classList.toggle('pp-direto', !!imediato);
      if (corredor) corredor.quadro(0, u, agora); // dt 0: o salto não vira vento nas lâmpadas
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

    function quadro(instante) {
      quadroId = requestAnimationFrame(quadro);
      if (parado || !vivo) return;
      const passou = anterior ? Math.max(0, (instante - anterior) / 1000) : 0;
      anterior = instante;
      const dt = Math.min(0.05, passou);
      agora += Math.min(0.5, passou);

      let mexeu = sujo > 0;
      if (sujo > 0) sujo -= 1;
      if (viagem) {
        viagem.t += dt * ritmo;
        const x = clamp(viagem.t / viagem.dur);
        if (corredor) u = lerp(viagem.de, viagem.para, macio(x));
        if (x >= 1) pousar();
        mexeu = true;
      } else if (!pronto && assenta !== Infinity) {
        assenta -= dt * ritmo;
        if (assenta <= 0) aprontar();
      }
      if (corredor) corredor.quadro(dt, u, agora); // as lâmpadas, a esteira e a poeira não param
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

    /* ---- guardar: a luz da porta toma a tela ---------------------------------------- */
    async function guardar() {
      if (guardando || !vivo) return;
      guardando = true;
      recolher();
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
        raiz.classList.remove('poppy', 'aguardando', 'pp-plano', 'pp-chegou', 'pp-direto', 'guardando');
        raiz.textContent = '';
      },
    };
  },
};
