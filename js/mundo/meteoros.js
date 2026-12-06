/* ============================================================================
   METEOROS: a chuva que cai depois da carta do filme
   ============================================================================
   Quando o céu fica preto (o `breu` de hora.js, a partir da cena da mão), os
   meteoros cruzam o alto em diagonal, com cauda, e no meio do caminho cada um
   se parte em dois pedaços (o azul segue, o rosa se solta) que abrem um pouco
   e se apagam. Irmãos pequenos do cometa da noite (alameda.js), que continua
   lá.

   Como o cometa, ficam a 3,2 m da câmera e somados por cima das copas: elas
   fecham o túnel, e um meteoro de verdade no céu ficaria escondido. São seis
   faixas pequenas com uma textura só (256 × 32), nenhuma passada de tela.

   Um lançamento a cada 4 a 9 s, de 1 a 3 meteoros conforme o nível (alto 3,
   médio 2, baixo 1), sorteados por semente: a mesma chuva em toda abertura.
   No movimento reduzido: um só, raro e lento, que não se parte. No céu do fim
   (js/cenas/menu.js) a chuva engrossa: `chuva()` corta a espera pela metade.

   criarMeteoros(mundo, amb) → { grupo, aplicarHora(e), atualizar(dt), chuva() }
   ========================================================================== */

import { clamp, suave, semente } from '../nucleo/util.js';

const DISTANCIA = 3.2; // m à frente da câmera, a mesma do cometa
const QUEBRA = 0.5; // a fração do caminho em que ele se parte
const MAXIMO = { alto: 3, medio: 2, baixo: 1 };
const COR_INTEIRO = 0xcfe2ff;
const COR_PEDACO = 0xffc6e0;
// A cabeça na textura (u de 0 a 1): a faixa gira e cresce em volta dela.
const CABECA_U = 244 / 256;

const faixa = (a, b, x) => suave((x - a) / (b - a));

/** A faixa de luz: cauda que afina para a esquerda e a cabeça clara à direita. */
function pintarMeteoro() {
  const tela = document.createElement('canvas');
  tela.width = 256;
  tela.height = 32;
  const g = tela.getContext('2d');
  if (!g) return tela;
  g.globalCompositeOperation = 'lighter';
  const bola = (x, r, alfa) => {
    const grad = g.createRadialGradient(x, 16, 0, x, 16, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alfa.toFixed(4)})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, 16, r, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 70; i++) {
    const s = i / 69;
    bola(244 - 240 * s, 1.4 + 7 * (1 - s) ** 0.7, 0.2 * (1 - s) ** 1.7);
  }
  bola(244, 11, 1);
  return tela;
}

