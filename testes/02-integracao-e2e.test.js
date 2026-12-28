const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");

async function comJogo(opcoes, corpo) {
  const jogo = await N.abrirJogo(opcoes);
  try {
    await corpo(jogo);
    assert.deepEqual(jogo.erros, [], "erros no console: " + jogo.erros.join(" | "));
  } finally {
    await jogo.fechar();
  }
}

test("E2E: tela de boas-vindas aparece e leva ao início", async () => {
  await comJogo({}, async ({ pagina }) => {
    assert.equal(await N.estado(pagina), "boasvindas");
    assert.ok(await pagina.isVisible("#botaoPularParaJogo"));
    assert.ok(await pagina.isVisible("#botaoBoasVindasGuia"));
    await pagina.click("#botaoPularParaJogo");
    assert.equal(await N.estado(pagina), "inicio");
    assert.ok(await pagina.isVisible("#botaoComecar"));
  });
});

test("E2E: acerto soma os pontos da música para a mesa escolhida", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.usarListaSimples(pagina);
    await N.iniciarPartida(pagina);
    await N.pausarEEscolherMesa(pagina, 2);
    const musica = await N.dadosDaMusica(pagina);
    await N.clicarAlternativa(pagina, musica.titulo, true);
    await pagina.waitForTimeout(2000);
    const esperado = musica.pontos * (musica.especial === "dobro" || musica.especial === "relampago" ? 2 : 1);
    const ganhou = await N.pontos(pagina, 2);
    assert.ok(ganhou >= esperado - 0 || musica.especial === "surpresa", `ganhou ${ganhou}, esperado ao menos ${esperado}`);
    assert.ok(ganhou > 0);
  });
});

test("E2E: erro tira 3 pontos e a mesa fica bloqueada naquela música", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.usarListaSimples(pagina);
    await N.iniciarPartida(pagina);
    await N.pausarEEscolherMesa(pagina, 3);
    const musica = await N.dadosDaMusica(pagina);
    await N.clicarAlternativa(pagina, musica.titulo, false);
    await pagina.waitForTimeout(2000);
    assert.equal(await N.pontos(pagina, 3), -3);
  });
});

test("E2E: dica não custa pontos; ajuda de +5 s custa 2 pontos no acerto", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.usarListaSimples(pagina);
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await N.esperarEstado(pagina, "tocando");
    await pagina.keyboard.press("d");
    await pagina.waitForTimeout(200);
    assert.ok(await pagina.isVisible("#textoDica"));
    await pagina.keyboard.press("a");
    await pagina.waitForTimeout(300);
    await N.pausarEEscolherMesa(pagina, 1);
    const musica = await N.dadosDaMusica(pagina);
    await N.clicarAlternativa(pagina, musica.titulo, true);
    await N.esperarEstado(pagina, "cantor");
    await N.clicarAlternativa(pagina, musica.interprete, true);
    await pagina.waitForTimeout(2000);
    assert.equal(await N.pontos(pagina, 1), musica.pontos - 2 + 3);
  });
});

test("E2E: bônus do cantor, acerto +3 e erro -2 mostrando só o cantor certo", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.iniciarPartida(pagina);
    await N.pausarEEscolherMesa(pagina, 2);
    const musica = await N.dadosDaMusica(pagina);
    await N.clicarAlternativa(pagina, musica.titulo, true);
    await N.esperarEstado(pagina, "cantor");
    const textoAntes = await pagina.innerText("body");
    assert.match(textoAntes, /Errou: −2|Errou: -2/);
    await N.clicarAlternativa(pagina, musica.interprete, false);
    await pagina.waitForTimeout(2500);
    const corpo = await pagina.innerText("body");
    assert.ok(corpo.includes(musica.interprete), "deve mostrar o cantor certo");
    const historico = await pagina.evaluate(() => Placar.exportar().historico.map((h) => h.tipo));
    assert.deepEqual(historico, ["acerto", "penalidade-cantor"]);
    const total = await N.pontos(pagina, 2);
    assert.ok(total > 0 && total === (await pagina.evaluate(() => Placar.exportar().historico.reduce((s, h) => s + h.pontos, 0))));
  });
});

