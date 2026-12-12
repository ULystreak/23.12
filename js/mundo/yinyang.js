/* ============================================================================
   YIN-YANG: a lua de partículas no céu do fim
   ============================================================================
   Milhares de pontos de luz desenham um yin-yang no alto do céu preto, com a
   cara da lua: a metade clara é densa, branca e quente, com manchas mais
   escuras como os mares; a metade escura é rara e cinza, como a parte da lua
   que o sol não pega; um clarão fino fecha o disco e cada metade guarda o olho
   da outra. O brilho respira e o símbolo gira lento.

   Desintegração: o dedo (ou o cursor) empurra os pontos que estão perto dele,
   que se espalham e douram, e voltam sem pressa quando ele se afasta. Um toque
   parado solta uma onda curta. Tudo é conta do vertex shader: o JS só escreve
   uniforms.

   Como os meteoros, fica a 3,2 m da câmera, acompanha a posição dela sem girar
   com o olhar e é somado por cima do que houver. Um THREE.Points só, uma
   chamada de desenho, nenhuma passada de tela. A amostra é sorteada por
   semente e em ordem aleatória: baixar o nível só encurta o trecho desenhado.

   Movimento reduzido: aparece por dissolvência e não gira; o dedo ainda
   espalha os pontos (é ela quem move), mais de leve e sem a onda.

   criarYinYang(mundo, amb) → { objeto, descartar() }
   ========================================================================== */

import { clamp, amortecer, semente, pxParaNdc } from '../nucleo/util.js';

const DISTANCIA = 3.2; // m à frente da câmera, a mesma dos meteoros
// Pontos, tamanho (px de CSS) e luz de cada ponto. Menos pontos pedem pontos
// maiores e mais acesos; muitos pedem luz baixa, senão a soma estoura em branco.
const NIVEIS = {
  alto: { pontos: 24000, tamanho: 2.4, luz: 0.45 },
  medio: { pontos: 16000, tamanho: 2.7, luz: 0.54 },
  baixo: { pontos: 9000, tamanho: 3, luz: 0.68 },
};
const ARO = 0.13; // a fração dos pontos que vai para o aro
const RARO = 0.3; // a metade escura aceita só esta fração dos sorteios
const OLHO = 0.16; // raio de cada olho (o disco tem raio 1)
const CHEGADA = 3.2; // s para as partículas se juntarem
const ONDA = 1.3; // s que dura a onda do toque parado
// O lugar no céu, em frações da meia altura e da meia largura da tela a 3,2 m:
// abaixo do contador, acima do meio. css/menu.css repete estas medidas no SVG.
const CENTRO_Y = 0.34;
const RAIO_ALTURA = 0.3;
const RAIO_LARGURA = 0.43;
const INTERATIVO = 'a, button, input, textarea, select, label, [role="button"], [data-acao], #mini, #inventario';

