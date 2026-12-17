/* ============================================================================
   AMBIENTE: o que o aparelho é e o que o endereço pede
   ============================================================================
   Devolve `amb`, o contrato que atravessa o site: webgl, nivel, reduzido,
   toque, ios, dprMax, rapido, android, mudo, forcado, params. Também marca
   <html> com as classes `reduzido` e `sem-webgl` e com `data-nivel`, que o CSS lê.

   Parâmetros de teste no endereço:
     ?nivel=alto|medio|baixo   força a qualidade (e desliga a adaptação)
     ?webgl=0 | =1             modo leve ou tentativa explícita de 3D
     ?reduzido=1 | =0          liga ou desliga o movimento reduzido
     ?rapido=N                 tudo N vezes mais rápido (0,1 a 60)
     ?mudo=1                   sem som (quem silencia é som.js)
   ========================================================================== */

const NIVEIS = ['baixo', 'medio', 'alto'];
// Regra 9 do contrato: DPR máximo 2 (1,5 no nível médio, 1 no baixo).
const DPR_POR_NIVEL = { alto: 2, medio: 1.5, baixo: 1 };

function nivelPorHeuristica({ ios, android, toque, reduzido }) {
  if (reduzido) return 'medio';
  const nucleos = navigator.hardwareConcurrency || 4;
  const memoria = navigator.deviceMemory || 4; // o Safari e o Firefox não informam
  if (ios) {
    // O gargalo no iPhone é a GPU (pixels por quadro): todos começam no médio
    // (DPR 1,5), os pequenos/antigos inclusive.
    return 'medio';
  }
  if (android || toque) {
    if (nucleos <= 4 || memoria <= 2) return 'baixo';
    if (nucleos <= 6 || memoria <= 4) return 'medio';
    return 'alto';
  }
  if (nucleos <= 2 || memoria <= 2) return 'baixo';
  if (nucleos <= 4) return 'medio';
  return 'alto';
}

export function detectarAmbiente() {
  const params = new URLSearchParams(location.search);
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const toque = (window.matchMedia?.('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const pedeReduzido = params.get('reduzido');
  const reduzido = pedeReduzido === '1' || (pedeReduzido !== '0' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // No Brave para Windows, o WebGL pode rodar via WARP mesmo quando o
  // navegador mascara o nome da placa. Não inicializar o driver nesse caso.
  const windows = /Windows/i.test(ua) || navigator.platform === 'Win32';
  const brave = !!navigator.brave || navigator.userAgentData?.brands?.some(b => b.brand === 'Brave');
  const pedido = params.get('webgl');
  const webgl = !!window.WebGL2RenderingContext && pedido !== '0'
    && (pedido === '1' || !(windows && brave));
  const forcado = NIVEIS.includes(params.get('nivel'));
  const nivel = forcado ? params.get('nivel') : nivelPorHeuristica({ ios, android, toque, reduzido });
  const r = Number(params.get('rapido'));
  const rapido = Number.isFinite(r) && r > 0 ? Math.min(60, Math.max(0.1, r)) : 1;

  const amb = {
    webgl,
    nivel,
    reduzido,
    toque,
    ios,
    dprMax: DPR_POR_NIVEL[nivel],
    rapido,
    android,
    mudo: params.get('mudo') === '1',
    forcado,
    params,
  };

  const raiz = document.documentElement;
  raiz.classList.toggle('reduzido', reduzido);
  raiz.classList.toggle('sem-webgl', !webgl);
  raiz.dataset.nivel = nivel;
  return amb;
}

/** Desce um degrau de qualidade. Devolve o nível novo, ou null se já está no piso. */
export function baixarNivel(amb) {
  const i = NIVEIS.indexOf(amb.nivel);
  if (i <= 0) return null;
  amb.nivel = NIVEIS[i - 1];
  amb.dprMax = DPR_POR_NIVEL[amb.nivel];
  document.documentElement.dataset.nivel = amb.nivel;
  return amb.nivel;
}
