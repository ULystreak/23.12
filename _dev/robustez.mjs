/* ============================================================================
   ROBUSTEZ: o que não pode quebrar de jeito nenhum
   ============================================================================
   Toques repetidos, giro do aparelho, aba oculta, perda de WebGL, parâmetros
   estranhos, recursos faltando, teclado, áudio, capítulo que não carrega,
   content.js vazio, qualidade adaptativa, bolsa e o céu do fim (caso menu). Roda no
   navegador de verdade (lib.mjs) e confere o histórico de etapas, os erros de
   console, o canvas e os estados do DOM.

   Uso: node _dev/robustez.mjs            (todos os casos, na ordem)
        node _dev/robustez.mjs spam resize (só os pedidos)
   Casos: spam, resize, aba, contexto, params, faltando, teclado, audio,
   quebra, vazio, qualidade, bolsa, menu.

   Termina com "ROBUSTEZ OK" (código 0) ou com a lista de FALHAs (código 1).
   Capturas em output/robustez/. As pausas do teste são em tempo real; o
   ?rapido= acelera só a carta (a GSAP e o espera() dela). Os tempos fixos não
   seguem eventos: numa máquina lenta, repita antes de concluir que quebrou.
   O "spam celular" é o caso instável conhecido (o robô reabre cartas mais
   rápido do que fecha): investigue antes de publicar.
   ========================================================================== */

import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import {
  abrir, RAIZ, lerConteudo, temEncontro, temCartas, temContador, senhaDoConteudo, etapasDoFinal,
} from './lib.mjs';

const CONTEUDO = lerConteudo();
const SENHA = senhaDoConteudo(CONTEUDO);
// "Há senha" segue o diretor (só senha.codigo); a mestra é só a que o teste digita.
const HA_SENHA = typeof CONTEUDO.senha?.codigo === 'string' && CONTEUDO.senha.codigo.trim() !== '';
const ESPERADO = roteiroDe(CONTEUDO);
const ATE_FIM = ESPERADO.slice(0, ESPERADO.indexOf('final:fim') + 1);
const PASTA = path.join(RAIZ, 'output', 'robustez');

const falhas = [];
const pausa = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const perto = (v, alvo, folga) => typeof v === 'number' && Math.abs(v - alvo) <= folga;
const arred = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

/* ---- apoios ----------------------------------------------------------------- */

function roteiroDe(c) {
  const r = [];
  const com = (cena, etapas) => r.push(...etapas.map((e) => `${cena}:${e}`));
  if (typeof c.senha?.codigo === 'string' && c.senha.codigo.trim()) com('senha', ['senha', 'senha-certa', 'convite']);
  com('musica', ['musica', 'entrando']);
  com('inicio', ['frases', 'caminhada', 'carta-chegando', 'carta-espera', 'carta-abrindo', 'papel']);
  com('poppy', ['desenrolando', 'lendo', 'enrolando', 'guardando']);
  com('carta2', ['caminhada', 'carta-chegando', 'carta-espera', 'carta-abrindo', 'papel']);
  com('yourname', ['desenrolando', 'lendo', 'enrolando', 'guardando']);
  com('mao', ['olha', 'mao-espera', 'correndo']);
  if (temCartas(c)) com('cartas', ['pousando', 'escolhendo', 'assistindo', 'escolhendo', 'seguindo']);
  if (temEncontro(c)) com('encontro', ['chegando', 'planos', 'maos', 'carta']);
  com('final', etapasDoFinal(c));
  com('menu', ['menu']);
  return r;
}

/** O pedaço do roteiro a partir de um passo (inclusive). */
function trecho(roteiro, de) {
  const i = roteiro.indexOf(de);
  return i < 0 ? [] : roteiro.slice(i);
}

function ok(cond, msg) {
  if (cond) console.log(`  ok    ${msg}`);
  else {
    falhas.push(msg);
    console.log(`  FALHA ${msg}`);
  }
  return !!cond;
}

function igual(lista, esperado) {
  if (lista.length === esperado.length && lista.every((x, i) => x === esperado[i])) return '';
  const i = esperado.findIndex((x, k) => lista[k] !== x);
  const k = i < 0 ? esperado.length : i;
  return ` (no passo ${k + 1}: esperava ${esperado[k] ?? 'o fim'}, veio ${lista[k] ?? 'nada'})`;
}

function semErro(s, rotulo, filtro = () => true) {
  const erros = s.erros.filter(filtro);
  const amostra = erros.slice(0, 4).map((e) => `${e.tipo}: ${e.texto}`).join(' | ');
  return ok(erros.length === 0, `${rotulo}: sem erro de console${erros.length ? ` (${erros.length}: ${amostra})` : ''}`);
}

/** "cena:etapa" do histórico. Cada carta do chão aberta gera um par assistindo → escolhendo: só o primeiro conta. */
async function historico(s) {
  const h = await s.page.evaluate(() => (window.__carta?.historico || []).map((p) => `${p.cena}:${p.etapa}`));
  const lista = [];
  let viuPar = false;
  for (let i = 0; i < h.length; i++) {
    if (h[i] === 'cartas:assistindo' && h[i + 1] === 'cartas:escolhendo') {
      if (viuPar) {
        i += 1;
        continue;
      }
      viuPar = true;
    }
    lista.push(h[i]);
  }
  return lista;
}

async function foto(s, nome) {
  await mkdir(PASTA, { recursive: true });
  await s.page.screenshot({ path: path.join(PASTA, `${nome}.png`), scale: 'css' }).catch(() => {});
}

// Repete uma consulta na página até ela dar verdadeiro (sobrevive a recargas).
async function esperar(page, fn, arg, timeout, msg) {
  const fim = Date.now() + timeout;
  for (;;) {
    try {
      const v = await page.evaluate(fn, arg);
      if (v) return v;
    } catch {
      /* a página está trocando */
    }
    if (Date.now() > fim) throw new Error(msg);
    await pausa(60);
  }
}

const esperarBoot = (page) => esperar(page, () => !!(window.__carta?.ctx?.mundo || window.__carta?.erro), null, 30000, 'a carta não iniciou depois de recarregar');

async function esperarAgora(s, passo, timeout) {
  const fim = Date.now() + timeout;
  for (;;) {
    const e = await s.estado().catch(() => ({}));
    if (`${e.cena}:${e.etapa}` === passo) return;
    if (Date.now() > fim) throw new Error(`não voltou a ${passo} em ${Math.round(timeout / 1000)} s (está em ${e.cena}:${e.etapa})`);
    await pausa(80);
  }
}

