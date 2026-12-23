/* ============================================================================
   MENU: o céu do fim
   ============================================================================
   A última cena. O botão do céu reabre as partes da viagem sem passar pela
   senha. A folha da carta final vai embora, ele some, o título fica
   no alto e o céu preto fica com os meteoros que se partem e com um yin-yang
   de partículas, com a cara da lua, que o dedo dela desmancha e que se refaz
   (js/mundo/yinyang.js, pedido só aqui).

   Sem WebGL o yin-yang é um SVG parado no mesmo lugar do céu, e os meteoros
   são os de CSS do fundo. No movimento reduzido tudo troca sob um véu.

   O contador vem de js/cenas/resposta.js (criarDepois). As capas vêm de
   conteudo.menu.livros. Exporta cenaMenu(ctx, { frio }), que nunca resolve.
   ========================================================================== */

import { el, svg, espera, linksDaViagem } from '../nucleo/util.js';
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

const setaVoltar = () => svg('<svg class="ui-icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>');

function montarMenuDaViagem(secao, ctx) {
  if (!ctx.conteudo.menu?.partes) return;
  const abrir = el('button', {
    type: 'button', class: 'ui-pilula menu-revisitar', 'aria-haspopup': 'dialog',
    dataset: { acao: 'revisitar', tom: 'fio' },
  }, [
    svg('<svg class="ui-icone" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/></svg>'),
    'Ir para o menu',
  ]);
  const titulo = el('h2', { id: 'viagem-titulo', tabindex: '-1' }, 'Nossa viagem');
  const partes = el('nav', { 'aria-label': 'Capítulos' });
  const voltar = el('button', { type: 'button', class: 'viagem-voltar' }, [setaVoltar(), 'Voltar aos livros']);
  const dialogo = el('dialog', { class: 'menu-viagem', 'aria-labelledby': titulo.id },
    el('div', { class: 'ui-folha viagem-conteudo', dataset: { tom: 'noite' } }, [titulo, partes, voltar]));
  abrir.onclick = () => {
    // A música pode ter mudado desde a última abertura.
    partes.replaceChildren(...linksDaViagem(ctx));
    dialogo.showModal();
    dialogo.scrollTop = 0;
    titulo.focus({ preventScroll: true });
  };
  voltar.onclick = () => dialogo.close();
  dialogo.onclick = e => {
    if (e.target === dialogo || e.target.closest('a')) dialogo.close();
  };
  dialogo.onclose = () => abrir.focus({ preventScroll: true });
  secao.append(abrir, dialogo);
}

