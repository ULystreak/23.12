/* ============================================================================
   METEOROS: a chuva que cai depois da carta do filme
   ============================================================================
   Quando o céu fica preto (o `breu` de hora.js, a partir da cena da mão), os
   meteoros cruzam o alto em diagonal, com cauda comprida, e no meio do caminho
   cada um se parte como o cometa do filme: o azul segue quase na rota, um
   pedaço rosa se solta para um lado e vai abrindo até o fim, com a cauda dele
   nascendo no ponto da quebra, e um estilhaço menor, alaranjado, sai para o
   outro lado e se apaga antes. Irmãos pequenos do cometa da alameda.

   Como o cometa, ficam a 3,2 m da câmera e somados por cima das copas: elas
   fecham o túnel, e um meteoro de verdade no céu ficaria escondido. São três
   faixas por meteoro com uma textura só (256 × 32), nenhuma passada de tela.

   Um lançamento a cada 2 a 4,5 s (a metade no céu do fim, com chuva()), de 1 a
   3 meteoros, com até 6, 4 ou 2 no céu ao mesmo tempo conforme o nível (alto,
   médio, baixo), sorteados por semente: a mesma chuva em toda abertura.
   No movimento reduzido: um só, raro e lento, que não se parte.

   criarMeteoros(mundo, amb) → { grupo, aplicarHora(e), atualizar(dt), chuva() }
   ========================================================================== */

import { clamp, suave, semente } from '../nucleo/util.js';

const DISTANCIA = 3.2; // m à frente da câmera, a mesma do cometa
const QUEBRA = 0.4; // a fração do caminho em que ele se parte
const MAXIMO = { alto: 6, medio: 4, baixo: 2 }; // quantos no céu ao mesmo tempo
const COR_INTEIRO = 0xcfe2ff;
const COR_PEDACO = 0xff9fc4;
const COR_ESTILHACO = 0xffc9a0;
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
  const meteoros = Array.from({ length: MAXIMO.alto }, () => ({
    inteiro: malha(COR_INTEIRO), pedaco: malha(COR_PEDACO), estilhaco: malha(COR_ESTILHACO), vivo: false,
  }));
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
    m.estilhaco.visible = false;
  }

  /** Sorteia um lançamento: todos vêm do mesmo lado, quase paralelos, um atrás do outro. */
  function lancar(meiaL, meiaA) {
    const calmo = amb?.reduzido;
    const lado = sorte() < 0.5 ? -1 : 1;
    const queda = 0.45 + 0.3 * sorte(); // rad abaixo da horizontal
    const quantos = calmo ? 1 : 1 + (sorte() < 0.6) + (sorte() < 0.3);
    const livres = meteoros.slice(0, calmo ? 1 : MAXIMO[amb?.nivel] || MAXIMO.baixo).filter((m) => !m.vivo);
    let atraso = 0;
    for (const m of livres.slice(0, quantos)) {
      const q = queda + 0.12 * (sorte() - 0.5);
      // O caminho cabe na faixa do céu: do alto da tela até pouco acima do meio.
      const caminho = Math.min(2.6 * meiaL, (0.85 * meiaA) / Math.sin(q));
      const meioX = meiaL * (1.2 * sorte() - 0.6);
      m.vivo = true;
      m.t = -atraso;
      m.dur = (2.6 + 1.2 * sorte()) * (calmo ? 2.4 : 1);
      m.angulo = lado > 0 ? -q : Math.PI + q;
      m.caminho = caminho;
      m.x0 = meioX - 0.5 * caminho * Math.cos(m.angulo);
      m.y0 = meiaA * (0.98 - 0.1 * sorte());
      m.cauda = meiaA * (0.42 + 0.2 * sorte());
      m.abre = calmo ? 0 : (0.2 + 0.12 * sorte()) * (sorte() < 0.5 ? -1 : 1); // rad que o pedaço rosa se afasta da rota
      atraso += 0.3 + 0.5 * sorte();
    }
    falta = calmo ? 14 + 10 * sorte() : (2 + 2.5 * sorte()) * ritmo;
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
    const lampejo = m.abre ? Math.exp(-(((p - QUEBRA) / 0.04) ** 2)) : 0; // o clarão da quebra
    const luz = forca * faixa(0, 0.1, p) * (1 + 0.8 * lampejo);
    // `passo`: quanto do caminho depois da quebra o pedaço anda (os soltos ficam para trás).
    const por = (obj, giro, escala, brilho, passo, solto) => {
      // A cabeça vem pela rota até a quebra e, dali, sai girada de `giro`.
      const a = m.angulo + giro;
      const andou = corte * passo;
      obj.position.set(
        m.x0 + Math.cos(m.angulo) * (s - corte) + Math.cos(a) * andou,
        m.y0 + Math.sin(m.angulo) * (s - corte) + Math.sin(a) * andou,
        -DISTANCIA,
      );
      obj.rotation.z = a;
      // A cauda cresce na entrada; a de um pedaço solto nasce na quebra e cresce com o que ele andou.
      let c = m.cauda * escala * faixa(0, 0.16, p);
      if (solto) c = Math.min(c, andou + 0.04 * m.cauda);
      obj.scale.set(c, m.cauda * escala * 0.16, 1);
      obj.material.opacity = clamp(luz * brilho);
      obj.visible = true;
    };
    por(m.inteiro, -0.3 * m.abre, 1, 1 - faixa(0.8, 1, p), 1, false);
    if (!m.abre || p < QUEBRA) {
      m.pedaco.visible = false;
      m.estilhaco.visible = false;
      return;
    }
    const nasce = faixa(QUEBRA, QUEBRA + 0.04, p);
    por(m.pedaco, m.abre, 0.8, nasce * (1 - faixa(0.8, 1, p)), 0.86, true);
    por(m.estilhaco, -1.5 * m.abre, 0.45, 0.85 * nasce * (1 - faixa(0.58, 0.82, p)), 0.6, true);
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