function diag(s) {
  return s.page.evaluate(() => {
    const som = window.__carta.ctx.som;
    const d = som?.diagnostico?.() || {};
    return { ...d, tocando: !!som?.estado?.tocando, indice: som?.estado?.indice, destravado: !!som?.estado?.destravado };
  });
}

/** Conta os quadros do laço do mundo durante `ms` (tempo real). */
function contarQuadros(s, ms) {
  return s.page.evaluate(async (duracao) => {
    const mundo = window.__carta.ctx.mundo;
    let n = 0;
    const parar = mundo.aoQuadro(() => { n += 1; });
    await new Promise((r) => setTimeout(r, duracao));
    if (typeof parar === 'function') parar();
    return n;
  }, ms);
}

// Dentro da página: visível de verdade (sem display none, visibility hidden ou opacidade ~0 no caminho).
function AJUDA() {
  window.__vis = (el) => {
    if (!el || !el.isConnected) return false;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (n.hidden) return false;
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
}

/** Acrescenta código ao js/content.js servido (o arquivo não muda). */
function mexerNoConteudo(codigo) {
  return (page) => page.route('**/js/content.js', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.text();
    await rota.fulfill({ response: resposta, body: `${corpo}\n;(function () { ${codigo} })();\n` });
  });
}

/** Abre uma sessão, roda o caso e fecha sempre; uma exceção vira FALHA com o rótulo. */
async function sessao(rotulo, opcoes, fn) {
  let s = null;
  try {
    s = await abrir({
      ...opcoes,
      preparar: async (page) => {
        await page.addInitScript(AJUDA);
        await opcoes.preparar?.(page);
      },
    });
    await fn(s);
  } catch (erro) {
    ok(false, `${rotulo}: ${String(erro?.message || erro).split('\n')[0]}`);
    if (s) await foto(s, `${rotulo.replace(/[^a-z0-9]+/gi, '-')}-erro`);
  } finally {
    await s?.fechar().catch(() => {});
  }
}

async function toqueDuplo(s, seletor) {
  const caixa = await s.page.locator(seletor).filter({ visible: true }).first().boundingBox();
  if (!caixa) throw new Error(`${seletor} não está na tela`);
  const x = caixa.x + caixa.width / 2;
  const y = caixa.y + caixa.height / 2;
  await s.tocar(x, y);
  await pausa(90);
  await s.tocar(x, y);
}

/* ---- o percurso ------------------------------------------------------------- */

/** Ação tolerante de cada etapa: o que não acha em `curto` ms é ignorado. */
async function agir(s, etapa, { curto = 6000 } = {}) {
  const tentar = async (fn) => {
    try {
      await fn();
    } catch {
      /* tolerante: a carta pode já ter seguido */
    }
  };
  switch (etapa) {
    case 'senha':
      // fill em vez de digitar: funciona mesmo com toques tirando o foco do campo (caso spam).
      await tentar(() => s.page.fill('input[data-acao="senha"]', SENHA, { timeout: curto }));
      return;
    case 'escolhendo':
    case 'assistindo':
      for (let i = 0; i < 20; i++) {
        const e = await s.estado().catch(() => ({}));
        if (e.cena !== 'cartas' || !['assistindo', 'escolhendo'].includes(e.etapa)) return;
        if (e.etapa === 'assistindo') {
          // Há só um visor por vez. Esperar pelo outro perde a volta ao chão nos cliques rápidos.
          await tentar(() => s.acionar('[data-acao="fechar-carta"], [data-acao="voz-fechar"]', 3000));
          await tentar(() => esperarAgora(s, 'cartas:escolhendo', 2500));
        } else {
          const abriuAlguma = await s.page.evaluate(() => !!document.querySelector('[data-acao="carta-chao"]:not([data-estado="fechada"])'));
          if (abriuAlguma) await tentar(() => s.acionar('[data-acao="seguir-cartas"]', curto));
          else await tentar(() => s.acionar('[data-acao="carta-chao"][data-estado="fechada"]:not([data-trancada])', curto));
        }
        await pausa(400);
      }
      return;
    case 'carta-espera':
      await tentar(() => s.tocarCentro());
      // A última carta pode pedir movimento depois do toque. Simula três trancos.
      if (s.perfil.toque && (await s.estado()).cena === 'final') {
        await pausa(350);
        if ((await s.estado()).etapa === 'carta-espera') {
          for (let i = 0; i < 3; i++) {
            await s.page.evaluate(() => {
              const evento = new Event('devicemotion');
              evento.acceleration = { x: 20, y: 0, z: 0 };
              window.dispatchEvent(evento);
            });
            await pausa(150);
          }
        }
      }
      return;
    case 'convite':
      await s.acionar('[data-acao="comecar"]', 10000);
      return;
    case 'musica':
      await tentar(() => s.acionar('[data-acao="faixa"]', curto));
      await tentar(() => s.acionar('[data-acao="continuar"]', curto));
      return;
    case 'lendo':
      await tentar(() => s.page.evaluate(() => {
        const rolagem = window.__carta.ctx.pergaminho?.rolagem;
        if (rolagem?.el) rolagem.irPara(rolagem.el.scrollHeight, { imediato: true });
      }));
      await pausa(250);
      await tentar(() => s.acionar('[data-acao="fechar-capitulo"]', curto));
      return;
    case 'mao-espera':
      await tentar(() => s.acionar('[data-acao="seguir-fio"]', curto));
      return;
    case 'maos':
      await tentar(() => s.acionar('[data-acao="amarrar-fio"]', curto));
      return;
    case 'resposta':
      await tentar(() => s.acionar('[data-acao="resposta-guardar"]', curto));
      return;
    case 'fim':
      await tentar(() => s.acionar('[data-acao="menu-ir"]', curto));
      return;
    default:
  }
}

/**
 * Espera cada passo do roteiro, chama `aoChegar(passo)`, para em `ate` e age
 * nos demais. Só age se a carta ainda está naquele passo (um passo antigo do
 * histórico não repete a ação).
 */
async function percorrer(s, ate = 'final:fim', aoChegar = null, timeout = 90000, roteiro = ESPERADO) {
  for (const passo of roteiro) {
    await s.esperarEtapa(passo, timeout);
    if (aoChegar) await aoChegar(passo);
    if (passo === ate) return;
    const etapa = passo.split(':')[1];
    const e = await s.estado().catch(() => ({}));
    const agora = `${e.cena}:${e.etapa}`;
    if (agora === passo || (etapa === 'escolhendo' && agora === 'cartas:assistindo')) await agir(s, etapa);
  }
  throw new Error(`o roteiro acabou antes de ${ate}`);
}

/* ---- dentro da página: perder o WebGL --------------------------------------- */

