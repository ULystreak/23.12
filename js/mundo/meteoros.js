/* ============================================================================
   METEOROS: a chuva que cai depois da carta do filme
   ============================================================================
   Quando o céu fica preto (o `breu` de hora.js, a partir da cena da mão), os
   meteoros cruzam o alto em diagonal, com cauda comprida, e no meio do caminho
   cada um se parte em dois. A cauda original se apaga no ponto de quebra
   enquanto os fragmentos azul e rosa se afastam em direções opostas.

   Como o cometa, ficam a 3,2 m da câmera e somados por cima das copas: elas
   fecham o túnel, e um meteoro de verdade no céu ficaria escondido. São três
   faixas por meteoro com um shader compartilhado, nenhuma passada de tela.

   Um lançamento a cada 2 a 4,5 s (1,3 a 2,1 s no yin-yang), de 1 a
   3 meteoros, com até 6, 4 ou 2 no céu ao mesmo tempo conforme o nível (alto,
   médio, baixo), sorteados por semente: a mesma chuva em toda abertura.
   No movimento reduzido: um por vez, lento, sem clarão. Só se parte no yin-yang.

   criarMeteoros(mundo, amb) → { grupo, aplicarHora(e), atualizar(dt), chuva() }
   ========================================================================== */

import { clamp, suave, semente } from '../nucleo/util.js';

const DISTANCIA = 3.2; // m à frente da câmera, a mesma do cometa
const QUEBRA = 0.4; // a fração do caminho em que ele se parte
const MAXIMO = { alto: 6, medio: 4, baixo: 2 }; // quantos no céu ao mesmo tempo
const COR_INTEIRO = [0.53, 0.77, 1.0];
const COR_ROSA = [1.0, 0.22, 0.54];
const COR_AZUL = [0.12, 0.72, 1.0];
const faixa = (a, b, x) => suave((x - a) / (b - a));

// A cabeça mantém o diâmetro quando a cauda nasce. Todas as distâncias
// são frações do comprimento da faixa, inclusive no eixo transversal.
const VERTICE = `
  varying vec2 vP;
  void main() {
    vP = vec2(.88-uv.x, (uv.y-.5)*.25);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`;
const FRAGMENTO = `
  uniform vec3 cor;
  uniform float alcance, luz, pulso, curva, fase;
  varying vec2 vP;
  float gauss(float x) { return exp(-x*x); }
  void main() {
    float x = vP.x;
    float y = vP.y - curva*x*x;
    float raio = length(vec2(x,y));
    float r = raio / (1. + .38*pulso);
    float t = clamp(x / max(.001, alcance),0.,1.);
    float cauda = smoothstep(-.012,.016,x)*(1.-t)*(1.-t);
    float eixo = y + .004*t*sin(14.*t-fase);
    float fita = gauss(eixo/(.006-.004*t));
    float nevoa = gauss(eixo/(.025+.032*t));
    float fio = gauss((eixo-.032*t)/.0023)+gauss((eixo+.023*t)/.002);
    vec3 violeta = vec3(.48,.24,1.);
    vec3 plasma = mix(cor,violeta,smoothstep(.05,.87,t)*.76);
    vec3 rgb = plasma*cauda*(.43*nevoa+.91*fita+.43*fio);
    rgb += cor*(.36*gauss(r/.047)+.85*gauss(r/.021));
    rgb += vec3(1.,.97,.93)*(1.35*gauss(r/.011)+.47*cauda*gauss(eixo/.0027));
    rgb += pulso*vec3(.88,.74,1.)*gauss(y/.0028)*gauss(x/.076);
    gl_FragColor = vec4(rgb,luz);
  }`;

