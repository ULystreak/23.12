/* ============================================================================
   MENU: o céu do fim
   ============================================================================
   A última cena. O nome ficou por contrato (a cena 'menu' do diretor, a etapa
   'menu:menu', ?cena=menu, a pílula data-acao="menu-ir"), mas aqui não há mais
   menu: a folha da carta final vai embora, ele some, o contador fica pequeno
   no alto e o céu preto fica com os meteoros que se partem e com um yin-yang
   de partículas, com a cara da lua, que o dedo dela desmancha e que se refaz
   (js/mundo/yinyang.js, pedido só aqui).

   Sem WebGL o yin-yang é um SVG parado no mesmo lugar do céu, e os meteoros
   são os de CSS do fundo. No movimento reduzido tudo troca sob um véu.

   O contador vem de js/cenas/resposta.js (criarDepois). Não lê nada de
   conteudo.menu. Exporta cenaMenu(ctx, { frio }), que nunca resolve.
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

export async function cenaMenu(ctx, { frio = false } = {}) {
  const { amb, mundo, musica, estado, diretor } = ctx;
  const gsap = ctx.gsap || window.gsap;
  const calmo = !!amb.reduzido;
  // Vindo da carta final, o contador e a folha já estão na tela.
  const doFim = !frio && !!estado.depois;

  diretor.etapa('menu'); // a bolsa volta pela regra do diretor

  const veu = el('div', { class: 'menu-veu' });
  const secao = el('div', { class: 'menu', 'aria-hidden': 'true' }, veu);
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

  // O céu é o fim: a cena nunca termina, e o diretor não segue depois dela.
  await new Promise(() => {});
}
