const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");
const { carregarBasicos } = require("./auxiliares/carregar-modulos");

const musica = { titulo: "O Calhambeque", interprete: "Roberto Carlos", decada: "Anos 60", categoria: "Jovem Guarda" };

test("Unitário: três níveis automáticos, do mais vago ao mais forte", () => {
  const { Dicas } = carregarBasicos();
  const niveis = Dicas.niveis(musica);
  assert.equal(niveis.length, 3);
  assert.match(niveis[0], /Anos 60/);
  assert.match(niveis[0], /Jovem Guarda/);
  assert.match(niveis[1], /2 palavras e 12 letras/);
  assert.match(niveis[2], /começa com “C”/);
  assert.match(niveis[2], /sem contar o artigo/);
  assert.match(niveis[2], /cantor começa com “R”/);
});

test("Unitário: nenhum nível automático revela o título nem o cantor", () => {
  const { Dicas } = carregarBasicos();
  const todo = Dicas.textoAte(musica, 3).toLowerCase();
  assert.ok(todo.indexOf("calhambeque") === -1);
  assert.ok(todo.indexOf("roberto") === -1);
});

test("Unitário: dica do autor ocupa o nível 2 e as iniciais ficam no 3", () => {
  const { Dicas } = carregarBasicos();
  const niveis = Dicas.niveis(Object.assign({ dica: "Fala de um carro velho" }, musica));
  assert.equal(niveis[1], "Fala de um carro velho");
  assert.match(niveis[2], /começa com/);
});

test("Unitário: lista de dicas do autor substitui as automáticas", () => {
  const { Dicas } = carregarBasicos();
  const niveis = Dicas.niveis(Object.assign({ dicas: ["a", " ", "b"] }, musica));
  assert.equal(niveis.length, 2);
  assert.equal(niveis[1], "b");
});

test("Unitário: textoAte acumula as pistas reveladas", () => {
  const { Dicas } = carregarBasicos();
  assert.equal(Dicas.textoAte(musica, 1).split("\n").length, 1);
  assert.equal(Dicas.textoAte(musica, 2).split("\n").length, 2);
});

test("Unitário: detecta dica que cita título ou cantor", () => {
  const { Dicas, Catalogo } = carregarBasicos();
  assert.equal(Dicas.entregaResposta(Object.assign({ dica: "É do Roberto Carlos" }, musica)), true);
  assert.equal(Dicas.entregaResposta(Object.assign({ dica: "Fala de um carro velho" }, musica)), false);
  const analise = Catalogo.analisar([Object.assign({ dica: "Tem o calhambeque no refrão", pontos: 10, duracaoSegundos: 10, arquivo: "01.mp3" }, musica)]);
  assert.ok(analise.problemas.some((p) => /entrega a resposta/.test(p.texto)));
});

test("Unitário: campo dicas é mantido e vai para o código gerado", () => {
  const { Catalogo } = carregarBasicos();
  const codigo = Catalogo.gerarCodigo([Object.assign({ dicas: ["um", "dois"], pontos: 10, duracaoSegundos: 10, arquivo: "01.mp3" }, musica)], []);
  assert.match(codigo, /dicas: \["um","dois"\]/);
});

test("E2E: cada toque no D revela uma pista nova e depois esconde", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await N.usarListaSimples(pagina);
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await N.esperarEstado(pagina, "tocando");
    const linhas = async () => (await pagina.isVisible("#textoDica")) ? (await pagina.innerText("#textoDica")).split("\n").filter(Boolean).length : 0;
    assert.equal(await linhas(), 0);
    for (const esperado of [1, 2, 3]) {
      await pagina.keyboard.press("d");
      await pagina.waitForTimeout(150);
      assert.equal(await linhas(), esperado);
      assert.match(await pagina.innerText("#botaoDica"), new RegExp(`Dica ${esperado}/3`));
    }
    await pagina.keyboard.press("d");
    await pagina.waitForTimeout(150);
    assert.equal(await linhas(), 0);
    assert.doesNotMatch(await pagina.innerText("#botaoDica"), /\d\/\d/);
    assert.deepEqual(jogo.erros.filter((erro) => !/Failed to load resource|MEDIA_ELEMENT_ERROR|net::ERR/i.test(erro)), []);
  } finally {
    await jogo.fechar();
  }
});