function perderContexto() {
  const renderer = window.__carta.ctx.mundo?.renderer;
  const ext = renderer?.getContext?.()?.getExtension('WEBGL_lose_context');
  if (!ext) return false;
  window.__perda = ext;
  ext.loseContext();
  return true;
}

// A aba oculta de mentira: document.hidden e visibilityState obedecem a window.__ocultar(v).
function OCULTAR() {
  let oculto = false;
  Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: () => oculto });
  Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get: () => (oculto ? 'hidden' : 'visible') });
  window.__ocultar = (v) => {
    oculto = !!v;
    document.dispatchEvent(new Event('visibilitychange'));
  };
}

// Conta as criações de AudioContext e as chamadas de play() desde o primeiro script.
function CONTAR_AUDIO() {
  window.__contagem = { contextos: 0, plays: 0 };
  for (const nome of ['AudioContext', 'webkitAudioContext']) {
    const Original = window[nome];
    if (typeof Original !== 'function') continue;
    window[nome] = class extends Original {
      constructor(...args) {
        super(...args);
        window.__contagem.contextos += 1;
      }
    };
  }
  const tocar = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    window.__contagem.plays += 1;
    return tocar.apply(this, args);
  };
}

// Quadros de mentira: window.__modoQuadro = 'travado' entrega um quadro a cada
// dois tiques (30 fps); 'sofrendo' faz cada quadro pesar 40 ms.
function QUADROS() {
  const raf = window.requestAnimationFrame.bind(window);
  const caf = window.cancelAnimationFrame.bind(window);
  window.__modoQuadro = '';
  let tique = 0;
  const contar = () => {
    tique += 1;
    if (window.__modoQuadro === 'sofrendo') {
      const fim = performance.now() + 40;
      while (performance.now() < fim) { /* o quadro pesa */ }
    }
    raf(contar);
  };
  raf(contar);
  const ids = new Map();
  let proximo = 1;
  window.requestAnimationFrame = (fn) => {
    const id = proximo++;
    const rodar = (t) => {
      if (!ids.has(id)) return;
      if (window.__modoQuadro === 'travado' && tique % 2) {
        ids.set(id, raf(rodar));
        return;
      }
      ids.delete(id);
      fn(t);
    };
    ids.set(id, raf(rodar));
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    const r = ids.get(id);
    if (r !== undefined) caf(r);
    ids.delete(id);
  };
}

/* ---- os casos --------------------------------------------------------------- */

// Os sete pontos do spam, em frações da tela, um a cada 70 ms; a cada três, um toque duplo.
const PONTOS_SPAM = [[0.5, 0.5], [0.5, 0.86], [0.5, 0.5], [0.5, 0.62], [0.3, 0.3], [0.5, 0.5], [0.92, 0.05]];
const SEM_ENCONTRO_VISTO = ['encontro:planos', 'encontro:maos', 'encontro:carta'];