export function criarMeteoros(mundo, amb) {
  const { THREE, cena, camera, renderer } = mundo;
  const sorte = semente(2312);

  const geometria = new THREE.PlaneGeometry(1, 1);
  geometria.translate(-.38, 0, 0);

  const grupo = new THREE.Group();
  grupo.name = 'meteoros';
  const malha = (cor) => {
    const m = new THREE.Mesh(
      geometria,
      new THREE.ShaderMaterial({
        vertexShader: VERTICE,
        fragmentShader: FRAGMENTO,
        uniforms: {
          cor: { value: new THREE.Vector3(...cor) },
          alcance: { value: 0 }, luz: { value: 0 }, pulso: { value: 0 },
          curva: { value: 0 }, fase: { value: 0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    m.renderOrder = -5;
    m.visible = false;
    grupo.add(m);
    return m;
  };
  const meteoros = Array.from({ length: MAXIMO.alto }, () => ({
    inteiro: malha(COR_INTEIRO), rosa: malha(COR_ROSA), azul: malha(COR_AZUL), vivo: false,
  }));
  cena.add(grupo);

  // Só caem depois de o programa compilar (sem engasgo no meio da cena), com guarda de 1,5 s.
  let pronto = false;
  const liberar = () => { pronto = true; };
  try {
    Promise.resolve(renderer.compileAsync?.(grupo, camera, cena)).then(liberar, liberar);
  } catch {
    liberar();
  }
  setTimeout(liberar, 1500);

  let forca = 0; // o breu da hora: 0 antes da mão, 1 com o céu preto
  let falta = 1.2; // s até o próximo lançamento
  let passagem = 0;
  let noMenu = false;

  function apagar(m) {
    m.vivo = false;
    m.inteiro.visible = false;
    m.rosa.visible = false;
    m.azul.visible = false;
  }

  /** Sorteia um lançamento: todos vêm do mesmo lado, quase paralelos, um atrás do outro. */
  function lancar(meiaL, meiaA) {
    const calmo = amb?.reduzido;
    const lado = sorte() < 0.5 ? -1 : 1;
    const queda = 0.45 + 0.3 * sorte(); // rad abaixo da horizontal
    const quantos = calmo || noMenu ? 1 : 1 + (sorte() < 0.6) + (sorte() < 0.3);
    const livres = meteoros.slice(0, calmo ? 1 : MAXIMO[amb?.nivel] || MAXIMO.baixo).filter((m) => !m.vivo);
    let atraso = 0;
    for (const m of livres.slice(0, quantos)) {
      // Em retrato a lua ocupa o centro. Alterna o arco acima dos livros
      // com a faixa livre abaixo da citação, mantendo a queda diagonal.
      const retrato = noMenu && meiaL < meiaA;
      const baixo = noMenu && passagem++ % 2 === 1;
      const variacao = sorte();
      const q = retrato ? Math.atan((baixo ? .15 : .138) * meiaA / meiaL)
        : queda + .12 * (variacao - .5);
      // O caminho cabe na faixa do céu: do alto da tela até pouco acima do meio.
      const caminho = retrato ? 2.18 * meiaL / Math.cos(q) : Math.min(2.6 * meiaL, (0.85 * meiaA) / Math.sin(q));
      const meioX = meiaL * (sorte() - .5) * (meiaL < meiaA ? .65 : 1.2);
      m.vivo = true;
      m.t = -atraso;
      m.dur = (2.6 + 1.2 * sorte()) * (calmo ? 2.4 : 1);
      m.angulo = lado > 0 ? -q : Math.PI + q;
      m.caminho = caminho;
      m.x0 = meioX - 0.5 * caminho * Math.cos(m.angulo);
      m.y0 = meiaA * (0.98 - 0.1 * sorte());
      m.cauda = Math.min(meiaA, 1.55 * meiaL) * (.79 + .22 * sorte());
      m.abre = calmo && !noMenu ? 0 : (0.29 + 0.09 * sorte()) * (sorte() < 0.5 ? -1 : 1); // rad que o pedaço rosa se afasta da rota
      if (retrato) {
        m.x0 = -lado * 1.09 * meiaL;
        m.y0 = meiaA * ((baixo ? -.074 : .86) + .045 * (variacao - .5));
        m.abre *= baixo ? .78 : .64;
        m.cauda *= .89;
      } else if (baixo) {
        // Na horizontal, cruza o intervalo entre as duas fileiras de livros.
        m.y0 = meiaA * (.22 + .08 * variacao);
        m.abre *= .82;
      }
      atraso += 0.3 + 0.5 * sorte();
    }
    if (noMenu) falta = calmo ? 9.2 + 3 * sorte() : 1.3 + .8 * sorte();
    else falta = calmo ? 14 + 10 * sorte() : 2 + 2.5 * sorte();
  }

  function mover(m, dt) {
    m.t += dt;
    if (m.t < 0) return;
    const p = m.t / m.dur;
    if (p >= 1) {
      apagar(m);
      return;
    }
    const s = p * (.86 + .14*p) * m.caminho;
    const corte = m.abre ? Math.max(0, s - QUEBRA * (.86 + .14*QUEBRA) * m.caminho) : 0; // quanto andou depois da quebra
    const lampejo = m.abre && !amb?.reduzido ? Math.exp(-(((p - QUEBRA) / 0.04) ** 2)) : 0; // o clarão da quebra
    const luz = forca * faixa(0, 0.1, p) * (1 + 0.8 * lampejo);
    // `passo`: quanto do caminho depois da quebra o pedaço anda (os soltos ficam para trás).
    const c = Math.cos(m.angulo), sen = Math.sin(m.angulo);
    const por = (obj, giro, escala, brilho, passo, solto) => {
      // O desvio cresce ao longo do voo. A faixa fica tangente à curva
      // e o shader reconstrói o caminho já percorrido a partir da cabeça.
      const andou = corte * passo;
      const k = giro * .32 / m.caminho;
      const desvio = andou * (giro * .77 + k * andou);
      const tangente = giro * .77 + 2 * k * andou;
      const frente = s - corte + andou;
      obj.position.set(m.x0 + c*frente - sen*desvio, m.y0 + sen*frente + c*desvio, -DISTANCIA);
      obj.rotation.z = m.angulo + Math.atan(tangente);
      const comprimento = m.cauda * escala;
      obj.scale.set(comprimento, comprimento * .25, 1);
      const u = obj.material.uniforms;
      u.alcance.value = Math.min(.88, (solto ? andou : frente) / comprimento);
      u.luz.value = clamp(luz * brilho);
      u.pulso.value = lampejo;
      u.curva.value = k * comprimento / Math.pow(1 + tangente*tangente, 1.5);
      u.fase.value = 7 * m.t;
      obj.visible = true;
    };
    const brilho = 1 - faixa(0.78, 1, p);
    if (!m.abre || p < QUEBRA) {
      por(m.inteiro, 0, 1, brilho, 1, false);
      return;
    }
    // A antiga cabeça fica no vértice enquanto o rastro se dissipa.
    const resto = 1 - faixa(QUEBRA, QUEBRA + (noMenu ? .055 : .19), p);
    if (resto > 0) por(m.inteiro, 0, 1, resto, 0, false);
    else m.inteiro.visible = false;
    const nasce = faixa(QUEBRA, QUEBRA + 0.025, p);
    por(m.azul, -m.abre, 1.08, nasce * brilho, 1, true);
    por(m.rosa, m.abre, 1, nasce * brilho, 0.95, true);
  }

  return {
    grupo,
    aplicarHora(e) {
      forca = clamp(Number(e?.breu) || 0);
    },
    chuva() {
      noMenu = true;
      falta = Math.min(falta, .35);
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
