/* Livro em espaço de câmera. Uma unidade corresponde à largura da capa.
   O botão no palco preserva a navegação por teclado e a versão sem WebGL. */
export function criarLivro(mundo, botao, capa, indice, calmo, { lombada = 0x700f22, fita: corFita = 0xd51a2e, zoom = 1 }) {
  const preto = botao.classList.contains('livro-preto');
  const T = mundo.THREE;
  const gsap = window.gsap;
  const livro = new T.Group();
  livro.name = 'livro-' + indice;
  // No WebKit, o SVG no DOM pode mudar de tamanho entre a alocação
  // e o envio à GPU. Rasterize a capa do mistério em uma tela estável.
  let arte = capa;
  if (preto) {
    arte = document.createElement('canvas');
    arte.width = 710;
    arte.height = 1000;
    arte.getContext('2d').drawImage(capa, 0, 0, arte.width, arte.height);
  }
  const mapa = new T.Texture(arte);
  mapa.colorSpace = T.SRGBColorSpace;
  mapa.anisotropy = Math.min(4, mundo.renderer.capabilities.getMaxAnisotropy());
  mapa.needsUpdate = true;
  const proporcao = preto ? arte.width / arte.height : capa.naturalWidth / capa.naturalHeight;
  const recorte = new T.Vector2(Math.min(1, .71 / proporcao), Math.min(1, proporcao / .71)).divideScalar(zoom);
  const foco = capa.style.objectPosition.split(' ').map(n => n.endsWith('%') ? parseFloat(n) / 100 : .5);
  const u = {
    cetim: { value: new T.Color(corFita) },
    couro: { value: new T.Color(lombada) }, arte: { value: mapa }, recorte: { value: recorte },
    origem: { value: new T.Vector2((1 - recorte.x) * foco[0], (1 - recorte.y) * (1 - foco[1])) },
    tempo: { value: 0 }, brilho: { value: 0 }, cursor: { value: new T.Vector2() },
  };

  // Reflexos de duas fontes largas, calculados pela normal dos chanfros.
  // Evita renderizar o céu novamente para a refração de cada livro.
  function material(trecho) {
    return new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `
        varying vec3 p, n, olho;
        void main(){
          p = position;
          n = normalMatrix * normal;
          vec4 v = modelViewMatrix * vec4(position,1.);
          olho = -v.xyz;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `
        uniform vec3 couro, cetim;
        uniform sampler2D arte;
        uniform vec2 recorte, origem, cursor;
        uniform float tempo, brilho;
        varying vec3 p, n, olho;
        void main(){
          vec3 N = normalize(n), V = normalize(olho);
          vec3 R = reflect(-V,N);
          float fresnel = pow(1.-clamp(dot(N,V),0.,1.),3.);
          float luz = max(0.,dot(N,normalize(vec3(.65,.83,.6))));
          float faixa = R.x + .43*R.y - .27 + .12*sin(.85*tempo) - cursor.x*.34;
          float reflexo = exp(-32.*faixa*faixa);
          vec3 prata = vec3(.83,.92,1.);
          vec3 ouro = ${preto ? 'vec3(.008)' : 'vec3(1.,.73,.36)'};
          vec3 cor;
          ${trecho}
          gl_FragColor = vec4(cor,1.);
          #include <colorspace_fragment>
        }`,
    });
  }
  function parte(geo, mat, x, y, z) {
    const malha = new T.Mesh(geo, mat);
    malha.position.set(x,y,z);
    livro.add(malha);
    return malha;
  }
  const forma = new T.Shape();
  forma.moveTo(-.48,-.69);
  forma.lineTo(.446,-.69);
  forma.quadraticCurveTo(.486,-.69,.486,-.65);
  forma.lineTo(.486,.65);
  forma.quadraticCurveTo(.486,.69,.446,.69);
  forma.lineTo(-.48,.69);
  forma.closePath();
  const placa = new T.ExtrudeGeometry(forma, {
    depth: .014, bevelSize: .014, bevelThickness: .014, bevelSegments: 4, curveSegments: 6,
  });
  const vidro = material(`
    vec2 uv = p.xy * vec2(1.,.71) + .5;
    vec2 borda = vec2(.5,.704) - abs(p.xy);
    float d = min(borda.x,borda.y);
    vec3 tinta = texture2D(arte,origem + recorte*uv).rgb;
    float vinco = exp(-abs(p.x+.399)*125.);
    float filete = 1.-smoothstep(.001,.006,abs(d-.034));
    float canto = 1.-smoothstep(.095,.16,max(borda.x,borda.y));
    float metal = max(filete*(.32+.68*canto),canto*(1.-smoothstep(.005,.011,abs(borda.x+borda.y-.124))));
    cor = tinta*(1.12+.23*brilho-.55*vinco);
    cor += prata*(.044+.095*brilho)*reflexo;
    cor += prata*.14*exp(-abs(p.x+.386)*195.);
    cor = mix(cor, ouro*(.52+reflexo),metal*.82);
    float aro = 1.-smoothstep(.004,.021,d);
    cor = mix(cor,prata*(.05+.36*luz+.35*reflexo+.56*fresnel),aro*.84);
    cor += prata*(.36*fresnel+.6*pow(max(R.y,0.),16.));
  `);
  parte(placa,vidro,0,0,.093);
  parte(placa,vidro,0,0,-.107);
  parte(new T.BoxGeometry(.939,1.345,.182),material(`
    float f = p.z*430. + .16*sin(p.y*23.);
    float linhas = .76+.14*sin(f)+.06*sin(2.67*f);
    cor = vec3(.85,.69,.46)*linhas*(.42+.58*luz)*(.98-.38*pow(abs(p.z)/.091,4.));
  `),.004,0,0);
  const dorso = parte(new T.CylinderGeometry(.125,.125,1.402,48),material(`
    float fita = abs(abs(p.y)-.53);
    float metal = 1.-smoothstep(.003,.009,abs(fita-.023));
    cor = mix(couro*(.35+luz),ouro*(.5+luz),metal);
    cor += prata*(.19*reflexo+.17*fresnel+.28*pow(max(0.,R.z),38.));
  `),-.454,0,0);
  dorso.scale.x = .63;

  // Fita de cetim com a ponta recortada em V, presa entre as folhas.
  const fita = new T.PlaneGeometry(.075,.237,2,12);
  const pos = fita.attributes.position;
  for (let i=0; i<pos.count; i++) {
    const v = 1-fita.attributes.uv.getY(i);
    pos.setXYZ(i,pos.getX(i)+.017*v*v,-.237*v+(i%3===1 ? .033*v**8 : 0),.035*Math.sin(4*v));
  }
  fita.computeVertexNormals();
  const marcador = parte(fita,material(`
    cor = cetim*(.57+.43*luz+.24*sin(p.y*40.));
    cor += ouro*.36*(1.-smoothstep(.001,.005,abs(p.y+.165)));
  `),.265,-.65,0);

  const estado = { x:0, y:0, hover:0, entrada:calmo ? 1 : 0 };
  const alvoX = gsap.quickTo(estado,'x',{ duration:.42, ease:'power3.out' });
  const alvoY = gsap.quickTo(estado,'y',{ duration:.42, ease:'power3.out' });
  const realcar = (valor) => gsap.to(estado,{ hover:valor, duration:.48, ease:'power2.out', overwrite:'auto' });
  const sair = () => { alvoX(0); alvoY(0); realcar(0); };
  if (!calmo) gsap.to(estado,{ entrada:1, duration:1.2, ease:'power3.out' });
  botao.onpointerenter = () => realcar(1);
  let inicio;
  let arrastou = false;
  botao.onpointerdown = e => {
    arrastou = false;
    if (e.pointerType === 'mouse') return;
    inicio = [e.clientX, e.clientY];
    botao.setPointerCapture(e.pointerId);
    realcar(1);
  };
  botao.addEventListener('click', e => {
    if (arrastou && e.detail) e.stopImmediatePropagation();
    arrastou = false;
  }, true);
  botao.onpointermove = e => {
    if (inicio && Math.hypot(e.clientX-inicio[0], e.clientY-inicio[1]) > 9) arrastou = true;
    const r = botao.getBoundingClientRect();
    alvoX(T.MathUtils.clamp(2*(e.clientX-r.left)/r.width-1,-1,1));
    alvoY(T.MathUtils.clamp(2*(e.clientY-r.top)/r.height-1,-1,1));
  };
  botao.onpointerleave = sair;
  botao.onpointerup = botao.onpointercancel = e => { inicio = null; if (e.pointerType !== 'mouse') sair(); };
  botao.onfocus = () => { if (botao.matches(':focus-visible')) realcar(1); };
  botao.onblur = sair;
  const frase = botao.parentElement.querySelector('.livro-citacao');
  const ponta = new T.Vector3();
  const baseFita = marcador.position.y + pos.getY(pos.count-1);
  // A arte usa a resolução da tela mesmo quando a GPU reduz o canvas.
  // A perspectiva CSS tem o mesmo centro e distância focal da câmera 3D.
  const frente = document.createElement('span');
  frente.className = 'livro-arte';
  const reflexo = document.createElement('span');
  reflexo.className = 'livro-reflexo';
  frente.append(capa.cloneNode(), reflexo);
  // A fumaça e o título acompanham a capa sem passar pelo recorte da arte.
  const titulo = botao.querySelector('.livro-yourname');
  const fumaca = botao.querySelector('.livro-fumaca');
  let projecao = frente;
  if (titulo || fumaca) {
    projecao = document.createElement('span');
    projecao.className = 'livro-projecao';
    if (fumaca) projecao.append(fumaca);
    projecao.append(frente);
    if (titulo) projecao.append(titulo);
  }
  botao.append(projecao);
  let largura = 0;
  let pose;
  const medir = () => {
    const caixa = botao.getBoundingClientRect();
    largura = caixa.width;
    pose = mundo.retanguloParaPose(caixa,livro);
    const px = largura / pose.escala.x;
    botao.style.perspective = (-pose.posicao.z * px) + 'px';
    botao.style.perspectiveOrigin = (largura/2 - pose.posicao.x*px) + 'px ' +
      (caixa.height/2 + pose.posicao.y*px) + 'px';
  };
  const observador = new ResizeObserver(medir);
  observador.observe(botao.parentElement);
  const pararMedicao = mundo.aoRedimensionar(medir);
  botao.classList.add('livro-webgl');
  medir();
  mundo.camera.add(livro);
  let t = indice*1.7;
  const parar = mundo.aoQuadro(dt => {
    livro.visible = !document.documentElement.classList.contains('relendo') && !botao.classList.contains('livro-ausente');
    t += dt * (calmo ? .63 : 1);
    const onda = Math.sin(t*1.36) * (calmo ? .48 : 1);
    const escala = pose.escala.x;
    livro.position.copy(pose.posicao);
    const subida = .078*onda + .046*estado.hover;
    livro.position.y += escala*subida;
    livro.scale.setScalar(escala*estado.entrada*(1+(calmo ? .045 : .13)*estado.hover));
    livro.rotation.set(.042*onda+.11*estado.y, .052*Math.sin(t*.94)+.12*estado.x, 0);
    const fator = livro.scale.x / escala;
    projecao.style.transform = `translateY(${-largura*subida}px) rotateX(${-livro.rotation.x}rad) rotateY(${livro.rotation.y}rad) translateZ(${.121*largura*fator}px) scale(${fator})`;
    // O fundo de 220% percorria 120% da largura da capa.
    const vidro = 68 - estado.x*42 + Math.sin(t*.85)*14;
    reflexo.style.transform = 'translateX(' + (-vidro * 120 / 220) + '%)';
    marcador.rotation.z = .09*Math.sin(t*1.36-.7);
    if (frase) {
      // Projeta a ponta da fita no mesmo quadro, sem medir o DOM durante o voo.
      // Durante a entrada a frase acompanha apenas a subida, sem encolher.
      ponta.fromBufferAttribute(pos, pos.count-1)
        .applyQuaternion(marcador.quaternion).add(marcador.position)
        .applyQuaternion(livro.quaternion).multiplyScalar(livro.scale.x).add(livro.position);
      const delta = (ponta.y * livro.position.z / ponta.z - livro.position.y) / escala;
      const y = largura * (-subida - estado.entrada * (delta - baseFita * estado.entrada));
      frase.style.translate = '0 ' + y.toFixed(2) + 'px';
    }
    u.tempo.value = t;
    u.cursor.value.set(estado.x,estado.y);
    u.brilho.value = estado.hover;
  });
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    parar();
    observador.disconnect();
    pararMedicao();
    gsap.killTweensOf(estado);
    livro.removeFromParent();
    livro.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
    mapa.dispose();
  });
}
