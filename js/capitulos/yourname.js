/* ============================================================================
   CAPÍTULO 2: o filme (um voo pelo céu, do dia à noite, atrás do cordão)
   ============================================================================
   Montado dentro da folha do pergaminho com o `api` que js/pergaminho.js
   entrega: { conteudo, amb, som, rolagem, fundo, gsap, recursos, fechar(),
   progresso(), aberto }. Lê conteudo.yourname: título, subtítulo, capa, blocos
   (texto, cordao, imagem-cheia, imagem, par), os rótulos dos passos e o fecho.

   O capítulo anda como um filminho, em passos: ele não rola. Cada bloco é uma
   parada; a câmera vai sozinha, no tempo, de uma parada à seguinte, pousa, o
   texto entra e o botão "Avançar" aparece no rodapé. Um toque leva à próxima;
   o botão pequeno volta uma. Na última parada o "Avançar" some e fica o botão
   de guardar. O nó do cordão (bloco cordao sem imagem) é só passagem: a
   câmera passa por ele no mesmo trecho.

   Com WebGL e movimento livre, é um voo em 3D (yourname/voo.js) por cima do
   mar de nuvens, através dele no crepúsculo e até a noite sobre o lago. O
   HTML fica num palco do tamanho da janela e cada texto é posto na tela pela
   projeção do seu ponto no espaço; as fotos são quadros no próprio 3D. O
   cordão vermelho vai na frente e acaba no botão.

   Sem WebGL (?webgl=0) ou com movimento reduzido, o mesmo DOM vira uma parada
   por vez (classe yn-plano): céu em degradê que muda com o passo, fotos em
   <img>, o cordão na margem, e a troca é um esmaecer curto, sem viagem.

   Para os testes: data-passo (0..n-1) e data-viagem (enquanto a câmera anda)
   na raiz do capítulo e em <html>. Nada é guardado entre aberturas.
   ========================================================================== */

import { ritmoDeQuadros, el, svg, clamp, suave, lerp, espera, debounce } from '../nucleo/util.js';
import { curvas, revelarPalavras } from '../nucleo/movimento.js';
import { criarVoo } from './yourname/voo.js';

// Onde a fita vermelha fica em cada foto do par (fração da largura e da
// altura), quando o bloco não traz fioDele / fioDela.
const FIO_DELE = { x: 0.27, y: 0.86 };
const FIO_DELA = { x: 0.02, y: 0.81 };
const PRAZO_IMAGENS = 7000;
// Quanto de céu (em paradas do voo) cada tipo de bloco ocupa.
const PESO = { abre: 1, texto: 1, no: 0.7, quadro: 1.2, par: 1.4, fim: 0.8 };
// O véu atrás dos textos, pela hora do céu: dia, crepúsculo, noite.
const VEUS = [[0, [18, 44, 98]], [0.42, [44, 36, 96]], [0.6, [46, 26, 84]], [0.85, [8, 12, 34]], [1, [8, 12, 34]]];
// A viagem entre duas paradas vizinhas é uma manobra (yourname/voo.js), cada trecho
// com a sua: aqui, quanto dura cada uma (s) num trecho de uma parada de céu; trechos
// mais compridos duram um pouco mais, sempre entre VIAGEM_MIN e VIAGEM_MAX.
const MANOBRAS = { decolar: 5, curva: 4.6, no: 5.6, mergulho: 5.4, lado: 5, rasante: 4.8, cometa: 5.4, subida: 4.6, pousar: 5.6 };
// As dos trechos sem nada de especial, em rodízio (e espelhadas a cada trecho).
const LIVRES = ['curva', 'lado', 'rasante', 'subida'];
const VIAGEM_MIN = 4;
const VIAGEM_MAX = 6.5;
// Uma viagem que não é de um pouso ao vizinho (interrompida, de longe) vai direto.
const DIRETA_MIN = 2.6;
const DIRETA_MAX = 5;
// Um pulo pedido de fora (ir ao fim, voltar ao começo) não vira uma viagem
// inteira: a câmera aparece a este tanto do destino e pousa.
const PULO_DIST = 0.6;
const PULO_DUR = 1.2;
// A câmera não pousa dentro da nuvem: a névoa do pouso fica abaixo disto (0 a 1).
const NEVOA_POUSO = 0.05;
// Cada palavra de um verso se acende 34 ms depois da anterior, em 0,9 s (css/yourname.css).
const PALAVRA_MS = 34;
const ACENDER_MS = 900;
// O verso só começa a se acender com a câmera já pousando (isto antes do pouso, em
// segundos de viagem): cada palavra que se acende é uma camada com desfoque, e
// compor dezenas delas com a câmera em plena viagem é o que mais pesa no iPhone.
const ACENDER_ANTES = 0.4;
// O botão espera o texto entrar, mas não mais que isto depois de a câmera pousar.
const BOTAO_MIN_MS = 160;
const BOTAO_MAX_MS = 1600;
// A troca de parada sem voo: a que sai esmaece, a que entra aparece (ms).
const SAIR_MS = 220;
const ENTRAR_MS = 300;
// Com movimento livre (só sem WebGL) a troca é mais larga: a parada sai subindo,
// o céu desliza e a outra chega (css/yourname.css).
const SAIR_LIVRE_MS = 460;
const ENTRAR_LIVRE_MS = 760;

// A saída sozinha, na última parada: um tempo de leitura (pelo tamanho do que há
// nela) e a câmera sobe pelo crepúsculo até a luz tomar a tela; aí a carta se guarda.
const SAIDA = 4; // s: da última parada até a luz tomar a tela
const SAIDA_NO_TOQUE = 1.1; // s de relógio: quem toca em guardar não espera o voo inteiro
// O Modo Pouca Energia do iPhone prende a página em 30 quadros (~33 ms): a resolução não desce por isso.
const TETO_30 = [0.031, 0.036]; // s: a média de quem está preso em 30 quadros
const QUADRO_CURTO = 0.027; // s: quadro que chegou antes disso prova que o aparelho passa de 30
const CURTOS_TOLERADOS = 0.05; // da janela (um quadro atrasado encurta o seguinte)
const SAIDA_PISO = 1.2; // s de relógio: o mínimo de botão para quem chegou ao fim (mesmo num pulo)
const LEITURA_MIN = 2.5; // s depois de o texto acabar de entrar
const LEITURA_MAX = 9;
const LEITURA_BASE = 1.6;
const LEITURA_LETRA = 0.05; // s por letra
const LUZ_SAIDA = '#fff0e2';