const casos = {
  /** 1. Toques e cliques duplos sem parar, do começo ao fim: nenhuma etapa pulada ou repetida. */
  async spam() {
    for (const vp of ['celular', 'desktop']) {
      await sessao(`spam ${vp}`, { vp, params: { rapido: 5 } }, async (s) => {
        let tocando = true;
        const laco = (async () => {
          for (let i = 0; tocando; i++) {
            const [fx, fy] = PONTOS_SPAM[i % PONTOS_SPAM.length];
            const tela = s.page.viewportSize();
            const x = fx * tela.width;
            const y = fy * tela.height;
            try {
              if (s.perfil.toque) {
                await s.page.touchscreen.tap(x, y);
                if (i % 3 === 2) await s.page.touchscreen.tap(x, y);
              } else if (i % 3 === 2) {
                await s.page.mouse.dblclick(x, y);
              } else {
                await s.page.mouse.click(x, y);
              }
            } catch {
              /* a página pode estar trocando */
            }
            await pausa(70);
          }
        })();
        const fim = 'menu:menu';
        try {
          await percorrer(s, fim, null, 60000);
        } finally {
          tocando = false;
          await laco;
        }
        const h = await historico(s);
        ok(h.includes(fim), `spam ${vp}: chegou a ${fim}`);
        const diferenca = igual(h, ESPERADO);
        ok(!diferenca, `spam ${vp}: histórico igual ao roteiro, nenhuma etapa pulada ou repetida${diferenca}`);
        semErro(s, `spam ${vp}`);
        await foto(s, `spam-${vp}-fim`);
      });
    }
  },

  /** 2. Gira o aparelho a cada etapa; o canvas acompanha. No computador, a folha cobre e o mundo desliga. */
  async resize() {
    await sessao('resize celular', { vp: 'celular', params: { rapido: 5 } }, async (s) => {
      let deitado = false;
      let giros = 0;
      const erradas = [];
      await percorrer(s, 'final:fim', async (passo) => {
        deitado = !deitado;
        const [largura, altura] = deitado ? [844, 390] : [390, 844];
        await s.page.setViewportSize({ width: largura, height: altura });
        await pausa(420);
        const c = await s.page.evaluate(() => {
          const mundo = window.__carta.ctx.mundo;
          if (!mundo?.ok || !mundo.canvas) return null;
          // Caixa de layout, não getBoundingClientRect: no "guardar no bolso" o
          // mundo cresce de propósito (transform) enquanto ela olha para baixo.
          const r = { width: mundo.canvas.clientWidth, height: mundo.canvas.clientHeight };
          const dpr = mundo.renderer?.getPixelRatio?.() || 1;
          const L = innerWidth;
          const A = innerHeight;
          const tamanho = Math.abs(r.width - L) <= 1 && Math.abs(r.height - A) <= 1;
          const aspecto = Math.abs(mundo.canvas.width / mundo.canvas.height - r.width / r.height) < 0.01;
          const buffer = Math.abs(mundo.canvas.width - r.width * dpr) <= 2 && Math.abs(mundo.canvas.height - r.height * dpr) <= 2;
          return { certo: tamanho && aspecto && buffer, texto: `css ${r.width}×${r.height}, buffer ${mundo.canvas.width}×${mundo.canvas.height}, dpr ${dpr}, tela ${L}×${A}` };
        });
        if (!c) return;
        giros += 1;
        if (!c.certo) erradas.push(`${passo} (${c.texto})`);
      });
      ok(giros > 0 && !erradas.length, `resize: o canvas acompanhou ${giros} giros${erradas.length ? `; errado em ${erradas.slice(0, 3).join('; ')}` : ''}`);
      await s.page.setViewportSize({ width: 390, height: 844 });
      await pausa(600);
      const diferenca = igual(await historico(s), ATE_FIM);
      ok(!diferenca, `resize: histórico igual ao roteiro até final:fim${diferenca}`);
      semErro(s, 'resize celular');
    });

    await sessao('resize desktop', { cena: 'poppy', vp: 'desktop', params: { rapido: 5 } }, async (s) => {
      const ligado = () => s.page.evaluate(() => !!window.__carta.ctx.mundo?.ligado);
      await s.esperarEtapa('poppy:lendo', 90000);
      await pausa(900);
      ok(await ligado(), 'resize desktop: com a folha aberta em 1440×900 o mundo segue ligado');
      await s.page.setViewportSize({ width: 600, height: 800 });
      await pausa(900);
      ok(!(await ligado()), 'resize desktop: em 600×800 a folha cobre tudo e o mundo desliga');
      await s.page.setViewportSize({ width: 1440, height: 900 });
      await pausa(900);
      ok(await ligado(), 'resize desktop: de volta a 1440×900 o mundo religa');
      await foto(s, 'resize-desktop-religado');
    });
  },

  /** 3. Aba oculta: o laço para, o espera() congela e a música pausa e volta. */
  async aba() {
    await sessao('aba laço', { vp: 'celular', entrar: true, preparar: (p) => p.addInitScript(OCULTAR) }, async (s) => {
      await pausa(600);
      const visivel = await contarQuadros(s, 600);
      ok(visivel > 10, `aba: visível, ${visivel} quadros em 600 ms (mais de 10)`);
      await s.page.evaluate(() => window.__ocultar(true));
      const oculta = await contarQuadros(s, 4000);
      ok(oculta <= 1, `aba: oculta, ${oculta} quadro(s) em 4 s (no máximo 1: o laço parou)`);
      await s.page.evaluate(() => window.__ocultar(false));
      const volta = await contarQuadros(s, 700);
      ok(volta > 10, `aba: visível de novo, ${volta} quadros em 0,7 s (mais de 10)`);
      const ms = await s.page.evaluate(async () => {
        const { espera } = await import(new URL('js/nucleo/util.js', location.href).href);
        const t0 = performance.now();
        setTimeout(() => window.__ocultar(true), 200);
        setTimeout(() => window.__ocultar(false), 1700);
        await espera(600);
        return Math.round(performance.now() - t0);
      });
      ok(ms >= 1950 && ms <= 2500, `aba: espera(600) com 1,5 s oculta no meio levou ${ms} ms (esperado ~2100)`);
      semErro(s, 'aba laço');
    });

    await sessao('aba música', { vp: 'celular', params: { rapido: 6 }, entrar: true, preparar: (p) => p.addInitScript(OCULTAR) }, async (s) => {
      await percorrer(s, 'poppy:lendo', null, 90000, trecho(ESPERADO, 'inicio:frases'));
      await pausa(900);
      const d1 = await diag(s);
      ok(perto(d1.ganho, 0.3, 0.03) && d1.contexto === 'running' && d1.pausado === false,
        `aba: música tocando em poppy:lendo (ganho ${arred(d1.ganho)}, contexto ${d1.contexto}, pausada ${d1.pausado})`);
      await s.page.evaluate(() => window.__ocultar(true));
      await pausa(600);
      const d2 = await diag(s);
      ok(d2.pausado === true, `aba: oculta, a música pausa (pausada ${d2.pausado})`);
      await s.page.evaluate(() => window.__ocultar(false));
      await pausa(900);
      const d3 = await diag(s);
      await pausa(700);
      const d4 = await diag(s);
      ok(d3.pausado === false && d4.tempo > d3.tempo, `aba: visível, a música volta e o tempo anda (${arred(d3.tempo)} s → ${arred(d4.tempo)} s)`);
    });
  },

  /** 4. Perda de WebGL: o laço para e volta; perda definitiva recarrega no modo leve; na leitura não recarrega. */
  async contexto() {
    await sessao('contexto devolvido', { vp: 'celular', params: { rapido: 5 } }, async (s) => {
      const ALVOS = new Set(['inicio:carta-espera', 'final:carta-espera', 'final:fim']);
      await percorrer(s, 'final:fim', async (passo) => {
        if (!ALVOS.has(passo)) return;
        if (!ok(await s.page.evaluate(perderContexto), `contexto ${passo}: o WebGL foi perdido (WEBGL_lose_context)`)) return;
        await pausa(300);
        const parado = await contarQuadros(s, 500);
        ok(parado <= 1, `contexto ${passo}: sem contexto, ${parado} quadro(s) em 500 ms (no máximo 1)`);
        await s.page.evaluate(() => window.__perda.restoreContext());
        const volta = await contarQuadros(s, 900);
        ok(volta > 15, `contexto ${passo}: contexto devolvido, ${volta} quadros em 900 ms (mais de 15)`);
      });
      const diferenca = igual(await historico(s), ATE_FIM);
      ok(!diferenca, `contexto: histórico completo${diferenca}`);
      semErro(s, 'contexto devolvido');
    });

    await sessao('contexto perdido de vez', { vp: 'celular', params: { rapido: 6 } }, async (s) => {
      await percorrer(s, 'carta2:carta-espera');
      ok(await s.page.evaluate(perderContexto), 'contexto: o WebGL foi perdido de vez em carta2:carta-espera');
      await s.page.waitForURL((u) => u.searchParams.get('webgl') === '0', { timeout: 20000 });
      await esperarBoot(s.page);
      const u = new URL(s.page.url()).searchParams;
      // O endereço é limpo logo depois da chegada; a cena e a faixa se conferem na página.
      const onde = await s.page.evaluate(() => ({ cena: document.documentElement.dataset.cena, musica: window.__carta.ctx.amb?.params?.get('musica') }));
      ok(u.get('webgl') === '0' && onde.cena === 'carta2' && onde.musica === '0' && u.get('rapido') === '6',
        `contexto: recarregou no modo leve (webgl=${u.get('webgl')}, cena=${onde.cena}, musica=${onde.musica}, rapido=${u.get('rapido')})`);
      const depois = await s.page.evaluate(() => ({ ok: window.__carta.ctx.mundo.ok, tocando: !!window.__carta.ctx.som?.estado?.tocando }));
      ok(depois.ok === false, 'contexto: depois da recarga, mundo.ok é false');
      ok(!depois.tocando, 'contexto: a música espera o primeiro toque');
      let musica = null;
      await percorrer(s, 'final:fim', async (passo) => {
        if (passo !== 'carta2:carta-abrindo') return;
        await pausa(600);
        musica = await diag(s);
      }, 90000, trecho(ESPERADO, 'carta2:caminhada'));
      ok(musica && musica.indice === 0 && musica.tocando && musica.pausado === false,
        `contexto: a música volta no primeiro toque (faixa ${musica?.indice}, tocando ${musica?.tocando}, pausada ${musica?.pausado})`);
    });

    await sessao('contexto na leitura', { cena: 'poppy', vp: 'desktop', params: { rapido: 6 } }, async (s) => {
      await s.esperarEtapa('poppy:lendo', 90000);
      await s.page.evaluate(() => { window.__marca = 1; });
      ok(await s.page.evaluate(perderContexto), 'contexto: o WebGL foi perdido durante a leitura');
      await pausa(6000);
      const ficou = await s.page.evaluate(() => window.__marca === 1).catch(() => false);
      ok(ficou, 'contexto: com a folha na frente, a página não recarrega em 6 s');
      await s.page.evaluate(() => window.__perda?.restoreContext()).catch(() => {});
    });
  },

  /** 5. Endereços estranhos caem no começo, sem erro. A comparação de cena é sensível a maiúsculas. */
  async params() {
    const primeira = HA_SENHA ? 'senha' : 'musica';
    for (const params of [{ cena: 'xyz' }, { cena: '' }, { rapido: 'abc', nivel: 'xyz', webgl: 'banana' }, { cena: 'FINAL' }]) {
      const rotulo = `params ?${new URLSearchParams(params)}`;
      await sessao(rotulo, { vp: 'celular', params }, async (s) => {
        await pausa(500);
        const cena = await s.page.evaluate(() => document.documentElement.dataset.cena);
        ok(cena === primeira, `${rotulo}: começa em ${primeira} (data-cena="${cena}")`);
        semErro(s, rotulo);
      });
    }
  },

  /** 6. Sem imagens e sem músicas (404), com e sem WebGL: chega ao fim, só com 404 no console. */
  async faltando() {
    const roteiro = ATE_FIM.filter((p) => !SEM_ENCONTRO_VISTO.includes(p));
    const so404 = (e) => !((e.tipo === 'http' && /^404 /.test(e.texto)) || (e.tipo === 'console' && /404|Failed to load resource/i.test(e.texto)));
    for (const extra of [{}, { webgl: 0 }]) {
      const rotulo = extra.webgl === 0 ? 'faltando webgl=0' : 'faltando';
      const preparar = async (page) => {
        const nao = (rota) => rota.fulfill({ status: 404, contentType: 'text/plain; charset=utf-8', body: '404' });
        await page.route('**/assets/images/**', nao);
        await page.route('**/assets/music/**', nao);
      };
      await sessao(rotulo, { vp: 'celular', params: { rapido: 6, ...extra }, preparar }, async (s) => {
        await percorrer(s, 'final:fim', null, 90000, roteiro);
        ok(true, `${rotulo}: chegou a final:fim`);
        await pausa(500);
        semErro(s, `${rotulo} (fora os 404)`, so404);
        const quebradas = await s.page.evaluate(() => [...document.images]
          .filter((img) => img.getAttribute('src') && img.complete && img.naturalWidth === 0)
          .map((img) => img.getAttribute('src')));
        ok(!quebradas.length, `${rotulo}: nenhuma imagem quebrada no DOM${quebradas.length ? ` (${quebradas.slice(0, 3).join(', ')})` : ''}`);
        await foto(s, extra.webgl === 0 ? 'faltando-webgl0' : 'faltando');
      });
    }
  },

  /** 7. Só teclado, no computador: senha, faixa, continuar e a primeira carta. */
  async teclado() {
    await sessao('teclado', { vp: 'desktop', params: { rapido: 6 } }, async (s) => {
      const { page } = s;
      const foco = () => page.evaluate(() => document.activeElement?.closest?.('[data-acao]')?.dataset.acao || '');
      const tabAte = async (acao, vezes = 6) => {
        for (let i = 0; i < vezes && (await foco()) !== acao; i++) {
          await page.keyboard.press('Tab');
          await pausa(120);
        }
        return foco();
      };
      if (HA_SENHA) {
        await s.esperarEtapa('senha:senha', 20000);
        await pausa(800);
        const foco1 = await foco();
        ok(foco1 === 'senha', `teclado: o campo da senha já nasce com o foco (${foco1 || 'nada'})`);
        await page.keyboard.type(SENHA, { delay: 40 });
      }
      if (HA_SENHA) await s.acionar('[data-acao="comecar"]', 20000);
      await s.esperarEtapa('musica:musica', 30000);
      await pausa(800);
      const foco2 = await tabAte('faixa');
      ok(foco2 === 'faixa', `teclado: foco na faixa (${foco2 || 'nada'})`);
      await page.keyboard.press('Enter');
      await pausa(500);
      const foco3 = await tabAte('continuar');
      ok(foco3 === 'continuar', `teclado: foco no continuar (${foco3 || 'nada'})`);
      await page.keyboard.press('Enter');
      await s.esperarEtapa('inicio:carta-espera', 90000);
      await pausa(800);
      const foco4 = await tabAte('abrir-carta');
      ok(foco4 === 'abrir-carta', `teclado: foco na carta (${foco4 || 'nada'})`);
      await page.keyboard.press('Enter');
      await s.esperarEtapa('poppy:lendo', 90000);
      ok(true, 'teclado: chegou a poppy:lendo só com o teclado');
      semErro(s, 'teclado');
    });
  },

  /** 8. Áudio: nada antes do primeiro gesto; um contexto depois da senha; a faixa por Web Audio; pausa e volta no disco. */
  async audio() {
    await sessao('audio', { vp: 'celular', params: { rapido: 6 }, preparar: (p) => p.addInitScript(CONTAR_AUDIO) }, async (s) => {
      const ler = () => s.page.evaluate(() => {
        const som = window.__carta.ctx.som;
        return { ...window.__contagem, ...som.diagnostico(), destravado: !!som.estado.destravado, tocando: !!som.estado.tocando };
      });
      const a0 = await ler();
      ok(a0.contextos === 0 && a0.plays === 0 && !a0.destravado,
        `audio: antes de qualquer toque, ${a0.contextos} contexto(s), ${a0.plays} play(s), destravado ${a0.destravado}`);
      if (HA_SENHA) {
        await s.digitarSenha(SENHA);
        await s.esperarEtapa('senha:senha-certa', 20000);
        await pausa(600);
        const a1 = await ler();
        ok(a1.contextos === 1 && a1.contexto === 'running' && a1.plays === 0,
          `audio: depois da senha, ${a1.contextos} contexto(s) em ${a1.contexto}, ${a1.plays} play(s)`);
      }
      if (HA_SENHA) await s.acionar('[data-acao="comecar"]', 20000);
      await s.esperarEtapa('musica:musica', 30000);
      await s.acionar('[data-acao="faixa"]');
      await s.acionar('[data-acao="continuar"]');
      await s.esperarEtapa('musica:entrando', 30000);
      await pausa(2600);
      const a2 = await ler();
      ok(a2.tocando && a2.webAudio && perto(a2.ganho, 0.3, 0.02) && a2.tempo > 1,
        `audio: a faixa toca por Web Audio (ganho ${arred(a2.ganho)}, tempo ${arred(a2.tempo)} s)`);
      await s.acionar('[data-acao="mini"]');
      await s.acionar('[data-acao="mini-alternar"]');
      await pausa(900);
      const a3 = await ler();
      ok(a3.ganho < 0.01 && a3.pausado === true, `audio: o disco pausa (ganho ${arred(a3.ganho)}, pausada ${a3.pausado})`);
      await s.acionar('[data-acao="mini-alternar"]');
      await pausa(2400);
      const a4 = await ler();
      ok(perto(a4.ganho, 0.3, 0.02) && a4.pausado === false, `audio: o disco retoma (ganho ${arred(a4.ganho)})`);
      semErro(s, 'audio');
    });
  },

  /** 9. O capítulo poppy não carrega e um ouvinte de quadro quebra: o mundo segue e a carta pula o capítulo. */
  async quebra() {
    let interceptou = false;
    const preparar = (page) => page.route(url => url.pathname.endsWith('/js/capitulos/poppy.js'), (rota) => {
      interceptou = true;
      return rota.fulfill({ status: 404, contentType: 'text/plain; charset=utf-8', body: '404' });
    });
    const roteiro = ATE_FIM.filter((p) => !CAPITULO_POPPY.includes(p));
    await sessao('quebra', { vp: 'celular', params: { rapido: 6 }, preparar }, async (s) => {
      await percorrer(s, 'final:fim', async (passo) => {
        // Mede com o mundo à vista e a carta parada esperando o toque.
        if (passo !== 'inicio:carta-espera') return;
        const n = await s.page.evaluate(async () => {
          const mundo = window.__carta.ctx.mundo;
          let quadros = 0;
          const tirarQuebrado = mundo.aoQuadro(() => { throw new Error('ouvinte de quadro quebrado de propósito (robustez)'); });
          const tirarConta = mundo.aoQuadro(() => { quadros += 1; });
          await new Promise((r) => setTimeout(r, 500));
          if (typeof tirarQuebrado === 'function') tirarQuebrado();
          if (typeof tirarConta === 'function') tirarConta();
          return quadros;
        });
        ok(n > 10, `quebra: com um ouvinte de quadro lançando exceção, ${n} quadros em 500 ms (mais de 10: o mundo não para)`);
      }, 90000, roteiro);
      const h = await historico(s);
      ok(interceptou, 'quebra: o pedido do capítulo poppy recebeu o 404 simulado');
      const pulou = !h.some((p) => CAPITULO_POPPY.includes(p));
      ok(h.includes('final:fim') && pulou, `quebra: chegou a final:fim pulando o capítulo poppy${pulou ? '' : ' (mas ele apareceu no histórico)'}`);
      await foto(s, 'quebra-fim');
    });
  },

  /** 10. content.js vazio. Só informa onde a carta parou: este caso não tem verificação. */
  async vazio() {
    const preparar = (page) => page.route('**/js/content.js', (rota) => rota.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: 'window.CONTEUDO = {};\n' }));
    const roteiro = roteiroDe({});
    await sessao('vazio', { vp: 'celular', params: { rapido: 6 }, preparar }, async (s) => {
      let onde = 'final:fim';
      try {
        await percorrer(s, 'final:fim', null, 25000, roteiro);
      } catch {
        const e = await s.estado().catch(() => ({}));
        onde = `${e.cena}:${e.etapa}`;
      }
      const amostra = s.erros.slice(0, 4).map((e) => `${e.tipo}: ${e.texto}`).join(' | ');
      console.log(`  info  vazio: parou em ${onde}; ${s.erros.length} erro(s)${s.erros.length ? ` (${amostra})` : ''}`);
      await foto(s, 'vazio-onde-parou');
    });
  },

  /** 11. Qualidade adaptativa: 30 fps estáveis não mexem em nada; quadros de 40 ms baixam o DPR ou o nível. */
  async qualidade() {
    const ler = (s) => s.page.evaluate(() => {
      const mundo = window.__carta.ctx.mundo;
      return { ok: !!mundo?.ok, nivel: window.__carta.ctx.amb?.nivel, dpr: mundo?.renderer?.getPixelRatio?.() ?? null };
    });
    const semMundo = (a, rotulo) => {
      if (a.ok) return false;
      console.log(`  info  ${rotulo}: sem WebGL nesta máquina; nada a medir`);
      return true;
    };
    const comQuadros = { cena: 'inicio', vp: 'celular', preparar: (p) => p.addInitScript(QUADROS) };

    await sessao('qualidade travado', comQuadros, async (s) => {
      await pausa(1500);
      const a = await ler(s);
      if (semMundo(a, 'qualidade travado')) return;
      await s.page.evaluate(() => { window.__modoQuadro = 'travado'; });
      await pausa(12000);
      const b = await ler(s);
      ok(a.nivel === b.nivel && a.dpr === b.dpr, `qualidade travado (30 fps por 12 s): nível e DPR não mudam (${a.nivel}/${a.dpr} → ${b.nivel}/${b.dpr})`);
    });

    await sessao('qualidade sofrendo', comQuadros, async (s) => {
      await pausa(3000);
      const a = await ler(s);
      if (semMundo(a, 'qualidade sofrendo')) return;
      await s.page.evaluate(() => { window.__modoQuadro = 'sofrendo'; });
      await pausa(16000);
      const b = await ler(s);
      await s.page.evaluate(() => { window.__modoQuadro = ''; });
      ok(b.dpr < a.dpr || b.nivel !== a.nivel, `qualidade sofrendo (quadros de 40 ms por 16 s): o DPR cai ou o nível muda (${a.nivel}/${a.dpr} → ${b.nivel}/${b.dpr})`);
    });
  },

  /** 12. A bolsa no iPhone: toques seguidos, releitura sem mexer na etapa, giro, Esc e a carta por baixo. */
  async bolsa() {
    await sessao('bolsa', { cena: 'carta2', vp: 'iphone', params: { rapido: 6 } }, async (s) => {
      const { page } = s;
      const ler = () => page.evaluate(() => {
        const vis = window.__vis;
        const inv = window.__carta.ctx.inventario;
        const raiz = document.getElementById('inventario');
        const palco = document.getElementById('palco');
        // O botão pode só cair no fim da leitura: sem um visível, vale o que existe.
        const botoes = [...document.querySelectorAll('[data-acao="fechar-capitulo"]')];
        const fechar = botoes.find(vis) || botoes[0];
        return {
          aberto: !!inv?.aberto,
          marca: !!raiz?.hasAttribute('data-aberto'),
          folha: vis(document.getElementById('inventario-folha')),
          itens: [...document.querySelectorAll('#inventario [data-acao="inventario-item"]')].map((b) => b.dataset.id),
          botao: vis(document.querySelector('[data-acao="inventario"]')),
          pele: document.getElementById('mini')?.dataset.pele || '',
          palco: !!palco && getComputedStyle(palco).visibility !== 'hidden' && vis(palco),
          nomeFechar: fechar ? (fechar.getAttribute('aria-label') || fechar.textContent || '').replace(/\s+/g, ' ').trim() : '',
          ligado: !!window.__carta.ctx.mundo?.ligado,
        };
      });
      const abrirBolsa = async () => {
        await s.acionar('[data-acao="inventario"]', 10000);
        await esperar(page, () => !!document.querySelector('#inventario[data-aberto]'), null, 10000, 'a bolsa não abriu');
      };
      const fechada = () => esperar(page, () => !window.__carta.ctx.inventario?.aberto, null, 10000, 'a bolsa não fechou');

      await s.esperarEtapa('carta2:caminhada', 60000);
      await abrirBolsa();
      await pausa(400);
      const b0 = await ler();
      ok(b0.itens.join(',') === 'carta-poppy', `bolsa: abre na caminhada e mostra só carta-poppy (${b0.itens.join(', ') || 'nada'})`);
      await s.acionar('[data-acao="inventario-fechar"]', 5000);
      await fechada();

      await s.esperarEtapa('carta2:carta-espera', 60000);
      await esperarAgora(s, 'carta2:carta-espera', 20000);
      await pausa(500);
      const caixa = await page.locator('[data-acao="inventario"]').filter({ visible: true }).first().boundingBox();
      if (!caixa) throw new Error('o botão da bolsa não está na tela em carta2:carta-espera');
      for (let i = 0; i < 3; i++) {
        await s.tocar(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
        await pausa(60);
      }
      await pausa(600);
      const b1 = await ler();
      ok(b1.aberto === b1.marca && b1.folha === b1.aberto, `bolsa: três toques seguidos deixam a folha coerente (aberta ${b1.aberto}, data-aberto ${b1.marca}, folha visível ${b1.folha})`);
      // O toque no meio é conferido com a bolsa aberta (se os toques a deixaram fechada, ele abriria a carta de propósito).
      if (!b1.aberto) await abrirBolsa();
      await pausa(300);
      await s.tocarCentro();
      await pausa(500);
      const e1 = await s.estado();
      ok(`${e1.cena}:${e1.etapa}` === 'carta2:carta-espera', `bolsa: o toque no meio não abre a carta por baixo (está em ${e1.cena}:${e1.etapa})`);

      // Releitura pelo item (toque duplo): a etapa não muda e o capítulo veste a tela.
      if (!(await ler()).aberto) await abrirBolsa();
      await pausa(400);
      await toqueDuplo(s, '#inventario [data-acao="inventario-item"][data-id="carta-poppy"]');
      await esperar(page, () => !!document.querySelector('#pergaminho[data-estado="aberto"]'), null, 20000, 'a releitura de carta-poppy não abriu');
      await pausa(900);
      const conferirReleitura = async (rotulo) => {
        const e = await s.estado();
        const r = await ler();
        ok(`${e.cena}:${e.etapa}` === 'carta2:carta-espera', `bolsa ${rotulo}: a releitura não muda a etapa (${e.cena}:${e.etapa})`);
        ok(r.pele === 'poppy', `bolsa ${rotulo}: o disco veste a pele poppy (${r.pele || 'nenhuma'})`);
        ok(!r.palco, `bolsa ${rotulo}: o palco some atrás do capítulo`);
        ok(!r.botao, `bolsa ${rotulo}: o botão da bolsa some na leitura`);
        ok(!!r.nomeFechar && !/^fechar\b/i.test(r.nomeFechar), `bolsa ${rotulo}: o botão de fechar do capítulo não diz "fechar" (${r.nomeFechar || 'sem nome'})`);
      };
      await conferirReleitura('em pé');
      await page.setViewportSize({ width: 926, height: 428 });
      await pausa(600);
      await conferirReleitura('deitado');
      await page.setViewportSize({ width: 428, height: 926 });
      await pausa(600);

      await page.evaluate(() => {
        const rolagem = window.__carta.ctx.pergaminho?.rolagem;
        if (rolagem?.el) rolagem.irPara(rolagem.el.scrollHeight, { imediato: true });
      });
      await pausa(300);
      await s.acionar('[data-acao="fechar-capitulo"]', 10000);
      await esperar(page, () => !!document.getElementById('pergaminho')?.hidden && !window.__carta.ctx.inventario?.aberto, null, 30000, 'o capítulo relido não fechou');
      await pausa(900);
      const b2 = await ler();
      ok(b2.pele === 'papel' && b2.palco && b2.ligado && !b2.aberto,
        `bolsa: ao fechar, pele papel, palco visível, mundo ligado e bolsa fechada (pele ${b2.pele}, palco ${b2.palco}, ligado ${b2.ligado}, aberta ${b2.aberto})`);

      await abrirBolsa();
      await pausa(400);
      await page.keyboard.press('Escape');
      await pausa(500);
      ok(!(await ler()).aberto, 'bolsa: Esc fecha a bolsa');
      await s.tocarCentro();
      await s.esperarEtapa('carta2:papel', 20000);
      ok(true, 'bolsa: depois, o toque no meio abre a carta (carta2:papel)');
      await foto(s, 'bolsa-fim');
      semErro(s, 'bolsa');
    });
  },

  /** 13. O céu do fim (a cena 'menu', que guardou o nome por contrato). */
  async menu() {
    for (const extra of [{}, { webgl: 0 }, { reduzido: 1 }]) await ceuVariante(extra);
    await ceuFrio();
    await ceuSemBloco();
  },
};