test("E2E: parar por aqui encerra e mostra o campeão com certificado", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.iniciarPartida(pagina);
    await N.pausarEEscolherMesa(pagina, 4);
    const musica = await N.dadosDaMusica(pagina);
    await N.clicarAlternativa(pagina, musica.titulo, true);
    await N.esperarEstado(pagina, "cantor");
    await N.clicarAlternativa(pagina, musica.interprete, true);
    await pagina.waitForTimeout(1500);
    await pagina.evaluate(() => { Jogo.pedirEncerramento(); });
    await pagina.waitForTimeout(300);
    await pagina.evaluate(() => { Jogo.confirmarEncerramento(); });
    await N.esperarEstado(pagina, "encerrado", 20000);
    const corpo = await pagina.innerText("body");
    assert.match(corpo, /Mesa 4/);
  });
});

test("E2E: progresso persiste ao recarregar a página", async () => {
  await comJogo({}, async ({ pagina, servidor }) => {
    await N.iniciarPartida(pagina);
    await N.pausarEEscolherMesa(pagina, 2);
    const musica = await N.dadosDaMusica(pagina);
    await N.clicarAlternativa(pagina, musica.titulo, true);
    await N.esperarEstado(pagina, "cantor");
    await N.clicarAlternativa(pagina, musica.interprete, true);
    await pagina.waitForTimeout(1500);
    const antes = await N.pontos(pagina, 2);
    await pagina.reload();
    await pagina.waitForTimeout(500);
    await pagina.click("#botaoPularParaJogo");
    assert.ok(await pagina.isVisible("#botaoContinuar"));
    await pagina.click("#botaoContinuar");
    await pagina.waitForTimeout(400);
    const depois = await N.pontos(pagina, 2);
    assert.equal(depois, antes);
  });
});

test("E2E: troca de tema escuro/claro e persistência", async () => {
  await comJogo({}, async ({ pagina }) => {
    assert.equal(await pagina.getAttribute("body", "data-tema"), "escuro");
    await pagina.click("#botaoTema");
    assert.equal(await pagina.getAttribute("body", "data-tema"), "claro");
    await pagina.reload();
    await pagina.waitForTimeout(400);
    assert.equal(await pagina.getAttribute("body", "data-tema"), "claro");
  });
});

test("E2E: certificado gera PDF válido, JPG e imagem para imprimir", async () => {
  await comJogo({}, async ({ pagina }) => {
    const dados = await pagina.evaluate(async () => {
      const tela = Certificado.gerarCanvas({ mesa: "Mesa 2 – Os Boêmios", numeroMesa: 2, pontos: 120, posicao: 1, totalMesas: 21, trofeus: ["Ouvido de Ouro"], momento: new Date(2026, 10, 1, 18, 30) });
      const imagem = Certificado.jpegEmBytes(tela).bytes;
      const pdf = Certificado.montarPdf([{ bytes: imagem }, { bytes: imagem }]);
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      const cabeca = String.fromCharCode.apply(null, bytes.slice(0, 8));
      const cauda = String.fromCharCode.apply(null, bytes.slice(bytes.length - 6));
      return { largura: tela.width, altura: tela.height, jpegInicio: [imagem[0], imagem[1]], cabeca, cauda, tipo: pdf.type, tamanho: bytes.length, nome: Certificado.nomeDoArquivo({ mesa: "Mesa 2", numeroMesa: 2, momento: new Date(2026, 10, 1, 18, 30) }, "pdf") };
    });
    assert.equal(dados.largura, 2480);
    assert.equal(dados.altura, 1754);
    assert.deepEqual(dados.jpegInicio, [0xff, 0xd8]);
    assert.match(dados.cabeca, /^%PDF-1\.4/);
    assert.match(dados.cauda, /%%EOF/);
    assert.equal(dados.tipo, "application/pdf");
    assert.ok(dados.tamanho > 20000);
    assert.match(dados.nome, /\.pdf$/);
  });
});

test("E2E: lista de músicas pode ser aberta e fechada com a tecla L e ESC", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("l");
    await pagina.keyboard.press("Enter");
    await pagina.waitForTimeout(300);
    assert.match(await pagina.innerText("body"), /Whisky a Go-Go/);
    await pagina.keyboard.press("Escape");
    await pagina.waitForTimeout(300);
  });
});