const VERTICE = /* glsl */ `
uniform float uTempo;
uniform float uJunta;
uniform float uGiro;
uniform float uRaio;
uniform float uPx;
uniform float uForca;
uniform float uLuz;
uniform vec2 uCentro;
uniform vec2 uPonteiro;
uniform vec3 uOnda; // xy no plano; z = idade em s (negativa: sem onda)
attribute vec4 aSorte;
attribute float aTom; // 0 metade escura, 1 metade clara, 2 clarão da borda
varying vec3 vCor;
varying float vLuz;

void main() {
  // A chegada: cada ponto sai de longe, com o seu atraso, e freia na forma.
  float k = clamp((uJunta - aSorte.x * 0.45) / 0.55, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  float ang = aSorte.y * 6.2832;
  vec3 longe = vec3(cos(ang), sin(ang), 0.0) * (1.5 + 2.2 * aSorte.z);
  longe.z = (aSorte.w - 0.5) * 1.5;
  vec3 p = mix(longe, position, k);
  // O giro do símbolo, mais um resto de volta que se desfaz na chegada.
  float g = uGiro + (1.0 - k) * 1.6;
  float c = cos(g);
  float s = sin(g);
  p.xy = mat2(c, s, -s, c) * p.xy;
  p.xy += 0.008 * vec2(sin(uTempo * 0.6 + ang), cos(uTempo * 0.5 + ang * 1.7));

  // Poucos pontos maiores flutuam sobre a poeira fina, em ritmos diferentes.
  float destaque = smoothstep(.946, 1., aSorte.w);
  float pulso = .5 + .5 * sin(ang + uTempo * (.8 + 1.4 * aSorte.x));
  float externo = smoothstep(.98, 1.32, length(position.xy));
  float fase = ang + uTempo * (.26 + .35 * aSorte.z);
  p.xy += k * (.016 * destaque + .08 * externo) * vec2(cos(fase), sin(1.3 * fase));

  vec2 q = uCentro + p.xy * uRaio;
  float z = p.z * uRaio;

  // O dedo: quem está perto sai para longe dele, cada um um pouco para o seu lado.
  vec2 d = q - uPonteiro;
  float dist = length(d) / uRaio;
  vec2 rumo = normalize(d / max(dist * uRaio, 1e-4) + 0.9 * vec2(cos(ang * 3.0), sin(ang * 3.0)));
  float f = uForca * exp(-dist * dist / 0.16);
  // A onda do toque parado: um anel que abre e se apaga.
  vec2 d2 = q - uOnda.xy;
  float r2 = length(d2) / uRaio;
  // x * x, não pow(x, 2.0): pow com base negativa é indefinido em GLSL ES.
  float ox = (r2 - uOnda.z * 1.5) / 0.16;
  float onda = uOnda.z < 0.0 ? 0.0
    : exp(-ox * ox) * max(0.0, 1.0 - uOnda.z / ${ONDA.toFixed(1)});
  q += rumo * f * uRaio * (0.25 + 0.6 * aSorte.z)
    + normalize(d2 + 1e-4) * onda * uRaio * 0.14 * (0.4 + aSorte.w);
  z += f * uRaio * (aSorte.w - 0.5) * 0.8;

  // As cores da lua: cinza na sombra, branco quente na luz; os espalhados douram.
  vec3 sombra = vec3(0.36, 0.58, 0.94);
  vec3 clara = vec3(0.84, 0.93, 1.0);
  vec3 ouro = vec3(1.0, 0.8, 0.5);
  vec3 cor = aTom < 0.5 ? sombra : clara;
  vCor = mix(cor, ouro, clamp(f * 1.4 + onda, 0.0, 1.0) * 0.8);

  // Os mares: manchas largas e fixas no desenho (giram com ele), só na metade clara.
  float mar = sin(position.x * 4.3 + 1.7) * sin(position.y * 5.1 - 0.6)
    + 0.6 * sin(position.x * 9.7 - position.y * 7.3 + 2.4);
  float manchas = aTom > 0.5 && aTom < 1.5 ? 1.0 - 0.34 * smoothstep(0.1, 0.9, mar) : 1.0;
  float tom = aTom < 0.5 ? 0.42 : (aTom < 1.5 ? 0.85 : 0.7);
  float brilho = destaque * (.34 + .66 * pulso);
  vCor = mix(vCor, vec3(.88,.96,1.), brilho * .72);
  float poeira = tom * manchas * (.3 + .65 * aSorte.w);
  vLuz = uLuz * (poeira + 2.3 * brilho + .38 * externo)
    * mix(.36, 1., k) * (1. + .85 * f + .55 * onda);

  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, z - ${DISTANCIA.toFixed(1)}, 1.0);
  gl_PointSize = uPx * (.75 + .48 * aSorte.z + 1.8 * brilho + .55 * externo) * (1. + .65 * f);
}
`;

const FRAGMENTO = /* glsl */ `
varying vec3 vCor;
varying float vLuz;

void main() {
  vec2 uv = gl_PointCoord * 2. - 1.;
  float r2 = dot(uv, uv);
  float nucleo = exp(-18. * r2);
  float halo = .24 * max(0., exp(-3.8 * r2) - .023);
  gl_FragColor = vec4(vCor, min(1., (nucleo + halo) * vLuz));
}
`;