/* ---- o caso menu, por partes ------------------------------------------------ */

const CAPITULO_POPPY = ['poppy:lendo', 'poppy:enrolando', 'poppy:guardando'];
const NO_CEU = { rapido: 3, musica: 0 };

/** O que o céu do fim deixa na tela. Roda na página. */
function LER_CEU() {
  const vis = window.__vis;
  const mundo = window.__carta?.ctx?.mundo;
  const pontos = mundo?.ok ? mundo.cena.getObjectByName('yinyang') : null;
  return {
    bolsa: vis(document.querySelector('[data-acao="inventario"]')),
    disco: vis(document.getElementById('mini')),
    titulo: vis(document.querySelector('.menu-memorias')) && document.querySelector('.menu-memorias').textContent,
    contador: vis(document.querySelector('.contador-rotulo')),
    pilula: !!document.querySelector('[data-acao="menu-ir"]'),
    pena: !!document.querySelector('[data-acao="resposta-abrir"]'),
    antigo: !!document.querySelector('.menu-etiqueta, .menu-chao, .menu-corda, [data-acao="menu-saudade"], [data-acao="mini-menu"]'),
    comMundo: !!mundo?.ok,
    pontos: !!pontos?.visible,
    desenho: vis(document.querySelector('#palco .menu .menu-yinyang')),
    hora: document.documentElement.dataset.hora,
  };
}