function abrirMisterio(botao, livro, calmo, som, ampliar) {
  const gsap = window.gsap;
  const origem = (botao.querySelector('.livro-arte') || botao).getBoundingClientRect();
  const fechar = el('button', {
    type: 'button', class: 'misterio-fechar ui-pilula', 'aria-label': 'Voltar aos livros',
  }, [setaVoltar(), 'Voltar']);
  const videos = livro.videos?.filter(v => v.arquivo) || [];
  const pagina = el('div', { class: 'misterio-pagina', 'aria-live': 'polite' });
  const capa = el('img', { class: 'misterio-capa', src: livro.imagem, alt: '', draggable: 'false' });
  const folha = el('div', { class: 'misterio-folha', 'aria-hidden': 'true' });
  const volume = el('div', 'misterio-volume', [pagina, folha, capa]);
  const palco = el('div', 'misterio-palco', volume);
  const dialogo = el('dialog', { class: 'misterio', 'aria-label': 'Livro misterioso' }, [palco, fechar]);
  document.body.append(dialogo);
  dialogo.showModal();
  botao.classList.add('livro-ausente');
  const caixa = volume.getBoundingClientRect();
  const dx = origem.left + origem.width/2 - caixa.left;
  const dy = origem.top + origem.height/2 - caixa.top - caixa.height/2;
  let indice = 0;
  let video = null;
  let virando = true;
  let saindo = false;
  let retomar = false;
  let movimento;
  const dur = calmo ? .15 : .68;

  function pararVideo() {
    if (!video) return;
    video.onplay = video.onerror = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    video = null;
  }

  function montar(i) {
    pararVideo();
    indice = i;
    const anterior = el('button', { type: 'button', texto: '‹ Anterior', onclick: () => virar(-1) });
    const proxima = el('button', { type: 'button', texto: i ? 'Próxima ›' : 'Virar a página ›', onclick: () => virar(1) });
    const numero = el('span', { class: 'misterio-numero', texto: i + ' / ' + videos.length });
    const rodape = el('div', 'misterio-rodape');
    pagina.replaceChildren();
    if (!i) {
      const fio = svg('<svg viewBox="0 0 200 40" aria-hidden="true"><path d="M1 23Q34 13 67 24T109 16C115 1 95 0 100 16C93 1 80 10 91 21Q99 31 125 22T199 23" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>');
      pagina.append(el('div', 'misterio-carta', [
        el('small', { texto: '23 · 12 · 2026' }), fio,
        el('p', { texto: livro.dedicatoria }), el('span', { texto: '♥' }),
      ]));
      if (videos.length) rodape.append(proxima);
    } else {
      const item = videos[i - 1];
      const titulo = item.titulo || 'Vídeo ' + i;
      video = el('video', { controls: true, playsinline: true, preload: 'metadata', 'aria-label': titulo });
      const quadro = el('div', 'misterio-video', video);
      video.onplay = () => {
        if (som.estado.tocando) {
          retomar = true;
          som.pausar();
        }
      };
      video.onerror = () => {
        quadro.replaceChildren(el('button', { texto: 'Tentar de novo', onclick: () => montar(i) }),
          el('a', { href: item.arquivo, download: '', texto: 'Baixar vídeo' }));
      };
      video.src = item.arquivo;
      pagina.append(el('h2', { texto: titulo }));
      if (item.desenho) {
        const desenho = el('button', {
          type: 'button', class: 'misterio-desenho', 'aria-label': 'Ampliar desenho',
          onclick() {
            video.pause();
            ampliar(item.desenho, item.descricao);
          },
        }, [
          el('img', { src: item.desenho, alt: item.descricao }),
          el('span', { texto: 'Ampliar desenho' }),
        ]);
        pagina.append(el('div', 'misterio-dupla', [quadro, desenho]));
      } else pagina.append(quadro);
      rodape.append(anterior, numero);
      if (i < videos.length) rodape.append(proxima);
    }
    pagina.append(rodape);
  }

  function pronto() {
    virando = false;
    pagina.inert = false;
    if (indice) video?.focus({ preventScroll: true });
    else pagina.querySelector('button')?.focus({ preventScroll: true });
  }

  function virar(sentido) {
    const destino = indice + sentido;
    if (virando || saindo || destino < 0 || destino > videos.length) return;
    virando = true;
    pagina.inert = true;
    video?.pause();
    som.efeito('papel');
    movimento = gsap.timeline({ onComplete: pronto });
    if (calmo) {
      movimento.to(pagina, { opacity: 0, duration: dur }).call(() => montar(destino))
        .to(pagina, { opacity: 1, duration: dur });
      return;
    }
    // O texto e o vídeo giram com o papel. Troca o conteúdo com a folha de perfil.
    const avanca = sentido > 0;
    const perfil = { rotationY: -90, skewY: -4, filter: 'brightness(.66)' };
    const plana = { rotationY: 0, skewY: 0, filter: 'brightness(1)' };
    movimento.set(folha, { autoAlpha: 1, zIndex: avanca ? 0 : 2, ...plana })
      .set(pagina, { zIndex: 1 })
      .to(avanca ? pagina : folha, { ...perfil, duration: .38, ease: 'power2.in' })
      .call(() => montar(destino))
      .set(folha, avanca ? { zIndex: 2, ...perfil } : { zIndex: 0, ...plana })
      .set(pagina, avanca ? plana : perfil)
      .to(folha, { rotationY: avanca ? -175 : 0, autoAlpha: 0, duration: .38, ease: 'power2.out' })
      .to(pagina, { ...plana, duration: .38, ease: 'power2.out' }, '<')
      .set(pagina, { clearProps: 'transform,filter,zIndex' });
  }

  montar(0);
  pagina.inert = true;
  movimento = gsap.timeline({ onComplete: pronto })
    .fromTo(dialogo, { '--sombra': 0 }, { '--sombra': .91, duration: dur }, 0)
    .from(volume, { x: calmo ? 0 : dx, y: calmo ? 0 : dy, scale: calmo ? 1 : origem.width / caixa.width,
      opacity: 0, duration: dur, ease: 'power3.inOut' }, 0)
    .to(capa, { rotationY: calmo ? 0 : -170, duration: dur, ease: 'power2.inOut' })
    .to(capa, { autoAlpha: 0, duration: dur * .45 }, dur * 1.55);

  function sair() {
    if (saindo) return;
    saindo = true;
    movimento.kill();
    pararVideo();
    pagina.inert = true;
    if (retomar) som.retomar();
    gsap.timeline({ onComplete() {
      botao.classList.remove('livro-ausente');
      dialogo.close();
      dialogo.remove();
      botao.focus({ preventScroll: true });
    } })
      .set(folha, { autoAlpha: 0 })
      .to(capa, { rotationY: 0, autoAlpha: 1, duration: dur * .6 })
      .to(volume, { x: calmo ? 0 : dx, y: calmo ? 0 : dy, scale: calmo ? 1 : origem.width / caixa.width,
        opacity: 0, duration: dur * .6 })
      .to(dialogo, { '--sombra': 0, duration: dur * .6 }, '<');
  }
  fechar.onclick = sair;
  dialogo.oncancel = e => { e.preventDefault(); sair(); };
  dialogo.onclick = e => { if (e.target === palco || e.target === dialogo) sair(); };
  dialogo.onkeydown = e => {
    if (e.target === video || e.repeat) return;
    if (e.key === 'ArrowRight') virar(1);
    if (e.key === 'ArrowLeft') virar(-1);
  };
  let inicio;
  volume.addEventListener('touchstart', e => {
    inicio = e.touches.length === 1 && !e.target.closest('video,button,a') ? e.touches[0] : null;
  }, { passive: true });
  volume.addEventListener('touchend', e => {
    if (!inicio) return;
    const x = e.changedTouches[0].clientX - inicio.clientX;
    const y = e.changedTouches[0].clientY - inicio.clientY;
    if (Math.abs(x) > Math.max(50, Math.abs(y) * 1.5)) virar(x < 0 ? 1 : -1);
    inicio = null;
  }, { passive: true });
}