export function criarMeteoros(mundo, amb) {
  const { THREE, cena, camera, renderer } = mundo;
  const sorte = semente(2312);

  const mapa = new THREE.CanvasTexture(pintarMeteoro());
  mapa.colorSpace = THREE.SRGBColorSpace;
  const geometria = new THREE.PlaneGeometry(1, 1);
  geometria.translate(0.5 - CABECA_U, 0, 0);

  const grupo = new THREE.Group();
  grupo.name = 'meteoros';
  const malha = (cor) => {
    const m = new THREE.Mesh(
      geometria,
      new THREE.MeshBasicMaterial({
        map: mapa,
        color: cor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    m.renderOrder = -5;
    m.frustumCulled = false;
    m.visible = false;
    grupo.add(m);
    return m;
  };
  const meteoros = [0, 1, 2].map(() => ({ inteiro: malha(COR_INTEIRO), pedaco: malha(COR_PEDACO), vivo: false }));
  cena.add(grupo);

  // Só caem depois de o programa compilar (sem engasgo no meio da cena), com guarda de 1,5 s.
  let pronto = false;
  const liberar = () => { pronto = true; };
  try {
    renderer.initTexture?.(mapa);
    Promise.resolve(renderer.compileAsync?.(grupo, camera, cena)).then(liberar, liberar);
  } catch {
    liberar();
  }
  setTimeout(liberar, 1500);

  let forca = 0; // o breu da hora: 0 antes da mão, 1 com o céu preto
  let falta = 1.2; // s até o próximo lançamento
  let ritmo = 1; // multiplica a espera entre lançamentos

  function apagar(m) {
    m.vivo = false;
    m.inteiro.visible = false;
    m.pedaco.visible = false;
  }

  /** Sorteia um lançamento: todos vêm do mesmo lado, quase paralelos, um atrás do outro. */
  function lancar(meiaL, meiaA) {
    const calmo = amb?.reduzido;
    const lado = sorte() < 0.5 ? -1 : 1;
    const queda = 0.45 + 0.3 * sorte(); // rad abaixo da horizontal
    const quantos = calmo ? 1 : Math.min(MAXIMO[amb?.nivel] || 1, 1 + (sorte() < 0.4) + (sorte() < 0.15));
    let atraso = 0;
    for (const m of meteoros.slice(0, quantos)) {
      if (m.vivo) continue;
      const q = queda + 0.12 * (sorte() - 0.5);
      // O caminho cabe na faixa do céu: do alto da tela até pouco acima do meio.
      const caminho = Math.min(2.2 * meiaL, (0.7 * meiaA) / Math.sin(q));
      const meioX = meiaL * (1.2 * sorte() - 0.6);
      m.vivo = true;
      m.t = -atraso;
      m.dur = (1.8 + sorte()) * (calmo ? 3.2 : 1);
      m.angulo = lado > 0 ? -q : Math.PI + q;
      m.caminho = caminho;
      m.x0 = meioX - 0.5 * caminho * Math.cos(m.angulo);
      m.y0 = meiaA * (0.98 - 0.1 * sorte());
      m.cauda = meiaA * (0.3 + 0.14 * sorte());
      m.abre = calmo ? 0 : 0.09 + 0.07 * sorte(); // rad que cada pedaço se afasta da rota
      atraso += 0.3 + 0.5 * sorte();
    }
    falta = calmo ? 14 + 10 * sorte() : (4 + 5 * sorte()) * ritmo;
  }

  function mover(m, dt) {
    m.t += dt;
    if (m.t < 0) return;
    const p = m.t / m.dur;
    if (p >= 1) {
      apagar(m);
      return;
    }
    const s = p * m.caminho;
    const corte = m.abre ? Math.max(0, s - QUEBRA * m.caminho) : 0; // quanto andou depois da quebra
    const parte = faixa(QUEBRA, 0.8, p);
    const lampejo = m.abre ? Math.exp(-(((p - QUEBRA) / 0.04) ** 2)) : 0; // o clarão da quebra
    const luz = forca * faixa(0, 0.1, p) * (1 + 0.6 * lampejo);
    const por = (obj, giro, escala, brilho) => {
      // A cabeça vem pela rota até a quebra e, dali, sai girada de `giro`.
      const a = m.angulo + giro;
      obj.position.set(
        m.x0 + Math.cos(m.angulo) * (s - corte) + Math.cos(a) * corte,
        m.y0 + Math.sin(m.angulo) * (s - corte) + Math.sin(a) * corte,
        -DISTANCIA,
      );
      obj.rotation.z = a;
      // A cauda cresce na entrada e encolhe um pouco depois da quebra.
      const c = m.cauda * escala * faixa(0, 0.16, p) * (1 - 0.3 * parte);
      obj.scale.set(c, m.cauda * escala * 0.125, 1);
      obj.material.opacity = clamp(luz * brilho);
      obj.visible = true;
    };
    por(m.inteiro, -m.abre, 1, 1 - faixa(0.72, 1, p));
    if (!m.abre || p < QUEBRA) m.pedaco.visible = false;
    else por(m.pedaco, m.abre, 0.72, 0.9 * faixa(QUEBRA, QUEBRA + 0.05, p) * (1 - faixa(0.62, 0.92, p)));
  }

  return {
    grupo,
    aplicarHora(e) {
      forca = clamp(Number(e?.breu) || 0);
    },
    chuva() {
      ritmo = 0.5;
      falta = Math.min(falta, 1.5);
    },
    // No aoQuadro do mundo: depois da câmera, antes do render.
    atualizar(dt) {
      if (forca < 0.05) {
        if (grupo.visible) {
          grupo.visible = false;
          meteoros.forEach(apagar);
        }
        return;
      }
      grupo.visible = true;
      if (!pronto) return;
      // Acompanha a câmera sem girar com ela: o olhar passeia e os meteoros ficam no céu.
      camera.getWorldPosition(grupo.position);
      falta -= dt;
      if (falta <= 0) {
        const meiaA = Math.tan(((camera.fov || 58) * Math.PI) / 360) * DISTANCIA;
        lancar(meiaA * (camera.aspect || 1), meiaA);
      }
      for (const m of meteoros) if (m.vivo) mover(m, dt);
    },
  };
}