function conferirCeu(rotulo, a) {
  ok(a.bolsa && a.disco, `${rotulo}: a bolsa e o disco voltam (bolsa ${a.bolsa}, disco ${a.disco})`);
  const titulo = CONTEUDO.menu?.tituloCeu;
  if (titulo) ok(a.titulo === titulo && !a.contador, `${rotulo}: o título ocupa o lugar do contador`);
  else if (temContador(CONTEUDO)) ok(a.contador, `${rotulo}: o contador aparece no alto`);
  ok(!a.pilula && !a.pena && !a.antigo, `${rotulo}: sem a fileira do fim e sem nada do menu antigo (pílula ${a.pilula}, pena ${a.pena}, antigo ${a.antigo})`);
  ok(a.comMundo ? a.pontos && !a.desenho : a.desenho, `${rotulo}: o yin-yang está no céu (3D ${a.comMundo}, pontos ${a.pontos}, SVG ${a.desenho})`);
  ok(a.hora === 'noite', `${rotulo}: a hora é a noite (${a.hora})`);
}

/** (a) Do fim ao céu pela pílula; a cena fica em menu:menu. */
async function ceuVariante(extra) {
  const rotulo = `céu ${Object.keys(extra).length ? new URLSearchParams(extra) : 'sem parâmetro'}`;
  await sessao(rotulo, { cena: 'final', vp: 'iphone-safari', params: { ...NO_CEU, ...extra } }, async (s) => {
    await percorrer(s, 'menu:menu', null, 90000, trecho(ESPERADO, 'final:carta-chegando'));
    await pausa(5000);
    conferirCeu(rotulo, await s.page.evaluate(LER_CEU));
    // Um toque no céu (a onda) e um arrasto (a desintegração) não quebram nada.
    await s.page.mouse.click(214, 250);
    await s.page.mouse.move(180, 220);
    await s.page.mouse.move(250, 280, { steps: 6 });
    await pausa(800);
    const e = await s.estado();
    ok(`${e.cena}:${e.etapa}` === 'menu:menu', `${rotulo}: depois dos toques a cena segue em menu:menu (${e.cena}:${e.etapa})`);
    await foto(s, `ceu-${rotulo.slice(4).replace(/[^a-z0-9]+/gi, '-')}`);
    semErro(s, rotulo);
  });
}