/** De que metade é o ponto (x, y) do disco de raio 1: 1 clara, 0 escura. Cada olho é da outra. */
function metade(x, y) {
  const cima = Math.hypot(x, y - 0.5);
  const baixo = Math.hypot(x, y + 0.5);
  if (cima < OLHO) return 0;
  if (baixo < OLHO) return 1;
  if (cima < 0.5) return 1;
  if (baixo < 0.5) return 0;
  return x < 0 ? 1 : 0;
}

/** Sorteia `n` pontos na forma: posição (com leve espessura), quatro sortes e o tom. */
function amostrar(n) {
  const sorte = semente(2312);
  const posicao = new Float32Array(n * 3);
  const sortes = new Float32Array(n * 4);
  const tom = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let x;
    let y;
    let t;
    if (sorte() < ARO) {
      const a = sorte() * Math.PI * 2;
      // O clarão: cheio na borda e cada vez mais raro para fora dela.
      const r = 0.985 + 0.42 * sorte() ** 2.6;
      x = Math.cos(a) * r;
      y = Math.sin(a) * r;
      t = 2;
    } else {
      // Rejeição: uniforme no disco, e a metade escura recusa a maior parte.
      do {
        x = 2 * sorte() - 1;
        y = 2 * sorte() - 1;
        t = metade(x, y);
      } while (x * x + y * y > 0.96 || (t === 0 && sorte() > RARO));
    }
    posicao.set([x, y, (sorte() - 0.5) * 0.07], i * 3);
    sortes.set([sorte(), sorte(), sorte(), sorte()], i * 4);
    tom[i] = t;
  }
  return { posicao, sortes, tom };
}

