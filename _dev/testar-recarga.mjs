import { strict as assert } from 'node:assert';
import { abrir } from './lib.mjs';

for (const motor of ['chromium', 'webkit']) {
  let vazios = 0;
  const sessao = await abrir({
    motor, vp: 'iphone-safari', params: { publicado: 1 },
    preparar: page => page.route(/\/(content|carta\.min)\.js\?/, rota => {
      if (new URL(rota.request().url()).searchParams.has('r')) return rota.continue();
      vazios++;
      return rota.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    }),
  });
  try {
    const { page } = sessao;
    const campo = page.locator('input[data-acao="senha"]');
    await campo.waitFor({ state: 'visible' });
    await page.reload();
    await campo.waitFor({ state: 'visible' });
    assert.equal(vazios, 4);
    assert.deepEqual(sessao.erros, []);
    assert.equal(await page.locator('#falha-inicial').isVisible(), false);
    console.log(motor, 'OK');
  } finally {
    await sessao.fechar();
  }
}