/** (b) Entrada direta no céu, com retorno do livro e acesso aos capítulos. */
async function ceuFrio() {
  await sessao('céu frio', { cena: 'menu', vp: 'iphone-safari', params: NO_CEU }, async (s) => {
    await s.esperarEtapa('menu:menu', 30000);
    await pausa(5000);
    conferirCeu('céu frio', await s.page.evaluate(LER_CEU));
    await s.acionar('.livro-preto');
    await s.page.locator('.misterio-pagina:not([inert])').waitFor({ timeout: 8000 });
    await s.acionar('.misterio-fechar');
    await s.page.locator('.misterio').waitFor({ state: 'detached', timeout: 8000 });
    await s.acionar('[data-acao="revisitar"]');
    const destinos = await s.page.locator('.menu-viagem[open] a').evaluateAll(
      links => links.map(link => new URL(link.href).searchParams.get('cena')),
    );
    ok(destinos.includes('inicio') && destinos.includes('final'), 'céu frio: atalhos para o começo e a última carta');
    await s.acionar('.viagem-voltar');
    ok(!await s.page.locator('.menu-viagem').isVisible() && (await s.estado()).cena === 'menu',
      'céu frio: volta aos livros sem sair do céu');
    semErro(s, 'céu frio');
  });
}

/** (c) Sem o bloco menu no content.js: a pílula aparece do mesmo jeito e leva ao céu. */
async function ceuSemBloco() {
  await sessao('céu sem bloco', { cena: 'final', vp: 'iphone-safari', params: NO_CEU, preparar: mexerNoConteudo('delete window.CONTEUDO.menu;') }, async (s) => {
    await percorrer(s, 'final:fim', null, 90000, etapasDoFinal(CONTEUDO).map((e) => `final:${e}`));
    await pausa(3000);
    const nome = await s.page.evaluate(() => document.querySelector('[data-acao="menu-ir"]')?.textContent.trim() || '');
    ok(nome === 'Continuar', `céu sem bloco: a pílula aparece com o rótulo padrão (${nome || 'nenhuma'})`);
    await s.acionar('[data-acao="menu-ir"]', 8000);
    await s.esperarEtapa('menu:menu', 30000);
    semErro(s, 'céu sem bloco');
  });
}

/* ---- principal -------------------------------------------------------------- */

async function principal() {
  const pedidos = process.argv.slice(2);
  for (const nome of pedidos.length ? pedidos : Object.keys(casos)) {
    console.log(`\n${nome}`);
    if (!Object.hasOwn(casos, nome)) {
      ok(false, `caso desconhecido: ${nome} (use ${Object.keys(casos).join(', ')})`);
      continue;
    }
    try {
      await casos[nome]();
    } catch (erro) {
      ok(false, `${nome}: ${String(erro?.message || erro).split('\n')[0]}`);
    }
  }
  if (falhas.length) {
    console.log(`\n${falhas.length} FALHA(S):`);
    for (const f of falhas) console.log(`  - ${f}`);
    return 1;
  }
  console.log('\nROBUSTEZ OK');
  return 0;
}

principal().then(
  (codigo) => process.exit(codigo),
  (erro) => {
    console.error(`erro: ${erro?.message || erro}`);
    process.exit(1);
  },
);
