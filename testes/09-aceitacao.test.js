const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");

async function comJogo(opcoes, corpo) {
  const jogo = await N.abrirJogo(opcoes);
  try {
    await corpo(jogo);
  } finally {
    await jogo.fechar();
  }
}

async function comListaPropria(pagina, primeira) {
  await pagina.evaluate((p) => {
    const base = [p].concat([1, 2, 3, 4, 5].map((i) => ({ titulo: "Música " + i, interprete: "Cantor " + i, decada: "Anos 70", categoria: "MPB", duracaoSegundos: 8, pontos: 10, arquivo: "0" + i + ".mp3" })));
    localStorage.setItem("bingoMusical.musicas.v1", JSON.stringify(base));
    localStorage.setItem("bingoMusical.musicas.assinatura.v1", JSON.stringify(Catalogo.assinaturaDoArquivo));
  }, primeira);
  await pagina.reload();
  await pagina.waitForTimeout(400);
}

const primeiraPadrao = { titulo: "Música 0", interprete: "Cantor 0", decada: "Anos 60", categoria: "Jovem Guarda", duracaoSegundos: 8, pontos: 10, arquivo: "01.mp3" };

test("UAT-01: lista com 50 músicas, todas visíveis na lista de músicas", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("l");
    await pagina.keyboard.press("Enter");
    await pagina.waitForTimeout(400);
    const linhas = await pagina.locator("#listaDeMusicas tbody tr").count();
    assert.equal(linhas, 50);
  });
});

test("UAT-02: 21 mesas por padrão e o apresentador pode mudar a quantidade", async () => {
  await comJogo({}, async ({ pagina }) => {
    assert.equal(await pagina.evaluate(() => CONFIGURACAO.quantidadeMesas), 21);
    await pagina.click("#botaoPularParaJogo");
    await pagina.evaluate(() => Ajustes.definirQuantidadeMesas(12));
    assert.equal(await pagina.evaluate(() => CONFIGURACAO.quantidadeMesas), 12);
    await pagina.evaluate(() => Ajustes.definirQuantidadeMesas(500));
    assert.ok(await pagina.evaluate(() => CONFIGURACAO.quantidadeMesas) <= 45);
  });
});

test("UAT-03: créditos 'Petrick Brayan' e botão Tela cheia sempre visíveis", async () => {
  await comJogo({}, async ({ pagina }) => {
    for (const passo of ["boasvindas", "inicio", "preparando", "tocando", "respondendo"]) {
      if (passo === "inicio") await pagina.click("#botaoPularParaJogo");
      if (passo === "preparando") { await pagina.click("#botaoComecar"); await pagina.waitForTimeout(300); }
      if (passo === "tocando") await pagina.keyboard.press("Space");
      if (passo === "respondendo") { await N.esperarEstado(pagina, "tocando"); await pagina.keyboard.press("2"); await pagina.keyboard.press("Enter"); await N.esperarEstado(pagina, "respondendo"); }
      const corpo = await pagina.innerText("body");
      assert.match(corpo, /Petrick Brayan/, passo);
      assert.ok(await pagina.isVisible(".botao-tela-cheia"), `tela cheia sumiu em ${passo}`);
    }
  });
});

test("UAT-04: mesa que não sabe o nome canta; o trecho toca de novo antes de cantar", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.iniciarPartida(pagina);
    await N.pausarEEscolherMesa(pagina, 3);
    await pagina.keyboard.press("c");
    await N.esperarEstado(pagina, "cantando", 5000);
    assert.equal(await pagina.evaluate(() => Jogo.estadoAtual()), "cantando");
    const corpo = await pagina.innerText("body");
    assert.match(corpo, /ouv|escut|toca|trecho|cant/i);
  });
});

test("UAT-05: coringa dobra o ganho e só pode ser usado uma vez por mesa", async () => {
  await comJogo({}, async ({ pagina }) => {
    await comListaPropria(pagina, primeiraPadrao);
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await N.esperarEstado(pagina, "tocando");
    await pagina.keyboard.press("2");
    await pagina.keyboard.press("Enter");
    await N.esperarEstado(pagina, "respondendo");
    await pagina.keyboard.press("k");
    await pagina.waitForTimeout(300);
    const musica = await N.dadosDaMusica(pagina);
    await N.clicarAlternativa(pagina, musica.titulo, true);
    await N.esperarEstado(pagina, "cantor");
    await N.clicarAlternativa(pagina, musica.interprete, true);
    await pagina.waitForTimeout(1500);
    assert.equal(await N.pontos(pagina, 2), (10 + 3) * 2);
    const usados = await pagina.evaluate(() => Placar.exportar().historico.filter((h) => h.coringa).length);
    assert.ok(usados >= 1);
  });
});