const SETA = '<svg class="ui-icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.5 6.5 15 12l-5.5 5.5"/></svg>';
const SETA_VOLTA = '<svg class="ui-icone" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14.5 6.5 9 12l5.5 5.5"/></svg>';

const texto = (v) => (typeof v === 'string' ? v.trim() : '');
const meio = (v) => String(Math.round(v * 2) / 2);
// Sai devagar, cruza e pousa devagar (velocidade e aceleração nulas nas duas pontas).
const embalo = (u) => u * u * u * (u * (u * 6 - 15) + 10);
// O curso da viagem no tempo: arranca suave, embala antes do meio e pousa num
// planeio comprido (o embalo adiantado; a velocidade ainda nasce e morre em zero).
const curso = (u) => embalo(clamp(u) ** 0.8);
const CURSO_PICO = 1.9; // a maior velocidade do curso, em percursos por duração

// O que revelarPalavras montou fica só para os olhos; o leitor de tela lê a frase inteira.
function paraLeitor(p, frase) {
  p.removeAttribute('aria-label');
  p.removeAttribute('role');
  for (const filho of p.children) filho.setAttribute('aria-hidden', 'true');
  p.prepend(el('span', 'so-leitor', frase.replace(/\s+/g, ' ')));
}

// As palavras de um verso nascem apagadas e se acendem em fila quando o verso ganha `viu`.
// Nada de innerHTML: o so-leitor e a contagem de palavras dependem de textContent.
function emPalavras(p, frase) {
  const inteiro = frase.replace(/\s+/g, ' ').trim();
  const corpo = el('span', { 'aria-hidden': 'true' });
  const termos = inteiro.split(' ');
  termos.forEach((termo, i) => {
    if (i) corpo.append(' ');
    const s = el('span', 'yn-p', termo);
    s.style.setProperty('--i', String(i));
    corpo.append(s);
  });
  p.append(el('span', 'so-leitor', inteiro), corpo);
  return termos.length;
}

function ancora(v, padrao) {
  const x = Number(v?.x);
  const y = Number(v?.y);
  return { x: clamp(Number.isFinite(x) ? x : padrao.x), y: clamp(Number.isFinite(y) ? y : padrao.y) };
}

function veuDaHora(h, cor) {
  let i = 1;
  while (i < VEUS.length - 1 && h > VEUS[i][0]) i++;
  const [h0, a] = VEUS[i - 1];
  const [h1, b] = VEUS[i];
  const t = clamp((h - h0) / (h1 - h0));
  for (let j = 0; j < 3; j++) cor[j] = Math.round(lerp(a[j], b[j], t));
  return cor;
}