function montarLivros(secao, livros, calmo, mundo, som) {
  if (!livros?.length) return;
  const foto = el('img', { alt: '' });
  const texto = el('div', 'livro-mensagem');
  const leitura = el('div', 'livro-leitura', [foto, texto]);
  const fechar = el('button', { type: 'button', 'aria-label': 'Fechar', texto: '×' });
  const visor = el('dialog', { class: 'livro-visor', 'aria-label': 'Capa ampliada' }, [
    leitura, fechar,
  ]);
  visor.addEventListener('click', e => {
    if (texto.hidden || e.target === fechar || e.target === visor) visor.close();
  });
  function ampliar(src, alt, livro) {
    const mensagem = livro?.mensagem;
    texto.hidden = !mensagem;
    texto.replaceChildren(...(mensagem ? mensagem.split('\n\n').map(t => el('p', { texto: t })) : []));
    visor.classList.toggle('com-mensagem', !!mensagem);
    visor.setAttribute('aria-label', mensagem ? livro.titulo || alt : 'Capa ampliada');
    leitura.tabIndex = mensagem ? 0 : -1;
    foto.src = src;
    foto.alt = alt || '';
    visor.showModal();
    leitura.scrollTop = 0;
  }
  secao.append(visor);
  const lados = ['esquerda', 'direita', 'centro'].map((lado) => {
    const grupo = el('div', 'livros livros-' + lado);
    secao.append(grupo);
    return grupo;
  });
  livros.forEach((livro, i) => {
    const { imagem, foco, alt, titulo, fita } = livro;
    const misterio = livro.tema === 'misterio';
    const capa = el('img', { alt: '', draggable: 'false', style: { objectPosition: foco || 'center' } });
    const volume = el('span', 'livro-volume', [
      el('span', 'livro-verso'), el('span', 'livro-folhas'), el('span', 'livro-lombo'),
      el('span', 'livro-topo'), el('span', 'livro-capa', capa),
    ]);
    if (misterio) {
      const fumaca = el('span', { class: 'livro-fumaca', 'aria-hidden': 'true' });
      // Seis ondas de cada lado, já em fases diferentes ao aparecer o livro.
      for (let n = 0; n < 12; n++) {
        fumaca.append(el('i', { style: { animationDelay: `-${n * .53}s` } }));
      }
      volume.prepend(fumaca);
    }
    const botao = el('button', {
      class: misterio ? 'livro livro-preto' : 'livro', type: 'button', 'aria-label': misterio ? 'Abrir livro misterioso' : 'Ampliar capa — ' + (titulo || alt), 'aria-haspopup': 'dialog',
      onclick() {
        if (misterio) return abrirMisterio(botao, livro, calmo, som, ampliar);
        ampliar(capa.currentSrc || capa.src, alt, livro);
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
  montarLivros(secao, ctx.conteudo.menu?.livros, calmo, mundo, ctx.som);
  montarMenuDaViagem(secao, ctx);

  // O céu é o fim: a cena nunca termina, e o diretor não segue depois dela.
  await new Promise(() => {});
}