export function criarYinYang(mundo, amb) {
  const { THREE, cena, camera, renderer, tamanho } = mundo;
  const gsap = window.gsap;
  const calmo = !!amb?.reduzido;
  let nivel = NIVEIS[amb?.nivel] || NIVEIS.baixo;

  const limite = amb?.toque ? 7800 : 18000;
  const { posicao, sortes, tom } = amostrar(Math.min(nivel.pontos, limite));
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.BufferAttribute(posicao, 3));
  geometria.setAttribute('aSorte', new THREE.BufferAttribute(sortes, 4));
  geometria.setAttribute('aTom', new THREE.BufferAttribute(tom, 1));

  const u = {
    uTempo: { value: 0 },
    uAparece: { value: 0 },
    uJunta: { value: calmo ? 1 : 0 },
    uGiro: { value: 0 },
    uRaio: { value: 1 },
    uPx: { value: 1 },
    uForca: { value: 0 },
    uLuz: { value: 0 },
    uCentro: { value: new THREE.Vector2() },
    uPonteiro: { value: new THREE.Vector2() },
    uOnda: { value: new THREE.Vector3(0, 0, -1) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: VERTICE,
    fragmentShader: FRAGMENTO,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const objeto = new THREE.Points(geometria, material);
  objeto.name = 'yinyang';
  objeto.renderOrder = -4; // logo depois dos meteoros
  objeto.frustumCulled = false;
  objeto.visible = false;
  cena.add(objeto);

  // A superfície acompanha a rotação dos pontos. A luz vem sempre do alto à esquerda.
  const lunar = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vP;
      uniform vec2 uCentro;
      uniform float uRaio;
      void main() {
        vP = position.xy;
        vec3 pos = vec3(uCentro + vP * uRaio, -${DISTANCIA.toFixed(1)});
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.);
      }`,
    fragmentShader: `
      varying vec2 vP;
      uniform float uGiro, uJunta, uRaio, uForca, uAparece;
      uniform vec2 uCentro, uPonteiro;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
        q += dot(q,q.yzx + 33.33);
        return fract((q.x+q.y)*q.z);
      }
      float ruido(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main() {
        float r = length(vP);
        if (r >= 1.94) discard; // além do halo, a opacidade já é zero
        float d = max(0.,r-1.);
        float halo = (.52*exp(-16.*d)+.24*exp(-2.7*d))*(1.-smoothstep(1.52,1.94,r));
        vec3 cor = vec3(.44,.66,1.);
        float alfa = halo;
        if (r < 1.01) {
          float c = cos(uGiro), s = sin(uGiro);
          vec2 p = mat2(c,-s,s,c)*vP;
          float cima = length(p-vec2(0,.5)), baixo = length(p+vec2(0,.5));
          float curva = p.y > 0. ? min(p.x,cima-.5) : max(p.x,.5-baixo);
          float yin = 1.-smoothstep(-.008,.008,max(min(curva,baixo-.16),.16-cima));
          float z = sqrt(max(0.,1.-r*r));
          vec3 n = vec3(vP,z);
          float luz = max(0.,dot(n,normalize(vec3(-.48,.55,.83))));
          vec2 uv = p*5./(1.+z);
          float mar = ruido(uv)+.55*ruido(uv*2.8)+.29*ruido(uv*8.)+.17*ruido(uv*26.);
          float rocha = .67+.32*smoothstep(.74,1.26,mar)+.09*(ruido(uv*49.)-.5);
          vec3 base = mix(vec3(.085,.15,.29),vec3(.73,.79,.9),yin);
          cor = base*rocha*(.47+.53*luz)+vec3(.34,.56,1.)*(.07+.52*pow(1.-z,4.));
          float borda = smoothstep(.988,1.01,r);
          cor = mix(cor,vec3(.44,.66,1.),borda);
          alfa = mix(1.,halo,borda);
        }
        vec2 dedo = vP-(uPonteiro-uCentro)/uRaio;
        alfa *= 1.-uForca*exp(-dot(dedo,dedo)/.16);
        gl_FragColor = vec4(cor,alfa*uAparece*smoothstep(.52,1.,uJunta));
      }`,
  });
  const disco = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 3.9), lunar);
  disco.frustumCulled = false;
  disco.renderOrder = -4.5;
  objeto.add(disco);

  /* ---- o dedo ------------------------------------------------------------------ */

  const alvo = { x: 0, y: 0 }; // px de tela
  let perto = false; // há dedo ou cursor empurrando
  let dedo = null; // { id, x, y, t, andou }: o toque em curso
  let ondaEm = null; // { x, y } em px: a onda pedida, lida no próximo quadro

  const apontar = (e) => {
    alvo.x = e.clientX;
    alvo.y = e.clientY;
  };
  const aoApertar = (e) => {
    if (!e.isPrimary || (e.target instanceof Element && e.target.closest(INTERATIVO))) return;
    dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), andou: false };
    apontar(e);
    perto = true;
  };
  const aoMover = (e) => {
    if (e.pointerType === 'mouse') {
      apontar(e);
      perto = true;
    } else if (dedo && e.pointerId === dedo.id) {
      apontar(e);
    }
    if (dedo && e.pointerId === dedo.id && Math.hypot(e.clientX - dedo.x, e.clientY - dedo.y) > 10) dedo.andou = true;
  };
  const aoSoltar = (e) => {
    if (!dedo || e.pointerId !== dedo.id) return;
    // Toque parado e curto: a onda. O cancelamento do sistema não solta nada.
    if (!calmo && e.type === 'pointerup' && !dedo.andou && performance.now() - dedo.t < 450) ondaEm = { x: e.clientX, y: e.clientY };
    if (e.pointerType !== 'mouse') perto = false;
    dedo = null;
  };
  const aoSair = (e) => {
    if (e.pointerType === 'mouse') perto = false;
  };
  const ouvintes = [
    [window, 'pointerdown', aoApertar, { passive: true, capture: true }],
    [window, 'pointermove', aoMover, { passive: true }],
    [window, 'pointerup', aoSoltar, { passive: true }],
    [window, 'pointercancel', aoSoltar, { passive: true }],
    [document.documentElement, 'pointerleave', aoSair, { passive: true }],
  ];
  for (const [alvoDoOuvinte, tipo, fn, op] of ouvintes) alvoDoOuvinte.addEventListener(tipo, fn, op);

  /* ---- o quadro ---------------------------------------------------------------- */

  const estado = { junta: calmo ? 1 : 0, aparece: 0 };
  let tempo = 0;
  let forca = 0;

  function atualizar(dt) {
    if (!objeto.visible) return;
    // Acompanha a câmera sem girar com ela, como os meteoros.
    camera.getWorldPosition(objeto.position);
    const meiaA = Math.tan(((camera.fov || 58) * Math.PI) / 360) * DISTANCIA;
    const meiaL = meiaA * (camera.aspect || 1);
    const raio = Math.min(RAIO_LARGURA * meiaL, RAIO_ALTURA * meiaA);
    u.uRaio.value = raio;
    u.uCentro.value.set(0, CENTRO_Y * meiaA);
    // O ponto acompanha o tamanho do símbolo na tela (112 px de raio no iPhone).
    const raioPx = (raio / meiaA) * 0.5 * tamanho.altura;
    u.uPx.value = nivel.tamanho * tamanho.dpr * clamp(raioPx / 112, 0.8, 1.8);
    u.uJunta.value = estado.junta;
    // Antes desse ponto o smoothstep do disco é zero. As partículas seguem visíveis.
    disco.visible = estado.junta > .52 && estado.aparece > 0;

    if (calmo) {
      u.uLuz.value = nivel.luz * estado.aparece;
    } else {
      tempo += dt;
      u.uTempo.value = tempo;
      u.uGiro.value = -0.07 * tempo; // uma volta a cada minuto e meio
      u.uLuz.value = nivel.luz * estado.aparece * (0.9 + 0.1 * Math.sin(0.7 * tempo));
    }

    u.uAparece.value = estado.aparece;
    u.uLuz.value *= 1 - (amb?.toque ? .23 : .34) * estado.junta;

    const noPlano = (px, py, v) => {
      const ndc = pxParaNdc(px, py, tamanho.largura, tamanho.altura);
      return v.set(ndc.x * meiaL, ndc.y * meiaA);
    };
    const p = u.uPonteiro.value;
    if (forca < 0.02) noPlano(alvo.x, alvo.y, p); // dedo novo: nasce no lugar, sem varrer a tela
    else {
      const x = p.x;
      const y = p.y;
      noPlano(alvo.x, alvo.y, p);
      p.set(amortecer(x, p.x, 14, dt), amortecer(y, p.y, 14, dt));
    }
    // Espalha depressa e volta devagar.
    forca = amortecer(forca, perto ? (calmo ? 0.5 : 1) : 0, perto ? 7 : 1.8, dt);
    u.uForca.value = forca;

    const onda = u.uOnda.value;
    if (ondaEm) {
      const ndc = pxParaNdc(ondaEm.x, ondaEm.y, tamanho.largura, tamanho.altura);
      onda.set(ndc.x * meiaL, ndc.y * meiaA, 0);
      ondaEm = null;
    } else if (onda.z >= 0) {
      onda.z += dt;
      if (onda.z > ONDA) onda.z = -1;
    }
  }
  const pararQuadro = mundo.aoQuadro(atualizar);

  // A qualidade só desce: o trecho desenhado encurta e os pontos crescem.
  const pararNivel = mundo.aoMudarNivel((nome) => {
    const novo = NIVEIS[nome];
    if (!novo || novo.pontos >= nivel.pontos) return;
    nivel = novo;
    geometria.setDrawRange(0, Math.min(novo.pontos, limite));
  });

  // Só aparece depois de o programa compilar (sem engasgo), com guarda de 1,5 s.
  let vivo = true;
  let entrou = false;
  const entrar = () => {
    if (!vivo || entrou) return;
    entrou = true;
    objeto.visible = true;
    if (!calmo) gsap.to(estado, { junta: 1, duration: CHEGADA, ease: 'none' });
    gsap.to(estado, { aparece: 1, duration: 1.2, ease: 'none' });
  };
  try {
    Promise.resolve(renderer.compileAsync?.(objeto, camera, cena)).then(entrar, entrar);
  } catch {
    entrar();
  }
  const guarda = setTimeout(entrar, 1500);

  return {
    objeto,
    descartar() {
      vivo = false;
      clearTimeout(guarda);
      gsap.killTweensOf(estado);
      pararQuadro();
      pararNivel();
      for (const [alvoDoOuvinte, tipo, fn, op] of ouvintes) alvoDoOuvinte.removeEventListener(tipo, fn, op);
      cena.remove(objeto);
      geometria.dispose();
      material.dispose();
      disco.geometry.dispose();
      lunar.dispose();
    },
  };
}
