// Na raiz: npm install --no-save --package-lock=false esbuild@0.28.2
// Depois de editar JS ou CSS: node _dev/publicar.mjs
import { build, transform } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const ler = arquivo => readFileSync(arquivo, 'utf8').replaceAll('\r\n', '\n');
const html = ler('index.html');
const fontes = html.split('<template id="fontes">')[1].split('</template>')[0];
const folhas = [...fontes.matchAll(/href="(css\/[^"]+)"/g)].map(m => ler(m[1]));
const libs = [...fontes.matchAll(/src="(lib\/[^"]+)"/g)].map(m => ler(m[1]));
if (!folhas.length || !libs.length) throw Error('Faltam as fontes do site');
const css = await transform(folhas.join('\n').replaceAll('../assets/', 'assets/'), {
  loader: 'css', minify: true, target: 'safari15',
});
const app = await build({
  entryPoints: ['js/main.js'], bundle: true, write: false, format: 'iife',
  minify: true, target: ['safari15','chrome90'], legalComments: 'inline',
  // O pacote fica em lib/, ao lado dos módulos 3D. A senha não depende deles.
  plugins: [{
    name: 'three-sob-demanda',
    setup(builder) {
      builder.onResolve({ filter: /\/three\.module\.min\.js$/ }, () => ({
        path: './three.module.min.js', external: true,
      }));
    },
  }],
});
const pacote = [
  libs.join('\n;\n') + '\n;',
  'window.iniciarCarta = function () {',
  'const estilo = document.createElement("style");',
  'estilo.textContent = ' + JSON.stringify(css.code) + ';',
  'document.head.append(estilo);',
  app.outputFiles[0].text,
  '};',
].join('\n');
const versao = createHash('sha256').update(pacote).update(ler('js/content.js')).digest('hex').slice(0,12);
writeFileSync('lib/carta.min.js', pacote.trimEnd() + '\n');
writeFileSync('index.html', html.replace(/const versao = '[^']+';/, "const versao = '" + versao + "';"));
console.log(versao, pacote.length);
