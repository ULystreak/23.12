// node _dev/ver-alameda.mjs [webkit]
// CARTA_P95_MS, opcional, limita o tempo entre quadros no equipamento de teste.
// Conta as renderizações da cena, sem confundir callbacks do monitor e passes extras com FPS.
import assert from 'node:assert/strict';
import { abrir } from './lib.mjs';

const motor = process.argv[2] || 'chromium';
const vp = process.argv[3] || (motor === 'webkit' ? 'iphone-safari' : 'desktop');
const limiteP95 = Number(process.env.CARTA_P95_MS);
const s = await abrir({ cena: 'inicio', vp, motor, params: { publicado: 1, reduzido: 0, mudo: 1 } });
const { page } = s;

try {
  await s.esperarEtapa('frases', 20000);
  await page.evaluate(() => {
    const m = window.__carta.ctx.mundo;
    if (!m.ok || !m.alameda) throw new Error('A alameda 3D não foi carregada');
    const render = m.renderer.render.bind(m.renderer);
    const contagem = window.amostra = { principal: 0, fundo: 0, etapas: {} };
    m.renderer.render = (cena, ...args) => {
      const resultado = render(cena, ...args);
      if (cena === m.alameda.grupo) contagem.fundo++;
      if (cena === m.cena) {
        contagem.principal++;
        const nome = window.__carta.etapa;
        const agora = performance.now();
        const etapa = contagem.etapas[nome] ??= { inicio: agora, quadros: 0, intervalos: [] };
        if (etapa.quadros) etapa.intervalos.push(agora - etapa.fim);
        etapa.fim = agora;
        etapa.quadros++;
      }
      return resultado;
    };
  });
  await s.esperarEtapa('carta-espera', 35000);
  const amostra = await page.evaluate(() => {
    const { mundo, amb } = window.__carta.ctx;
    return {
      ...window.amostra,
      software: amb.rasterCPU,
      visivel: mundo.alameda.grupo.visible,
      luzes: mundo.alameda.uniformes.uFontes.value.every(Number.isFinite),
    };
  });
  assert.ok(amostra.visivel && amostra.luzes);
  if (amostra.software) assert.ok(amostra.fundo > 0 && amostra.fundo < amostra.principal);
  for (const nome of ['caminhada', 'carta-chegando']) {
    const etapa = amostra.etapas[nome];
    assert.ok(etapa?.quadros > 1, 'Sem animação em ' + nome);
    const fps = 1000 * (etapa.quadros - 1) / (etapa.fim - etapa.inicio);
    const tempos = etapa.intervalos.sort((a, b) => a - b);
    const p95 = tempos[Math.ceil(0.95 * tempos.length) - 1];
    console.log(motor, vp, nome, fps.toFixed(1), 'quadros/s, p95', p95.toFixed(1), 'ms');
    if (limiteP95 > 0) assert.ok(p95 <= limiteP95, 'Intervalos longos em ' + nome);
    assert.ok(fps < 65, 'Renderização sem o limite de 60 quadros/s');
  }

  const quadros = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    return window.amostra.principal;
  });
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => window.amostra.principal), quadros, 'A aba oculta continuou desenhando');
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(n => window.amostra.principal > n, quadros);
  // O canvas recebe o toque. O botão invisível fornece os limites da carta.
  const alvo = await page.locator('[data-acao="abrir-carta"]').boundingBox();
  assert.ok(alvo);
  await s.tocar(alvo.x + alvo.width / 2, alvo.y + alvo.height / 2);
  await s.esperarEtapa('poppy:lendo', 20000);
  assert.deepEqual(s.erros, []);
  console.log('OK • pausa em segundo plano, retomada e abertura da carta');
} finally {
  await s.fechar();
}
