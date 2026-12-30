const test = require("node:test");
const assert = require("node:assert/strict");
const { carregarBasicos } = require("./auxiliares/carregar-modulos");

const simples = (valor) => JSON.parse(JSON.stringify(valor));

test("Placar: soma, desfaz e classifica com empate", () => {
  const { Placar } = carregarBasicos();
  Placar.adicionar(1, 10, 0, "acerto");
  Placar.adicionar(2, 10, 0, "acerto");
  Placar.adicionar(3, 5, 1, "acerto");
  Placar.adicionar(3, -2, 1, "penalidade-cantor");
  const lista = Placar.classificacao();
  assert.equal(lista[0].mesa, 1);
  assert.equal(lista[0].posicao, 1);
  assert.equal(lista[1].posicao, 1);
  assert.equal(lista[2].posicao, 3);
  assert.equal(Placar.pontosDaMesa(3), 3);
  const desfeito = Placar.desfazerUltimo();
  assert.equal(desfeito.tipo, "penalidade-cantor");
  assert.equal(Placar.pontosDaMesa(3), 5);
});

test("Placar: desfazer sem histórico devolve nulo", () => {
  const { Placar } = carregarBasicos();
  assert.equal(Placar.desfazerUltimo(), null);
  assert.equal(Placar.ultimo(), null);
});

test("Placar: exportar e importar preservam o estado; dados inválidos reiniciam", () => {
  const { Placar, CONFIGURACAO } = carregarBasicos();
  Placar.adicionar(4, 7, 2, "acerto", true);
  const copia = Placar.exportar();
  Placar.reiniciar();
  assert.equal(Placar.pontosDaMesa(4), 0);
  Placar.importar(copia);
  assert.equal(Placar.pontosDaMesa(4), 7);
  assert.equal(Placar.ultimo().coringa, true);
  Placar.importar({ pontosPorMesa: [1, 2], historico: [] });
  assert.equal(Placar.exportar().pontosPorMesa.length, CONFIGURACAO.quantidadeMesas);
  assert.equal(Placar.pontosDaMesa(1), 0);
  Placar.importar(null);
  assert.equal(Placar.exportar().historico.length, 0);
});