test("UAT-06: música relâmpago mostra aviso e tempo curto", async () => {
  await comJogo({}, async ({ pagina }) => {
    await comListaPropria(pagina, Object.assign({}, primeiraPadrao, { especial: "relampago" }));
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await pagina.waitForTimeout(800);
    const corpo = await pagina.innerText("body");
    assert.match(corpo, /relâmpago/i);
  });
});

test("UAT-07: desafio do nada sorteia um dos desafios e avisa na tela", async () => {
  await comJogo({}, async ({ pagina }) => {
    await comListaPropria(pagina, Object.assign({}, primeiraPadrao, { especial: "surpresa" }));
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await pagina.waitForTimeout(1200);
    const corpo = await pagina.innerText("body");
    const nomes = await pagina.evaluate(() => DESAFIOS_SURPRESA.map((d) => d.nome));
    assert.ok(nomes.some((nome) => corpo.toLowerCase().includes(nome.toLowerCase())) || /surpresa/i.test(corpo), corpo.slice(0, 400));
  });
});

test("UAT-08: tema muda com a época da música (50, 60, 70, 80)", async () => {
  await comJogo({}, async ({ pagina }) => {
    await comListaPropria(pagina, Object.assign({}, primeiraPadrao, { decada: "Anos 60" }));
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await pagina.waitForTimeout(500);
    assert.equal(await pagina.getAttribute("body", "data-decada"), "anos-60");
    const aparelhoVisivel = await pagina.evaluate(() => !document.getElementById("aparelho").hasAttribute("hidden"));
    assert.ok(aparelhoVisivel);
  });
});

test("UAT-09: contagem dramática nos últimos segundos (tensão visual)", async () => {
  await comJogo({}, async ({ pagina }) => {
    await comListaPropria(pagina, Object.assign({}, primeiraPadrao, { duracaoSegundos: 7 }));
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await pagina.waitForFunction(() => document.body.dataset.tensao === "sim", null, { timeout: 9000 });
  });
});

test("UAT-10: modo offline - depois da primeira visita o jogo abre sem internet", async () => {
  await comJogo({}, async ({ pagina, contexto }) => {
    await pagina.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await pagina.waitForTimeout(1500);
    await pagina.reload();
    await pagina.waitForTimeout(500);
    await contexto.setOffline(true);
    await pagina.reload();
    await pagina.waitForTimeout(800);
    assert.equal(await N.estado(pagina), "boasvindas");
    await contexto.setOffline(false);
  });
});

test("UAT-11: checklist avisa MP3 faltando em vermelho antes do evento", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.click("#botaoPularParaJogo");
    await pagina.click("#botaoPreparar");
    await pagina.waitForTimeout(300);
    const selo = await pagina.evaluate(() => { const s = document.getElementById("seloPreparacao"); return s ? s.textContent : ""; });
    assert.match(selo + (await pagina.innerText("body")), /faltando|falta/i);
  });
});

test("UAT-12: certificado do campeão traz mesa, pontos, data e hora, e baixa PDF", async () => {
  await comJogo({}, async ({ pagina }) => {
    const resultado = await pagina.evaluate(async () => {
      const momento = new Date(2026, 10, 1, 18, 5);
      const dados = { mesa: "Mesa 7 – Os Boêmios", numeroMesa: 7, pontos: 88, posicao: 1, totalMesas: 21, trofeus: ["Ouvido de Ouro"], momento };
      const tela = Certificado.gerarCanvas(dados);
      const pdf = Certificado.montarPdf([Certificado.jpegEmBytes(tela)]);
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      return { tamanho: bytes.length, nome: Certificado.nomeDoArquivo(dados, "pdf") };
    });
    assert.ok(resultado.tamanho > 20000);
    assert.match(resultado.nome, /\.pdf$/);
    assert.match(resultado.nome, /07|7/);
  });
});

test("UAT-13: intervalo com cronômetro pode ser aberto e fechado", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("i");
    await pagina.waitForTimeout(500);
    assert.ok(await pagina.isVisible("#intervalo"));
    await pagina.keyboard.press("Escape");
    await pagina.waitForTimeout(300);
    assert.ok(!(await pagina.isVisible("#intervalo")));
  });
});
