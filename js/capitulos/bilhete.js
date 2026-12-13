// O papel abre sobre a cena, que continua montada para quem quiser repetir.
export function carta(raiz, api, id, final) {
  const dados = api.conteudo[id];
  const fundo = raiz.firstElementChild;
  const folha = document.createElement('section');
  folha.className = 'papel-cena';
  folha.hidden = true;
  folha.innerHTML = '<article tabindex="-1" data-lenis-prevent><header></header><div></div></article><footer><button>Recomeçar</button><button></button></footer>';
  const artigo = folha.querySelector('article');
  const [voltar, seguir] = folha.querySelectorAll('button');
  const corpo = artigo.querySelector('div');
  artigo.querySelector('header').textContent = id === 'poppy' ? '♥   Pra minha gatinha   ♥' : '23.12   /   No trem de volta';
  for (const {texto} of dados.blocos) {
    const p = document.createElement('p');
    p.textContent = texto;
    corpo.append(p);
  }
  raiz.append(folha);
  seguir.textContent = final ? 'Abrir a mão' : dados.fechar;
  seguir.onclick = () => {
    if (!final) return api.fechar();
    folha.hidden = true;
    final();
  };
  function abrir() {
    fundo.inert = true;
    folha.hidden = false;
    artigo.scrollTop = 0;
    artigo.focus({ preventScroll: true });
    api.progresso(final ? .8 : 1);
    api.som?.efeito?.('desenrolar');
  }
  function reiniciar() {
    folha.hidden = true;
    fundo.inert = false;
    fundo.querySelector('button:not([disabled])')?.focus({preventScroll:true});
    api.progresso(0);
  }
  return { abrir, reiniciar, voltar };
}