export const capitulo = {
  id: 'yourname',

  async montar(raiz, api) {
    const { conteudo, amb = {}, som, rolagem, fundo, recursos } = api;
    const c = conteudo?.yourname || {};
    const blocos = Array.isArray(c.blocos) ? c.blocos : [];
    const reduzido = !!amb.reduzido;
    const quer3d = !!amb.webgl && !reduzido && !document.documentElement.classList.contains('sem-webgl');

    /* ---- 1. as imagens e o three, antes de qualquer DOM, num prazo só -------- */

    const prazo = espera(PRAZO_IMAGENS).then(() => null);
    const pedir = (url, alt) => {
      const endereco = texto(url);
      if (!endereco || !recursos?.elementoImagem) return Promise.resolve(null);
      return recursos.elementoImagem(endereco, texto(alt)).catch(() => null);
    };
    const noPrazo = (pedido) => Promise.race([pedido, prazo]);
    const [T, capaImg, ...imagens] = await Promise.all([
      quer3d ? import('../../lib/three.module.min.js').catch(() => null) : null,
      noPrazo(pedir(c.capa, '')),
      ...blocos.map((b) => {
        switch (b?.tipo) {
          case 'imagem-cheia':
          case 'imagem':
          case 'cordao':
            return noPrazo(pedir(b.arquivo, b.alt));
          case 'par':
            return Promise.all([noPrazo(pedir(b.dele, b.altDele)), noPrazo(pedir(b.dela, b.altDela))]);
          default:
            return null;
        }
      }),
    ]);

    /* ---- 2. as paradas e o DOM, na ordem dos blocos ---------------------------- */

    let vivo = true;
    // O palco guarda o foco durante a viagem, quando o botão que o tinha se recolhe.
    const palco = el('div', { class: 'yn-palco', tabindex: '-1' });
    const paradas = [];
    let total = 0;
    // `el` é a peça que o voo põe na tela; `cena` é o que aparece inteiro, sem voo, naquela parada.
    const parada = (tipo, dados) => {
      const p = { tipo, a: total, b: total + PESO[tipo], ...dados };
      total = p.b;
      paradas.push(p);
      return p;
    };
    const veu = () => el('div', { class: 'yn-veu', 'aria-hidden': 'true' });
    // A foto: em 3D ela é um quadro no céu e aqui fica só o nome dela; sem voo é um <img>.
    const fotoPlana = (img) => el('div', 'yn-moldura', img);
    const fotoFalada = (img) => (img.alt ? el('span', { class: 'so-leitor', role: 'img', 'aria-label': img.alt }) : null);
    const legendaDe = (frase) => (texto(frase) ? el('figcaption', 'yn-legenda', texto(frase)) : null);

    // A abertura: capa, título e subtítulo.
    const fraseTitulo = texto(c.titulo);
    const fraseSub = texto(c.subtitulo);
    const titulo = fraseTitulo ? el('h2', 'yn-titulo') : null;
    const subtitulo = fraseSub ? el('p', 'yn-subtitulo') : null;
    const titulos = el('div', 'yn-titulos', [veu(), titulo, subtitulo]);
    const capaPlana = capaImg ? el('div', 'yn-capa yn-moldura', capaImg) : null;
    const abre = el('header', 'yn-abre', [capaPlana, titulos]);
    palco.append(abre);
    parada('abre', { el: titulos, cena: abre, capa: capaImg });

    const quadroDe = (img, legenda) => {
      const cap = legendaDe(legenda);
      const figura = el('figure', 'yn-figura', [fotoPlana(img), fotoFalada(img), cap]);
      palco.append(figura);
      parada('quadro', { el: figura, cena: figura, img, legenda: cap });
    };

    blocos.forEach((b, i) => {
      const img = imagens[i];
      switch (b?.tipo) {
        case 'texto': {
          const frase = texto(b.texto);
          if (!frase) return;
          const p = el('p', 'yn-texto');
          const palavras = emPalavras(p, frase);
          const secao = el('section', 'yn-verso', [veu(), p]);
          palco.append(secao);
          parada('texto', { el: secao, cena: secao, palavras, viuEm: 0 });
          return;
        }
        case 'cordao': {
          if (img) {
            quadroDe(img, '');
            return;
          }
          // Sem imagem, é ali que o cordão dá o nó.
          const no = el('div', { class: 'yn-no', 'aria-hidden': 'true' }, el('span', 'yn-no-laco'));
          palco.append(no);
          parada('no', { el: no });
          return;
        }
        case 'imagem-cheia':
          if (img) quadroDe(img, '');
          return;
        case 'imagem':
          // Sem arquivo, o bloco some junto com a legenda.
          if (img) quadroDe(img, b.legenda);
          return;
        case 'par': {
          const [dele, dela] = img || [];
          if (dele && dela && !paradas.some((p) => p.tipo === 'par')) {
            const capA = legendaDe(b.legendaDele);
            const capB = legendaDe(b.legendaDela);
            const fioA = ancora(b.fioDele, FIO_DELE);
            const fioB = ancora(b.fioDela, FIO_DELA);
            const fio = el('span', { class: 'yn-par-fio', 'aria-hidden': 'true' });
            // Sem voo, o fio vai da fita de uma foto à da outra (as fotos ocupam 48% cada).
            fio.style.left = `${(fioA.x * 48).toFixed(1)}%`;
            fio.style.right = `${((1 - fioB.x) * 48).toFixed(1)}%`;
            fio.style.top = `${(((fioA.y + fioB.y) / 2) * 100).toFixed(1)}%`;
            const caixaPar = el('div', 'yn-par', [
              el('figure', 'yn-par-lado yn-par-a', [fotoPlana(dele), fotoFalada(dele), capA]),
              el('figure', 'yn-par-lado yn-par-b', [fotoPlana(dela), fotoFalada(dela), capB]),
              fio,
            ]);
            palco.append(caixaPar);
            parada('par', { el: caixaPar, cena: caixaPar, dele, dela, capA, capB, fioA, fioB });
          } else {
            if (dele) quadroDe(dele, b.legendaDele);
            if (dela) quadroDe(dela, b.legendaDela);
          }
          return;
        }
        default:
      }
    });

    // O botão de guardar só vale na última parada: até lá fica desabilitado.
    const fraseFechar = texto(c.fechar);
    const botao = el('button', { type: 'button', class: 'yn-fechar', disabled: true, dataset: { acao: 'fechar-capitulo' } });
    if (fraseFechar) {
      botao.append(el('span', 'yn-fechar-texto', fraseFechar));
    } else {
      // Sem texto, o fecho é só o fio; o nome fica para o leitor de tela.
      botao.classList.add('so-fio');
      botao.setAttribute('aria-label', texto(c.rotuloFechar) || 'Guardar no bolso');
    }
    botao.append(el('span', { class: 'yn-fechar-fio', 'aria-hidden': 'true' }));
    const fim = el('footer', 'yn-fim', botao);
    palco.append(fim);
    parada('fim', { el: fim, cena: fim });

    // Os passos: avançar (no meio do rodapé) e voltar (pequeno, à esquerda dele).
    const fraseAvancar = texto(c.passos?.avancar) || 'Avançar';
    const fraseVoltar = texto(c.passos?.voltar) || 'Voltar';
    const btAvancar = el('button', {
      type: 'button', class: 'ui-pilula yn-avancar', disabled: true, 'aria-hidden': 'true', dataset: { acao: 'avancar-capitulo' },
    }, [el('span', 'yn-avancar-texto', fraseAvancar), svg(SETA)]);
    const btVoltar = el('button', {
      type: 'button', class: 'ui-redondo yn-voltar', disabled: true, 'aria-hidden': 'true', 'aria-label': fraseVoltar, title: fraseVoltar,
      dataset: { acao: 'voltar-capitulo' },
    }, svg(SETA_VOLTA));
    const barra = el('nav', { class: 'yn-passos', 'aria-label': texto(c.passos?.rotulo) || 'Passos do capítulo' }, [btVoltar, btAvancar]);
    palco.append(barra);

    /* ---- 3. o voo, se der ------------------------------------------------------- */

    const S = total;
    const s0 = 0.3 * PESO.abre;
    const sFim = S - 0.3;
    const paradaPar = paradas.find((p) => p.tipo === 'par');
    const paradaNo = paradas.find((p) => p.tipo === 'no');
    let voo = null;
    if (T) {
      try {
        voo = criarVoo(T, {
          fundo, amb, S, sFim,
          sDiv: paradaPar ? paradaPar.a : 0.68 * S,
          sNo: paradaNo ? (paradaNo.a + paradaNo.b) / 2 : null,
        });
      } catch (erro) {
        console.warn('[carta] o céu 3D não abriu; ficam as paradas sem voo', erro);
        fundo.querySelector('.yn-tela')?.remove();
        voo = null;
      }
    }
    const modo = voo ? 'yn-3d' : 'yn-plano';
    raiz.classList.add('yn', modo);
    fundo.classList.add('yn-fundo', `${modo}-fundo`);

    // Os pousos: onde a câmera para. O nó é passagem; as fotos e o par são paradas.
    // Em cada um ela pousa quando a peça chega à distância de leitura (o `sh` da
    // âncora, em voo.js); no par, um pouco depois, com as duas fotos já juntas.
    // A peça segue a câmera, no mesmo enquadramento, até o `so` da âncora: se o pouso
    // cairia dentro do mar de nuvens (tudo branco), ele vai um pouco adiante, até a
    // câmera sair da nuvem, e a travessia fica no meio da viagem.
    const pousos = paradas.filter((p) => p.tipo !== 'no');
    const ULTIMO = pousos.length - 1;
    for (const p of pousos) {
      const leitura = p.a + 0.3 * (p.b - p.a);
      p.s = p.tipo === 'abre' ? s0 : p.tipo === 'fim' ? sFim : p.tipo === 'par' ? leitura + 0.5 : leitura;
      if (!voo || p.tipo === 'abre' || p.tipo === 'fim') continue;
      const limite = p.b - 0.12 - 0.06;
      let melhor = p.s;
      for (let s = p.s; s <= limite && voo.nevoaEm(melhor) > NEVOA_POUSO; s += 0.02) {
        if (voo.nevoaEm(s) < voo.nevoaEm(melhor)) melhor = s;
      }
      p.s = melhor;
    }
    // Os trechos: de cada pouso ao seguinte, a manobra que a câmera faz. Passar pelo nó,
    // atravessar o mar de nuvens, ver o cometa se dividir e chegar ao botão têm a sua;
    // os outros se revezam. A volta refaz o mesmo desenho, ao contrário.
    const trechos = [];
    if (voo) {
      let livre = 0;
      for (let i = 0; i < ULTIMO; i++) {
        const de = pousos[i];
        const para = pousos[i + 1];
        let estilo;
        let nublado = false;
        for (let s = de.s; s <= para.s; s += 0.05) nublado = nublado || voo.nevoaEm(s) > 0.5;
        if (paradaNo && paradaNo.a >= de.a && paradaNo.a < para.a) estilo = 'no';
        else if (i === 0) estilo = 'decolar';
        else if (para.tipo === 'fim') estilo = 'pousar';
        else if (para.tipo === 'par') estilo = 'cometa';
        else if (nublado) estilo = 'mergulho';
        else estilo = LIVRES[livre++ % LIVRES.length];
        const dist = para.s - de.s;
        trechos.push({
          estilo, sA: de.s, sB: para.s, sinal: i % 2 ? -1 : 1,
          dur: clamp(MANOBRAS[estilo] + (dist - 1) * 1.3, VIAGEM_MIN, VIAGEM_MAX),
        });
      }
    }
    // O véu atrás do texto (e o vidro dos botões) tem a cor funda do céu na hora
    // daquele pouso. É posto uma vez, aqui: durante a viagem nada repinta o véu.
    pousos.forEach((p, i) => {
      const hora = voo ? voo.horaEm(p.s) : ULTIMO > 0 ? i / ULTIMO : 0;
      p.veu = veuDaHora(hora, [0, 0, 0]).join(', ');
      p.cena.style.setProperty('--yn-veu', p.veu);
    });
    // Sem voo, o nó aparece no cordão da margem a partir da parada que vem depois dele.
    const nos = paradas.filter((p) => p.tipo === 'no').map((p) => ({ el: p.el, apos: pousos.filter((q) => q.a < p.a).length }));

    const nevoa = el('div', { class: 'yn-nevoa', 'aria-hidden': 'true' });
    const fita = el('div', { class: 'yn-fita', 'aria-hidden': 'true' });
    const itens = []; // o HTML que o voo põe na tela
    if (voo) {
      // As fotos viram quadros no céu; os <img> não entram no DOM.
      for (const m of palco.querySelectorAll('.yn-moldura')) m.remove();
      fundo.append(nevoa);
      raiz.append(palco);
      for (const p of paradas) {
        switch (p.tipo) {
          case 'abre': {
            const anc = voo.ancorar({ a: p.a, b: p.b, fy: p.capa ? -0.2 : 0 });
            itens.push({ el: p.el, anc, kMin: 0.8 });
            if (p.capa) voo.figura(p.capa, voo.ancorar({ a: p.a, b: p.b, fy: 0.2 }), { fw: 0.82, fh: 0.34 });
            break;
          }
          case 'texto':
            itens.push({ el: p.el, anc: voo.ancorar({ a: p.a, b: p.b, fy: 0.03 }), kMin: 0.8, verso: p });
            break;
          case 'quadro': {
            const anc = voo.ancorar({ a: p.a, b: p.b, fy: 0.05 });
            const f = voo.figura(p.img, anc, { fw: 0.9, fh: 0.56 });
            if (p.legenda) itens.push({ el: p.legenda, anc, ponto: f.base, kMin: 0.8, topo: true });
            break;
          }
          case 'par': {
            const anc = voo.ancorar({ a: p.a, b: p.b, fy: 0.05 });
            const par = voo.par(p.dele, p.dela, anc, p.fioA, p.fioB);
            if (p.capA) itens.push({ el: p.capA, anc, ponto: par.baseA, kMin: 0.8, topo: true });
            if (p.capB) itens.push({ el: p.capB, anc, ponto: par.baseB, kMin: 0.8, topo: true });
            break;
          }
          case 'fim':
            itens.push({ el: p.el, anc: voo.fimAnc, kMin: 1, fim: true });
            break;
          default:
        }
      }
      for (const item of itens) item.el.classList.add('yn-anc');
    } else {
      fundo.append(
        el('div', { class: 'yn-ceu2d', 'aria-hidden': 'true' }, [el('span', 'yn-cometa2d'), el('span', 'yn-cometa2d yn-cometa2d-b')]),
        el('div', { class: 'yn-estrelas2d', 'aria-hidden': 'true' }),
      );
      for (const p of pousos) p.cena.classList.add('yn-cena');
      palco.append(fita);
      raiz.append(palco);
    }

    /* ---- 4. título e subtítulo florescem já --------------------------------------- */

    const entradas = [];
    if (titulo) {
      entradas.push(revelarPalavras(titulo, fraseTitulo, {
        duracao: 2, intervalo: 0.17, atraso: reduzido ? 0.4 : 1.1, subida: '0.3em', curva: curvas.yourname.florescer,
      }));
    }
    if (subtitulo) {
      entradas.push(revelarPalavras(subtitulo, fraseSub, {
        duracao: 1.8, intervalo: 0.09, atraso: reduzido ? 0.8 : 1.9, subida: '0.25em', curva: curvas.yourname.florescer,
      }));
      paraLeitor(subtitulo, fraseSub);
    }

    // O verso que acabou de se acender (a última palavra subiu) não se acende de novo
    // se a folha sumir e voltar.
    palco.addEventListener('animationend', (e) => {
      if (e.animationName !== 'yn-sobe' || e.target.nextElementSibling) return;
      e.target.closest?.('.yn-verso')?.classList.add('yn-aceso');
    });

    /* ---- 5. os passos: quem leva a câmera é o tempo, e ela espera o toque ------------- */

    const caixa = rolagem?.el || raiz;
    const rapido = clamp(Number(amb.rapido) || 1, 0.1, 60);
    let passo = 0;
    let viagem = null; // a câmera indo de `de` a `para` (em s); sem voo, a troca esmaecendo
    let abriu = false; // a folha acabou de desenrolar
    let titulosProntos = false;
    let textoEntrou = true; // o texto da parada em que ela está acabou de entrar
    let pronto = false; // o botão de guardar vale
    let fechando = false;
    let peloTeclado = false; // o último gesto dela foi no teclado
    let timerBotoes = 0;
    let timerTroca = 0;
    let cenaAtual = null;
    let veuDaBarra = '';
    // A saída sozinha. fase 0: nada; 1: lendo a última parada; 2: voando para a luz.
    const saida = { fase: 0, t: 0, vel: 1 };
    let timerSaida = 0;
    let saidaEm = 0; // quando (performance.now) o timerSaida dispara
    let saidaResto = -1; // ms que faltavam quando a aba se escondeu (-1: nada guardado)
    let timerFim = 0;
    let fechou = false;
    let luzPosta = '';

    const P = { x: 0, y: 0, dist: 1 };
    let id = 0;
    let ultimoT = 0;
    let relogio = 0;
    let sCam = s0;
    let sPosto = -1;
    let W = 1;
    let H = 1;
    let ultimaNevoa = -1;
    let kAntes = 0;
    let chegou = false;
    const lento = { soma: 0, n: 0, vezes: 0, curtos: 0 };

    // O estado, para os testes e para o CSS: na raiz do capítulo e em <html>.
    function marcar() {
      const lugares = raiz.isConnected ? [raiz, document.documentElement] : [raiz];
      for (const lugar of lugares) {
        lugar.dataset.passo = String(passo);
        lugar.toggleAttribute('data-viagem', !!viagem);
      }
    }

    const esconder = (b) => {
      if (b.disabled) return;
      b.disabled = true;
      b.setAttribute('aria-hidden', 'true');
    };
    const mostrar = (b) => {
      if (!b.disabled) return;
      b.disabled = false;
      b.removeAttribute('aria-hidden');
    };

    // A câmera vai sair (ou a folha vai fechar): os botões somem e nada mais vale toque.
    function recolher() {
      clearTimeout(timerBotoes);
      desarmarSaida();
      textoEntrou = false;
      const foco = document.activeElement;
      if (foco === btAvancar || foco === btVoltar || foco === botao) palco.focus({ preventScroll: true });
      esconder(btAvancar);
      esconder(btVoltar);
      if (pronto) {
        pronto = false;
        botao.disabled = true;
        fim.classList.remove('yn-pronto');
      }
    }

    // O vidro dos botões toma a cor funda do céu daquela hora (a mesma do véu dos textos).
    function pintarBarra() {
      const cor = pousos[passo].veu;
      if (cor === veuDaBarra) return;
      veuDaBarra = cor;
      barra.style.setProperty('--yn-veu', cor);
    }

    // A câmera pousou e o texto entrou: os botões aparecem. O foco só vai ao botão
    // se ela está no teclado e o foco já estava no capítulo; no toque, nada muda.
    function oferecer() {
      if (!vivo || !abriu || !textoEntrou || viagem || fechando) return;
      if (passo === 0 && !titulosProntos) return;
      pintarBarra();
      const levarFoco = peloTeclado && caixa.contains(document.activeElement);
      if (passo > 0) mostrar(btVoltar);
      if (passo < ULTIMO) {
        mostrar(btAvancar);
        if (levarFoco) btAvancar.focus({ preventScroll: true });
      } else if (levarFoco && !botao.disabled) {
        botao.focus({ preventScroll: true });
      }
    }

    // Quanto falta (ms, tempo de verdade: o CSS não acelera com ?rapido) para o texto acabar de entrar.
    function esperaDoTexto(p) {
      if (p.tipo !== 'texto' || p.el.classList.contains('yn-aceso')) return BOTAO_MIN_MS;
      if (reduzido) return 500;
      const agora = performance.now();
      const fimDoTexto = (p.viuEm || agora) + (p.palavras - 1) * PALAVRA_MS + ACENDER_MS;
      return clamp(fimDoTexto - agora, BOTAO_MIN_MS, BOTAO_MAX_MS);
    }

    function pousar() {
      viagem = null;
      marcar();
      // O botão de guardar vale no instante em que ela chega à última parada.
      if (passo === ULTIMO && !pronto && !fechando) {
        pronto = true;
        botao.disabled = false;
        fim.classList.add('yn-pronto');
      }
      if (passo === ULTIMO) armarSaida();
      clearTimeout(timerBotoes);
      timerBotoes = setTimeout(() => {
        textoEntrou = true;
        oferecer();
      }, esperaDoTexto(pousos[passo]));
    }

    // Sem voo: o céu, o cordão da margem e o fio de progresso, pelo passo.
    function acertarPlano() {
      const p = ULTIMO > 0 ? passo / ULTIMO : 0;
      fundo.style.setProperty('--yn-p', p.toFixed(4));
      fundo.style.setProperty('--yn-n', suave((p - 0.6) / 0.3).toFixed(3));
      palco.classList.toggle('yn-andou', passo > 0);
      palco.classList.toggle('yn-no-fim', passo === ULTIMO);
      for (const no of nos) no.el.classList.toggle('yn-atado', passo >= no.apos);
      api.progresso?.(p);
    }

    function acenderCena() {
      const p = pousos[passo];
      cenaAtual = p.cena;
      cenaAtual.classList.add('yn-atual');
      if (p.tipo === 'texto' && !p.viuEm) {
        p.viuEm = performance.now();
        p.el.classList.add('viu');
      }
      acertarPlano();
      fundo.classList.remove('yn-trocando');
    }

    // Sem voo não há viagem: a parada que sai esmaece, o céu muda e a outra aparece.
    function trocarCena(imediato) {
      clearTimeout(timerTroca);
      // As que ficaram para trás saem por cima; as que vêm, esperam embaixo.
      pousos.forEach((p, i) => p.cena.classList.toggle('yn-passou', i < passo));
      cenaAtual?.classList.remove('yn-atual');
      cenaAtual = null;
      if (imediato) {
        acenderCena();
        pousar();
        return;
      }
      viagem = { troca: true };
      fundo.classList.add('yn-trocando');
      marcar();
      timerTroca = setTimeout(() => {
        acenderCena();
        timerTroca = setTimeout(pousar, reduzido ? ENTRAR_MS : ENTRAR_LIVRE_MS);
      }, reduzido ? SAIR_MS : SAIR_LIVRE_MS);
    }

    /** Leva à parada `destino`. `imediato`: sem viagem. `curto`: de longe, aparece perto e pousa. */
    function partir(destino, { imediato = false, curto = false } = {}) {
      if (!vivo || fechando || saida.fase >= 2) return;
      const i = clamp(Math.round(Number(destino) || 0), 0, ULTIMO);
      if (i === passo && !viagem) return;
      const antes = passo;
      recolher();
      passo = i;
      if (!voo) {
        trocarCena(imediato);
        return;
      }
      const para = pousos[i].s;
      const dist = Math.abs(para - sCam);
      if (imediato || dist < 0.002) {
        sCam = para;
        pousar();
        return;
      }
      // De um pouso ao vizinho, a manobra do trecho (na volta, ao contrário).
      const tr = Math.abs(i - antes) === 1 && Math.abs(sCam - pousos[antes].s) < 0.002 ? trechos[Math.min(i, antes)] : null;
      if (curto && dist > PULO_DIST) {
        viagem = { de: para - Math.sign(para - sCam) * PULO_DIST, para, t: 0, dur: PULO_DUR };
      } else if (tr) {
        viagem = { de: sCam, para, t: 0, dur: tr.dur };
      } else {
        viagem = { de: sCam, para, t: 0, dur: clamp(DIRETA_MIN + dist * 1.2, DIRETA_MIN, DIRETA_MAX) };
      }
      // O que o voo lê a cada quadro: onde ela está no trecho (q), o sentido e a velocidade.
      viagem.rota = {
        estilo: tr && !(curto && dist > PULO_DIST) ? tr.estilo : null,
        sA: tr ? tr.sA : Math.min(viagem.de, para), sB: tr ? tr.sB : Math.max(viagem.de, para),
        sinal: tr ? tr.sinal : 1, lado: para < viagem.de ? -1 : 1, q: 0, u: 0, vel: 0,
      };
      marcar();
    }

    // Um toque leva à parada vizinha. Durante a viagem (ou antes de o botão aparecer) não vale, e não fica na fila.
    function andar(lado) {
      const bt = lado > 0 ? btAvancar : btVoltar;
      if (!vivo || !abriu || viagem || fechando || bt.disabled) return;
      som?.efeito?.('toque');
      partir(passo + lado);
    }

    // Só escreve no DOM o que mudou; a peça só é camada (yn-perto) enquanto aparece.
    function colocar(item) {
      const { anc } = item;
      const alfa = item.fim ? clamp(anc.alfa * 1.4) : anc.alfa;
      if (alfa < 0.004) {
        if (item.alfa !== 0) {
          item.alfa = 0;
          item.ativo = false;
          item.posto = '';
          item.opaco = '0';
          item.el.style.opacity = '0';
          item.el.style.transform = '';
          item.el.classList.remove('yn-ativo', 'yn-perto');
        }
        return;
      }
      if (!item.alfa) item.el.classList.add('yn-perto');
      item.alfa = alfa;
      voo.projetar(item.ponto || anc.mundo, P);
      const k = clamp(anc.d / P.dist, item.kMin, 1);
      const y = item.fim ? clamp(P.y, H * 0.3, H - 28) : P.y;
      const prende = item.fim ? '-50%, -100%' : item.topo ? '-50%, 0' : '-50%, -50%';
      // Em viagem a câmera deita nas curvas, e a peça gira na tela com o céu.
      const giro = viagem ? voo.giro(anc) : 0;
      const gira = Math.abs(giro) > 0.002 ? ` rotate(${(-giro).toFixed(3)}rad)` : '';
      const posto = `translate3d(${meio(P.x)}px, ${meio(y)}px, 0) translate(${prende})${gira} scale(${k.toFixed(3)})`;
      if (posto !== item.posto) {
        item.posto = posto;
        item.el.style.transform = posto;
      }
      const opaco = alfa.toFixed(3);
      if (opaco !== item.opaco) {
        item.opaco = opaco;
        item.el.style.opacity = opaco;
      }
      const ativo = alfa > 0.6;
      if (ativo !== item.ativo) {
        item.ativo = ativo;
        item.el.classList.toggle('yn-ativo', ativo);
      }
      // As palavras se acendem com a câmera pousando (ou já parada), não em plena viagem.
      if (item.verso && !item.verso.viuEm && alfa > 0.2 && (!viagem || viagem.dur - viagem.t <= ACENDER_ANTES)) {
        item.verso.viuEm = performance.now();
        item.el.classList.add('viu');
      }
    }

    // Um quadro do voo. Parada, a câmera só balança (a deriva, as nuvens e as estrelas
    // são do céu, no canvas): o HTML não é tocado e nenhum layout é lido.
    const desenhar = ritmoDeQuadros();
    const ler = ritmoDeQuadros(30, 2);
    function laco(agora) {
      if (!vivo) return;
      id = requestAnimationFrame(laco);
      const emLeitura = amb.rasterCPU && !viagem && !saida.fase;
      if (!(emLeitura ? ler : desenhar)(agora)) return;
      const dt = ultimoT ? Math.min(0.1, (agora - ultimoT) / 1000) : 0.016;
      ultimoT = agora;
      relogio += dt;

      let rota = null;
      if (viagem) {
        viagem.t += dt * rapido;
        if (viagem.t >= viagem.dur) {
          sCam = viagem.para;
          pousar();
        } else {
          const u = viagem.t / viagem.dur;
          const e = curso(u);
          sCam = lerp(viagem.de, viagem.para, e);
          rota = viagem.rota;
          rota.u = u;
          rota.q = rota.lado > 0 ? e : 1 - e;
          rota.vel = Math.min(1, (curso(u + 0.01) - curso(u - 0.01)) / (0.02 * CURSO_PICO));
        }
      }

      // Perto do botão a deriva assenta: o cordão acaba exatamente onde ele está.
      // A saída: o tempo dela corre aqui; o desenho é do voo (voo.js).
      let sai = 0;
      if (saida.fase === 2) {
        saida.t = Math.min(SAIDA, saida.t + dt * saida.vel);
        sai = saida.t / SAIDA;
      }

      const e = voo.passo(sCam, relogio, 1 - suave((sCam - (sFim - 0.7)) / 0.6), rota, sai);

      if (sai > 0) {
        // No fim, a luz toma a tela inteira (a mesma camada da névoa, sem filtro).
        const luz = suave((sai - 0.64) / 0.36).toFixed(3);
        if (luz !== luzPosta) {
          luzPosta = luz;
          nevoa.style.opacity = luz;
        }
        if (sai >= 1 && !fechou) {
          if (fechando) concluir();
          else guardar();
        }
      }

      if (sCam !== sPosto) {
        sPosto = sCam;
        for (const item of itens) colocar(item);
        if (Math.abs(e.nevoa - ultimaNevoa) > 0.004) {
          ultimaNevoa = e.nevoa;
          nevoa.style.opacity = (e.nevoa * 0.94).toFixed(3);
          nevoa.style.backgroundColor = e.corNevoa;
        }
        if (kAntes < 1 && e.k >= 1 && e.k - kAntes < 0.25) som?.efeito?.('brilho');
        kAntes = e.k;
        const agoraChegou = sCam > sFim - 0.1;
        if (agoraChegou !== chegou) {
          chegou = agoraChegou;
          fim.classList.toggle('yn-chegou', chegou);
        }
        // O fio de progresso da folha anda com a câmera, da primeira à última parada.
        api.progresso?.(clamp((sCam - s0) / (sFim - s0)));
      }

      // Quadros pesados por um bom tempo: a tela perde resolução (até duas vezes).
      if (relogio > 3 && lento.vezes < 2) {
        lento.soma += dt;
        lento.n += 1;
        if (dt < QUADRO_CURTO) lento.curtos += 1;
        if (lento.n >= 90) {
          const media = lento.soma / lento.n;
          // Preso em 30 quadros (Modo Pouca Energia do iPhone): ~33 ms e quase nenhum quadro
          // curto. Baixar a resolução não daria fluidez, só tiraria nitidez: o vigia para.
          const preso30 = media > TETO_30[0] && media < TETO_30[1] && lento.curtos <= lento.n * CURTOS_TOLERADOS;
          if (preso30) lento.vezes = 2;
          else if (media > 0.0215 && voo.baixar()) lento.vezes += 1;
          lento.soma = 0;
          lento.n = 0;
          lento.curtos = 0;
        }
      }
    }

    // A folha não rola: o palco tem a altura da janela. Só aqui (ao montar e ao mudar de tamanho) se lê layout.
    function medir() {
      H = rolagem?.el?.clientHeight || innerHeight;
      W = raiz.clientWidth || innerWidth;
      raiz.style.setProperty('--yn-vh', `${H}px`);
      if (voo) {
        voo.redimensionar(fundo.clientWidth || W, fundo.clientHeight || H);
        sPosto = -1;
      }
    }

    medir();
    marcar();
    api.progresso?.(0);
    if (voo) {
      // Os shaders são compilados já, atrás da folha fechada; as fotos sobem para a
      // placa depois de ela abrir, uma a uma. Nada disso fica para o meio da viagem.
      try {
        voo.aquecer();
      } catch (erro) {
        console.warn('[carta] o céu não aqueceu; compila quando aparecer', erro);
      }
      id = requestAnimationFrame(laco);
    } else {
      acenderCena();
    }

    // O primeiro "Avançar" espera a folha abrir e o título acabar de florescer.
    Promise.race([Promise.all(entradas), espera(7000)]).then(() => {
      titulosProntos = true;
      oferecer();
    });
    Promise.resolve(api.aberto).then((ok) => {
      if (!vivo || ok === false) return;
      abriu = true;
      voo?.adiantar();
      oferecer();
    });

    btAvancar.addEventListener('click', () => andar(1));
    btVoltar.addEventListener('click', () => andar(-1));

    // Teclado: seta direita, Espaço ou Enter avançam (fora de outro botão); seta esquerda volta.
    const aoTeclar = (e) => {
      peloTeclado = true;
      if (!vivo || !abriu || fechando || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const alvo = e.target;
      if (!(alvo instanceof Element)) return;
      if (alvo !== document.body && alvo !== document.documentElement && !caixa.contains(alvo)) return;
      // Com a bolsa ou a voz abertas por cima, as teclas são delas.
      if (document.querySelector('#inventario[data-aberto], #voz[data-aberto]')) return;
      if (alvo.closest('input, textarea, select, [contenteditable]')) return;
      const emBotao = !!alvo.closest('button, a[href], [role="button"]');
      const ativa = e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar';
      let lado = 0;
      if (e.key === 'ArrowRight') lado = 1;
      else if (e.key === 'ArrowLeft') lado = -1;
      else if (ativa && !emBotao) lado = 1;
      // Tecla presa não atravessa o capítulo, nem pelo botão que tem o foco.
      if (e.repeat) {
        if (lado || (ativa && palco.contains(alvo))) e.preventDefault();
        return;
      }
      if (!lado) return;
      e.preventDefault();
      andar(lado);
    };
    const aoApontar = () => {
      peloTeclado = false;
    };
    document.addEventListener('keydown', aoTeclar);
    document.addEventListener('visibilitychange', aoVisibilidade);
    document.addEventListener('pointerdown', aoApontar, { passive: true });

    // Quem pede "vá até o fim" ou "volte ao começo" à folha (os testes, a releitura) fala com os passos.
    const pararIr = rolagem?.aoIrPara?.((fracao, { imediato = false } = {}) => {
      if (fracao >= 0.999) partir(ULTIMO, { imediato, curto: true });
      else if (fracao <= 0.001) partir(0, { imediato, curto: true });
    });

    let tamanho = `${W}x${H}`;
    const remedir = debounce(() => {
      if (!vivo) return;
      const agora = `${raiz.clientWidth}x${rolagem?.el?.clientHeight || innerHeight}`;
      if (agora === tamanho) return;
      medir();
      tamanho = `${W}x${H}`;
    }, 160);
    let observador = null;
    if (typeof ResizeObserver === 'function') {
      observador = new ResizeObserver(() => remedir());
      if (rolagem?.el) observador.observe(rolagem.el);
      observador.observe(raiz);
    } else {
      addEventListener('resize', remedir);
    }

    /* ---- a saída: lê, voa para a luz e a carta se guarda sozinha --------------------- */

    // Quanto esperar na última parada (ms): o texto acabar de se acender (tempo de
    // verdade) mais a leitura, pelo tamanho do que há nela; nunca menos que o piso.
    function armarSaida() {
      if (fechando || saida.fase >= 2) return;
      clearTimeout(timerSaida);
      const p = pousos[ULTIMO];
      let acender = 0;
      let letras = fraseFechar.length;
      if (p.tipo === 'texto') {
        letras = (p.el.textContent || '').length / 2; // a frase está duas vezes: a falada e a acesa
        if (!p.el.classList.contains('yn-aceso')) {
          const agora = performance.now();
          acender = reduzido ? 500 : Math.max(0, (p.viuEm || agora) + (p.palavras - 1) * PALAVRA_MS + ACENDER_MS - agora);
        }
      }
      const leitura = clamp(LEITURA_BASE + letras * LEITURA_LETRA, LEITURA_MIN, LEITURA_MAX);
      saida.fase = 1;
      armarTimerSaida(Math.max(SAIDA_PISO * 1000, acender + (leitura * 1000) / rapido));
    }
    function armarTimerSaida(ms) {
      clearTimeout(timerSaida);
      saidaResto = -1;
      // Armado já escondido: guarda tudo para quando a aba voltar.
      if (document.hidden) {
        saidaResto = ms;
        return;
      }
      saidaEm = performance.now() + ms;
      timerSaida = setTimeout(sairSozinha, ms);
    }
    // Aba oculta (troca de app): o relógio da leitura para, como o resto da carta, e
    // volta com o que faltava; a saída não acontece escondida.
    function aoVisibilidade() {
      if (!vivo || saida.fase !== 1) return;
      if (document.hidden) {
        if (saidaResto >= 0) return;
        clearTimeout(timerSaida);
        saidaResto = Math.max(0, saidaEm - performance.now());
      } else if (saidaResto >= 0) {
        armarTimerSaida(saidaResto);
      }
    }
    // Voltar durante a leitura cancela; depois que o voo começa, não tem volta.
    function desarmarSaida() {
      clearTimeout(timerSaida);
      saidaResto = -1;
      if (saida.fase === 1) saida.fase = 0;
    }
    function sairSozinha() {
      if (!vivo || fechando || saida.fase !== 1 || passo !== ULTIMO || viagem) return;
      // A folha ainda abrindo, ou a bolsa ou a voz por cima: espera mais um pouco.
      if (!abriu || document.querySelector('#inventario[data-aberto], #voz[data-aberto]')) {
        armarTimerSaida(500);
        return;
      }
      if (voo) {
        som?.efeito?.('brilho');
        decolar();
      } else {
        guardar();
      }
    }
    // O voo de saída começa: o "Voltar" some, o botão de guardar se apaga (e ainda vale).
    function decolar() {
      saida.fase = 2;
      saida.t = 0;
      saida.vel = rapido;
      clearTimeout(timerBotoes);
      if (document.activeElement === btVoltar) palco.focus({ preventScroll: true });
      esconder(btAvancar);
      esconder(btVoltar);
      nevoa.style.backgroundColor = LUZ_SAIDA;
      // O fio engrossa e acende, o texto do botão se recolhe.
      raiz.classList.add('yn-fechando', 'yn-saindo');
    }
    function concluir() {
      if (fechou || !vivo) return;
      fechou = true;
      clearTimeout(timerFim);
      api.fechar?.();
    }
    // Guardar a carta: pelo toque no botão ou no fim da saída sozinha. Uma vez só.
    function guardar() {
      if (!vivo || fechando) return;
      fechando = true;
      clearTimeout(timerBotoes);
      clearTimeout(timerSaida);
      esconder(btAvancar);
      esconder(btVoltar);
      botao.disabled = true;
      raiz.classList.add('yn-fechando');
      if (!voo) {
        // Sem voo, a noite se fecha.
        fundo.classList.add('yn-fundo-fechando');
        timerFim = setTimeout(concluir, reduzido ? 500 : 1100);
        return;
      }
      if (saida.fase < 2) decolar();
      if (saida.t >= SAIDA) {
        concluir();
        return;
      }
      // No toque, o voo que falta cabe em pouco mais de um segundo. Quem fecha é o
      // laço, ao fim dele; o timer é a reserva (aba parada, quadros travados).
      const resta = Math.min(SAIDA_NO_TOQUE, (SAIDA - saida.t) / saida.vel);
      saida.vel = (SAIDA - saida.t) / resta;
      timerFim = setTimeout(concluir, resta * 1000 + 500);
    }
    botao.addEventListener('click', () => {
      if (botao.disabled || !vivo || fechando) return;
      som?.efeito?.('toque');
      guardar();
    });

    return {
      destruir() {
        if (!vivo) return;
        vivo = false;
        cancelAnimationFrame(id);
        clearTimeout(timerBotoes);
        clearTimeout(timerTroca);
        clearTimeout(timerSaida);
        clearTimeout(timerFim);
        pararIr?.();
        document.removeEventListener('keydown', aoTeclar);
        document.removeEventListener('visibilitychange', aoVisibilidade);
        document.removeEventListener('pointerdown', aoApontar);
        remedir.cancelar();
        observador?.disconnect();
        removeEventListener('resize', remedir);
        const gsap = api.gsap || window.gsap;
        gsap?.killTweensOf?.(raiz.querySelectorAll('.palavra'));
        voo?.destruir();
        // Um capítulo atrasado (a folha já é de outro) não apaga o estado do outro em <html>.
        const lugares = raiz.isConnected ? [raiz, document.documentElement] : [raiz];
        for (const lugar of lugares) {
          delete lugar.dataset.passo;
          lugar.removeAttribute('data-viagem');
        }
        raiz.classList.remove('yn', 'yn-3d', 'yn-plano', 'yn-fechando', 'yn-saindo');
        raiz.style.removeProperty('--yn-vh');
        raiz.style.removeProperty('--yn-veu');
        fundo.classList.remove('yn-fundo', 'yn-3d-fundo', 'yn-plano-fundo', 'yn-fundo-fechando', 'yn-trocando');
        fundo.style.removeProperty('--yn-p');
        fundo.style.removeProperty('--yn-n');
        raiz.textContent = '';
        fundo.textContent = '';
      },
    };
  },
};
