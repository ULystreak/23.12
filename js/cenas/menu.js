/* ============================================================================
   MENU: o céu do fim
   ============================================================================
   A última cena. O nome ficou por contrato (a cena 'menu' do diretor, a etapa
   'menu:menu', ?cena=menu, a pílula data-acao="menu-ir"), mas aqui não há mais
   menu: a folha da carta final vai embora, ele some, o título fica
   no alto e o céu preto fica com os meteoros que se partem e com um yin-yang
   de partículas, com a cara da lua, que o dedo dela desmancha e que se refaz
   (js/mundo/yinyang.js, pedido só aqui).

   Sem WebGL o yin-yang é um SVG parado no mesmo lugar do céu, e os meteoros
   são os de CSS do fundo. No movimento reduzido tudo troca sob um véu.

   O contador vem de js/cenas/resposta.js (criarDepois). As capas vêm de
   conteudo.menu.livros. Exporta cenaMenu(ctx, { frio }), que nunca resolve.
   ========================================================================== */

import { el, svg, espera } from '../nucleo/util.js';
import { comoPromise, ocultarPalavras } from '../nucleo/movimento.js';
import { criarDepois } from './resposta.js';

// A versão sem WebGL: a metade clara (com o olho da escura furado), o olho
// claro e o aro, nas cores da lua. viewBox de 120 com o disco
// de raio 50: css/menu.css conta com essa folga para o brilho.
const YIN_YANG = `<svg class="menu-yinyang" viewBox="-60 -60 120 120" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="lua-relevo" cx="32%" cy="26%" r="77%">
      <stop stop-color="#eff9ff" stop-opacity=".28"/>
      <stop offset=".52" stop-color="#507ac3" stop-opacity=".08"/>
      <stop offset=".92" stop-color="#061131" stop-opacity=".46"/>
      <stop offset="1" stop-color="#afdfff" stop-opacity=".45"/>
    </radialGradient>
  </defs>
  <g>
    <circle class="menu-yy-fria" r="50"/>
    <path class="menu-yy-clara" fill-rule="evenodd" d="M0-50A50 50 0 0 0 0 50A25 25 0 0 1 0 0A25 25 0 0 0 0-50ZM8-25A8 8 0 1 0-8-25A8 8 0 1 0 8-25Z"/>
    <circle class="menu-yy-clara" cy="25" r="8"/>
  </g>
  <circle r="50" fill="url(#lua-relevo)"/>
  <circle class="menu-yy-aro" r="50"/>
</svg>`;

function abrirMisterio(botao, imagem, calmo) {
  const gsap = window.gsap;
  const origem = (botao.querySelector('.livro-arte') || botao).getBoundingClientRect();
  const fechar = el('button', { class: 'misterio-fechar', 'aria-label': 'Fechar livro', texto: '×' });
  const pagina = lado => el('div', 'misterio-pagina misterio-' + lado);
  const esquerda = pagina('esquerda');
  const direita = pagina('direita');
  const capa = el('div', 'misterio-capa', [
    el('img', { src: imagem, alt: '', draggable: 'false' }), esquerda,
  ]);
  const folhas = [0, 1, 2].map(() => el('div', 'misterio-folha'));
  const volume = el('div', 'misterio-volume', [direita, ...folhas, capa]);
  const palco = el('div', 'misterio-palco', volume);
  const dialogo = el('dialog', { class: 'misterio', 'aria-label': 'Livro misterioso' }, [palco, fechar]);
  document.body.append(dialogo);
  dialogo.showModal();
  botao.classList.add('livro-ausente');
  const caixa = volume.getBoundingClientRect();
  const dx = origem.left + origem.width/2 - caixa.left;
  const dy = origem.top + origem.height/2 - caixa.top - caixa.height/2;
  const voltar = () => {
    botao.classList.remove('livro-ausente');
    dialogo.close();
    dialogo.remove();
    animacao.kill();
  };
  const animacao = gsap.timeline({ onReverseComplete: voltar });
  // A capa muda de face quando fica de perfil, inclusive ao fechar.
  gsap.set(capa, { z: 5, rotationY: 0 });
  folhas.forEach((folha, i) => gsap.set(folha, { z: i + 1, rotationY: 0 }));
  const dur = calmo ? .22 : .86;
  animacao.fromTo(dialogo, { '--sombra': 0 }, { '--sombra': .88, duration: dur }, 0)
    .from(fechar, { opacity: 0, duration: .2 }, 0)
    .fromTo(volume, {
      xPercent: -50, x: dx, y: dy, scale: origem.width/caixa.width, rotationX: 0,
    }, {
      x: 0, y: 0, scale: calmo ? 1 : 1.16, rotationX: calmo ? 0 : -5,
      duration: dur, ease: 'power3.inOut',
    }, 0)
    .to(volume, { xPercent: 0, scale: 1, rotationX: 0, duration: dur, ease: 'power2.inOut' }, dur)
    .to(capa, { z: 0, rotationY: -180, duration: dur, ease: 'power2.inOut' }, dur)
    .set(capa.querySelector('img'), { visibility: 'hidden' }, dur*1.5)
    .set(capa, { zIndex: 1 }, dur*1.5)
    .set(folhas, { zIndex: 2 }, dur*1.5)
    .to(folhas.slice().reverse(), {
      z: 0, rotationY: -180, duration: dur*.85, stagger: dur*.09, ease: 'power2.inOut',
    }, dur*1.17)
    .from(direita, { filter: 'brightness(.48)', duration: dur, ease: 'power2.out' }, dur*1.25);
  animacao.set(folhas, { visibility: 'hidden' }, dur*2.2);
  const sair = () => {
    if (animacao.time() === 0) voltar();
    else animacao.timeScale(1.65).reverse();
  };
  fechar.onclick = sair;
  dialogo.oncancel = e => { e.preventDefault(); sair(); };
  dialogo.onclick = e => { if (e.target === palco || e.target === dialogo) sair(); };
}

