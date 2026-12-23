import assert from 'node:assert/strict';
import { abrir } from './lib.mjs';

const perfil = { vp: 'iphone-safari', params: { publicado: 1, rapido: 8, webgl: 0, hoje: '2026-12-23' } };

async function resposta(motor) {
  const s = await abrir({
    ...perfil, motor, cena: 'final',
    preparar: page => page.addInitScript(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (chave, valor) {
        if (window.semEspaco && chave === 'carta2312:resposta') throw new DOMException('Cheio', 'QuotaExceededError');
        return set.call(this, chave, valor);
      };
    }),
  });
  const p = s.page;
  const acao = nome => s.acionar('[data-acao="resposta-' + nome + '"]', 8000);
  const campo = p.locator('[data-acao="resposta-texto"]');
  const salvo = () => p.evaluate(() => localStorage.getItem('carta2312:resposta'));
  try {
    await s.esperarEtapa('carta-espera');
    await s.pausa(600);
    await s.tocarCentro();
    await s.esperarEtapa('resposta', 25000);
    await campo.fill('Original');
    assert.equal(await salvo(), 'Original');
    await p.evaluate(() => { window.semEspaco = true; });
    await campo.fill('Nova versão 🌸');
    await acao('guardar');
    assert.equal(await salvo(), 'Original');
    assert.equal(await campo.inputValue(), 'Nova versão 🌸');
    assert.ok(await p.locator('.resposta-aviso[data-erro]').isVisible());
    await acao('sem-salvar');
    await s.esperarEtapa('fim');
    await acao('abrir');
    await campo.waitFor({ state: 'visible' });
    assert.ok(await p.locator('.resposta-aviso[data-erro]').isVisible());
    await p.evaluate(() => { window.semEspaco = false; });
    await acao('guardar');
    assert.equal(await salvo(), 'Nova versão 🌸');
    console.log(motor, 'OK resposta');
  } finally {
    await s.fechar();
  }
}

async function voz() {
  // O WebKit no Windows não intercepta os pedidos de mídia via page.route.
  let falhar = true;
  const s = await abrir({
    ...perfil, motor: 'chromium', cena: 'cartas',
    preparar: page => page.route('**/quando-a-gente-brigar.mp3', rota => falhar ? rota.abort() : rota.continue()),
  });
  const p = s.page;
  try {
    await s.esperarEtapa('escolhendo');
    await s.acionar('[data-id="chao-surpresinha"]');
    const faixa = p.locator('.voz-item').first();
    const botao = faixa.locator('.voz-tocar');
    await faixa.locator('.voz-aviso').waitFor({ state: 'visible', timeout: 8000 });
    assert.ok(await botao.isEnabled());
    assert.ok(await faixa.locator('.voz-baixar').isVisible());
    // Ainda offline, ela tenta de novo pelo botão.
    const pedido = p.waitForRequest('**/quando-a-gente-brigar.mp3');
    await botao.tap();
    await pedido;
    await faixa.locator('.voz-aviso').waitFor({ state: 'visible' });
    await s.acionar('[data-acao="voz-fechar"]');
    await s.esperarEtapa('cartas:escolhendo');
    falhar = false;
    await s.abrirDaBolsa('voz');
    await botao.tap();
    await p.waitForFunction(() => document.querySelector('.voz-item .voz-tempo')?.textContent.startsWith('0:01'), null, { timeout: 8000 });
    assert.equal(await faixa.getAttribute('data-estado'), 'pronto');
    console.log('chromium OK voz');
  } finally {
    await s.fechar();
  }
}

await Promise.all([voz(), resposta('webkit'), resposta('chromium')]);