test("Mesas: rótulo, apelido e cor padrão", () => {
  const { Mesas } = carregarBasicos();
  assert.equal(Mesas.rotulo(5), "Mesa 5");
  assert.equal(Mesas.apelido(5), "mesa 5");
  assert.match(Mesas.cor(1), /^#[0-9a-f]{6}$/i);
  assert.equal(Mesas.cor(1), Mesas.cor(13));
});

test("Mesas: nomes salvos aparecem no rótulo", () => {
  const { Mesas, CONFIGURACAO } = carregarBasicos((armazenamento) => {
    armazenamento.setItem("bingoMusical.mesas.v1", JSON.stringify({ nomes: ["", "Os Boêmios"], cores: [] }));
  });
  assert.equal(CONFIGURACAO.chaveMesas, "bingoMusical.mesas.v1");
  assert.equal(Mesas.rotulo(2), "Mesa 2 – Os Boêmios");
  assert.equal(Mesas.paraMesa(2), "para Os Boêmios");
  assert.equal(Mesas.paraMesa(1), "para a mesa 1");
});

test("Armazenamento: JSON corrompido não quebra", () => {
  const { Armazenamento } = carregarBasicos((armazenamento) => {
    armazenamento.setItem("x", "{não é json");
  });
  assert.equal(Armazenamento.carregar("x"), null);
  assert.equal(Armazenamento.carregar("inexistente"), null);
});

test("Catálogo: 50 músicas válidas, arquivos únicos e sequenciais", () => {
  const { MUSICAS } = carregarBasicos();
  assert.equal(MUSICAS.length, 50);
  const arquivos = new Set(MUSICAS.map((m) => m.arquivo));
  assert.equal(arquivos.size, 50);
  MUSICAS.forEach((musica, indice) => {
    assert.equal(musica.arquivo, `${String(indice + 1).padStart(2, "0")}.mp3`);
    assert.ok(musica.titulo && musica.interprete);
    assert.ok(["Anos 50", "Anos 60", "Anos 70", "Anos 80"].includes(musica.decada), musica.titulo);
    assert.ok(musica.duracaoSegundos >= 3 && musica.pontos >= 1);
    if (musica.especial) {
      assert.ok(["dobro", "relampago", "surpresa", "karaoke"].includes(musica.especial));
    }
  });
});

test("Catálogo: só músicas em português (sem títulos conhecidos em inglês)", () => {
  const { MUSICAS, MUSICAS_DESEMPATE } = carregarBasicos();
  const proibidos = ["Twist and Shout", "Dancing Queen", "Billie Jean", "Stayin", "Survive", "Y.M.C.A", "Rock Around", "Take My Eyes", "Twist Again"];
  MUSICAS.concat(MUSICAS_DESEMPATE).forEach((musica) => {
    proibidos.forEach((termo) => assert.ok(!musica.titulo.includes(termo), musica.titulo));
  });
});

test("Catálogo: distribuição de especiais e de décadas", () => {
  const { MUSICAS } = carregarBasicos();
  const contagem = (campo, valor) => MUSICAS.filter((m) => m[campo] === valor).length;
  assert.ok(contagem("especial", "relampago") >= 5);
  assert.ok(contagem("especial", "dobro") >= 5);
  assert.ok(contagem("especial", "surpresa") >= 5);
  ["Anos 50", "Anos 60", "Anos 70", "Anos 80"].forEach((decada) => assert.ok(contagem("decada", decada) >= 1, decada));
});

test("Catálogo: salvar normaliza, descarta vazias e persiste; restaurar volta ao padrão", () => {
  const { Catalogo, MUSICAS, localStorage } = carregarBasicos();
  const padrao = MUSICAS.length;
  const ok = Catalogo.salvar([
    { titulo: "  Teste  ", interprete: "Alguém", decada: "Anos 99", duracaoSegundos: "abc", pontos: -4, especial: "inventado" },
    { titulo: "", interprete: "Sem título" }
  ]);
  assert.equal(ok, true);
  assert.equal(MUSICAS.length, 1);
  assert.equal(MUSICAS[0].titulo, "Teste");
  assert.equal(MUSICAS[0].decada, "Anos 70");
  assert.equal(MUSICAS[0].duracaoSegundos, 20);
  assert.equal(MUSICAS[0].pontos, 10);
  assert.equal(MUSICAS[0].especial, undefined);
  assert.equal(MUSICAS[0].arquivo, "01.mp3");
  assert.ok(localStorage.getItem("bingoMusical.musicas.v1"));
  assert.equal(Catalogo.salvar([{ titulo: "", interprete: "" }]), false);
  Catalogo.restaurarPadrao();
  assert.equal(MUSICAS.length, padrao);
  assert.equal(localStorage.getItem("bingoMusical.musicas.v1"), null);
});

test("Catálogo: lista salva inválida é ignorada ao carregar", () => {
  const { MUSICAS } = carregarBasicos((armazenamento) => {
    armazenamento.setItem("bingoMusical.musicas.v1", JSON.stringify([{ titulo: "sem intérprete" }]));
  });
  assert.equal(MUSICAS.length, 50);
});

test("Configuração: regras de pontuação combinam com o combinado", () => {
  const { CONFIGURACAO, DESAFIOS_SURPRESA } = carregarBasicos();
  assert.equal(CONFIGURACAO.pontosPerdidosPorErro, 3);
  assert.equal(CONFIGURACAO.pontosPerdidosPorAjuda, 2);
  assert.equal(CONFIGURACAO.pontosPerdidosCantor, 2);
  assert.equal(CONFIGURACAO.pontosBonusCantor, 3);
  assert.equal(CONFIGURACAO.segundosDeAjuda, 5);
  assert.equal(CONFIGURACAO.multiplicadorCoringa, 2);
  assert.ok(CONFIGURACAO.quantidadeMesas >= CONFIGURACAO.quantidadeMinimaMesas);
  assert.ok(CONFIGURACAO.quantidadeMesas <= CONFIGURACAO.quantidadeMaximaMesas);
  assert.equal(DESAFIOS_SURPRESA.length, 4);
});

test("Troféus: sem histórico não há troféus", () => {
  const { Trofeus } = carregarBasicos();
  assert.deepEqual(simples(Trofeus.calcular([], 5)), []);
});

test("Troféus: Ouvido de Ouro, Coragem e Virada do Jogo", () => {
  const { Trofeus } = carregarBasicos();
  const historico = [
    { mesa: 1, pontos: 40, indiceMusica: 0, tipo: "acerto" },
    { mesa: 2, pontos: 10, indiceMusica: 1, tipo: "acerto" },
    { mesa: 2, pontos: 10, indiceMusica: 2, tipo: "acerto" },
    { mesa: 2, pontos: 10, indiceMusica: 3, tipo: "acerto" },
    { mesa: 2, pontos: 5, indiceMusica: 4, tipo: "microfone" },
    { mesa: 2, pontos: 10, indiceMusica: 5, tipo: "acerto" },
    { mesa: 2, pontos: 10, indiceMusica: 6, tipo: "acerto" },
    { mesa: 1, pontos: 0, indiceMusica: 6, tipo: "microfone-falhou" }
  ];
  const trofeus = Trofeus.calcular(historico, 3);
  const titulos = trofeus.map((t) => t.titulo);
  assert.ok(titulos.includes("Ouvido de Ouro"));
  assert.ok(titulos.includes("Coragem"));
  assert.deepEqual(simples(trofeus.find((t) => t.titulo === "Ouvido de Ouro").mesas), [2]);
});

test("Troféus: desempate não entra na conta", () => {
  const { Trofeus } = carregarBasicos();
  const trofeus = Trofeus.calcular([{ mesa: 1, pontos: 1, indiceMusica: 0, tipo: "desempate" }], 2);
  assert.deepEqual(simples(trofeus), []);
});

test("Narrador: listarMesas e final", () => {
  const { Narrador } = carregarBasicos();
  assert.equal(Narrador.listarMesas([1]), "1");
  assert.equal(Narrador.listarMesas([1, 2, 3]), "1, 2 e 3");
  assert.match(Narrador.final([3], 50).titulo, /campeã/);
  assert.equal(Narrador.final([1, 2], 30).titulo, "Temos um empate!");
  assert.match(Narrador.final([], 0).titulo, /Fim de jogo/);
});

test("Narrador: acerto, erro de cantor mostra só o cantor certo e a perda", () => {
  const { Narrador } = carregarBasicos();
  const resultado = Narrador.acerto({ mesa: 2, pontos: 10, cantorAcertou: false, penalidadeCantor: 2, cantorCerto: "Roberto Carlos", sequencia: 1 });
  assert.match(resultado.detalhe, /menos 2 por errar o cantor/);
  assert.match(resultado.detalhe, /O cantor era Roberto Carlos/);
  assert.equal(resultado.tipo, "acerto");
});

test("Narrador: acerto com bônus e coringa", () => {
  const { Narrador } = carregarBasicos();
  const resultado = Narrador.acerto({ mesa: 1, pontos: 20, bonus: 3, cantorAcertou: true, coringa: true, sequencia: 1 });
  assert.match(resultado.detalhe, /mais 3 do bônus/);
  assert.match(resultado.detalhe, /coringa/);
});