function montarLivros(secao, livros, calmo, mundo) {
  if (!livros?.length) return;
  const foto = el('img', { alt: '' });
  const visor = el('dialog', { class: 'livro-visor', 'aria-label': 'Capa ampliada' }, [
    foto, el('button', { type: 'button', 'aria-label': 'Fechar', texto: '×' }),
  ]);
  visor.addEventListener('click', () => visor.close());
  secao.append(visor);
  const lados = ['esquerda', 'direita', 'centro'].map((lado) => {
    const grupo = el('div', 'livros livros-' + lado);
    secao.append(grupo);
    return grupo;
  });
  livros.forEach((livro, i) => {
    const { imagem, foco, alt, titulo, fita, citacao } = livro;
    const misterio = livro.tema === 'misterio';
    const capa = el('img', { alt: '', draggable: 'false', style: { objectPosition: foco || 'center' } });
    const volume = el('span', 'livro-volume', [
      el('span', 'livro-verso'), el('span', 'livro-folhas'), el('span', 'livro-lombo'),
      el('span', 'livro-topo'), el('span', 'livro-capa', capa),
    ]);
    const botao = el('button', {
      class: misterio ? 'livro livro-preto' : 'livro', type: 'button', 'aria-label': misterio ? 'Abrir livro misterioso' : 'Ampliar capa — ' + (titulo || alt), 'aria-haspopup': 'dialog',
      onclick() {
        if (misterio) return abrirMisterio(botao, imagem, calmo);
        foto.src = capa.currentSrc || capa.src;
        foto.alt = alt;
        visor.showModal();
      },
    }, volume);
    if (livro.tema === 'yourname') {
      const fio = svg('<svg viewBox="0 0 150 22" aria-hidden="true"><path d="M1 13C30 0 48 22 75 11S95 1 89 8S65 20 71 9S83 25 149 5"/><path d="M1 15C30 2 48 24 75 13S95 3 89 10S65 22 71 11S83 27 149 7"/></svg>');
      volume.append(el('span', 'livro-yourname', [titulo, fio]));
    } else if (livro.tema === 'charlotte') {
      const orbita = svg('<svg viewBox="0 0 50 46" aria-hidden="true"><path d="M2 15Q48 -14 44 9Q42 21 26 34" fill="none" stroke="currentColor" stroke-width="1.6"/><path fill="currentColor" d="M26 21L27 32L36 25L28 34L39 35L28 36L34 44L27 38L26 46L25 37L16 43L23 36L13 35L24 34L17 26L25 32Z"/></svg>');
      botao.append(el('span', 'livro-charlotte', [titulo, orbita]));
      capa.style.transformOrigin = foco;
      capa.style.transform = 'scale(' + livro.zoom + ')';
    } else if (titulo) {
      const trevo = svg(`<svg viewBox="-24 -24 48 48" aria-hidden="true">
        ${[0,72,144,216,288].map(g => `<path transform="rotate(${g})" d="M0 0 C-2 -6 -15 -14 -8 -20 Q-4 -23 0 -18 Q4 -23 8 -20 C15 -14 2 -6 0 0Z"/>`).join('')}
      </svg>`);
      botao.append(el('span', 'livro-titulo', [trevo, titulo]));
    }
    if (fita) botao.style.setProperty('--fita-livro', fita);
    const conjunto = el('div', 'livro-conjunto', botao);
    if (citacao) {
      const frase = el('blockquote', { class: 'livro-citacao', id: 'citacao-' + i, texto: '“' + citacao + '”' });
      botao.setAttribute('aria-describedby', frase.id);
      conjunto.append(frase);
    }
    conjunto.style.order = i;
    capa.onload = async () => {
      lados[misterio ? 2 : i % 2].append(conjunto);
      if (!mundo.ok) return;
      try {
        const { criarLivro } = await import('../mundo/livro.js?v=livros-3');
        criarLivro(mundo, botao, capa, i, calmo, livro);
      } catch (erro) {
        console.warn('[carta] usando a capa leve', erro);
      }
    };
    if (livro.imagemLeve) {
      capa.onerror = () => {
        capa.onerror = null;
        capa.src = imagem;
      };
    }
    capa.src = livro.imagemLeve || imagem;
  });
}
export async function cenaMenu(ctx, { frio = false } = {}) {
  const { amb, mundo, musica, estado, diretor } = ctx;
  const gsap = ctx.gsap || window.gsap;
  const calmo = !!amb.reduzido;
  // Vindo da carta final, o contador e a folha já estão na tela.
  const doFim = !frio && !!estado.depois;

  diretor.etapa('menu'); // a bolsa volta pela regra do diretor

  const veu = el('div', { class: 'menu-veu' });
  const secao = el('div', { class: 'menu' }, veu);
  gsap.set(veu, { autoAlpha: 0 });

  function descartarFim() {
    const { folha, pararFolha } = estado;
    estado.folha = null;
    estado.pararFolha = null;
    estado.ele = null;
    try {
      pararFolha?.();
      folha?.dispose?.();
    } catch {
      /* ignora */
    }
    mundo?.alameda?.afastar?.(0);
    mundo?.petalas?.definirFoco?.(3);
  }

  // A folha sobe pelo alto e ele some; fica o céu.
  async function sairDoFim() {
    mundo?.nitidezMaxima?.(false);
    const ele = estado.ele;
    const figura = document.querySelector('.ele-leve');
    // Sem a folha, a frase final ficou nas frases do palco: ela sai também.
    // Cada frase, e não o #frases: o recipiente do palco não pode ficar escondido.
    for (const p of document.getElementById('frases')?.children ?? []) ocultarPalavras(p);
    if (calmo) {
      await comoPromise(gsap.to(veu, { autoAlpha: 1, duration: 0.5, ease: 'none' }));
      ele?.dispose?.();
      figura?.remove();
      descartarFim();
      return;
    }
    Promise.resolve(ele?.sair?.(1.6)).catch(() => {});
    if (figura) gsap.to(figura, { opacity: 0, duration: 1.6, ease: 'none', onComplete: () => figura.remove() });
    const folha = estado.folha;
    // ≈2,7 s; o prazo só garante que nada fica preso.
    if (folha?.irEmbora) await Promise.race([Promise.resolve(folha.irEmbora()).catch(() => {}), espera(4500)]);
    descartarFim();
  }

  let depois = estado.depois;
  let saida = Promise.resolve();
  if (doFim) {
    Promise.resolve(depois.limparFim?.()).catch(() => {});
    saida = sairDoFim().catch((erro) => console.error('[carta] a saída do fim', erro));
  } else {
    try {
      mundo?.petalas?.definirDensidade?.(1);
    } catch {
      /* sem pétalas */
    }
    // Uma folha da carta final que tenha ficado (recarga, recuperação) sai aqui.
    descartarFim();
    depois = criarDepois(ctx);
    depois.noAlto();
    estado.depois = depois;
  }
  const palco = document.getElementById('palco');
  if (depois.raiz?.parentNode === palco) palco.insertBefore(secao, depois.raiz);
  else palco.append(secao);
  musica?.mostrarMini?.();
  ctx.voz?.liberar?.(); // a fita vai para a bolsa
  mundo?.meteoros?.chuva?.();
  // O fundo fica preto: a alameda apaga enquanto a folha sobe (sem WebGL, é o CSS).
  mundo?.apagarAlameda?.(!doFim ? 0 : calmo ? 0.5 : 2.6);

  /* ---- o yin-yang -------------------------------------------------------------- */
  // No calmo ele nasce com o véu fechado; senão, enquanto a folha ainda sobe.
  if (calmo) await saida;
  else if (doFim) await espera(1200);
  let lua = null;
  if (mundo?.ok) {
    try {
      const { criarYinYang } = await import('../mundo/yinyang.js');
      lua = criarYinYang(mundo, amb);
      // Sair de verdade solta a GPU; a volta do cache do Safari não passa por aqui.
      window.addEventListener('pagehide', (e) => {
        if (!e.persisted) lua.descartar();
      });
    } catch (erro) {
      console.error('[carta] o yin-yang não nasceu', erro);
    }
  }
  if (!lua) {
    const desenho = svg(YIN_YANG);
    secao.append(desenho);
    gsap.fromTo(desenho, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1.2, ease: 'none' });
  }
  if (calmo && doFim) gsap.to(veu, { autoAlpha: 0, duration: 0.5, ease: 'none' });

  const titulo = ctx.conteudo.menu?.tituloCeu;
  if (titulo) {
    const cabecalho = el('h1', 'menu-memorias', titulo);
    secao.append(cabecalho);
    gsap.from(cabecalho, { opacity: 0, duration: calmo ? .4 : 1.2 });
  }
  montarLivros(secao, ctx.conteudo.menu?.livros, calmo, mundo);

  // O céu é o fim: a cena nunca termina, e o diretor não segue depois dela.
  await new Promise(() => {});
}
