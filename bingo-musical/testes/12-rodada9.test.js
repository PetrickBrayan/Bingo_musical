const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("vm");
const N = require("./auxiliares/navegador");
const { carregarBasicos } = require("./auxiliares/carregar-modulos");

async function comJogo(opcoes, corpo) {
  const jogo = await N.abrirJogo(opcoes);
  try {
    await corpo(jogo);
    assert.deepEqual(jogo.erros, []);
  } finally {
    await jogo.fechar();
  }
}

async function usarLista90(pagina) {
  await pagina.evaluate(() => {
    const lista = [1, 2, 3, 4].map((i) => ({ titulo: "Música " + i, interprete: "Cantor " + i, decada: "Anos 90", categoria: "MPB", duracaoSegundos: 20, pontos: 10, arquivo: "0" + i + ".mp3" }));
    localStorage.setItem("bingoMusical.musicas.v1", JSON.stringify(lista));
    localStorage.setItem("bingoMusical.musicas.assinatura.v1", JSON.stringify(Catalogo.assinaturaDoArquivo));
  });
  await pagina.reload();
  await pagina.waitForTimeout(400);
}

test("Unitário: décadas incluem Anos 90 e o reconhecimento tolera erros de digitação", () => {
  const { Catalogo } = carregarBasicos();
  assert.ok(Catalogo.decadas.includes("Anos 90"));
  assert.equal(Catalogo.reconhecerDecada("sAnos 60"), "Anos 60");
  assert.equal(Catalogo.reconhecerDecada("Anos 90"), "Anos 90");
  assert.equal(Catalogo.reconhecerDecada("qualquer coisa"), "Anos 70");
});

test("Unitário: análise da lista acha arquivo repetido, música repetida e arquivo sem .mp3", () => {
  const { Catalogo } = carregarBasicos();
  const base = { decada: "Anos 70", categoria: "MPB", duracaoSegundos: 20, pontos: 10 };
  const lista = [
    Object.assign({ titulo: "A", interprete: "X", arquivo: "01.mp3" }, base),
    Object.assign({ titulo: "B", interprete: "Y", arquivo: "01.mp3" }, base),
    Object.assign({ titulo: "A", interprete: "X", arquivo: "03.mp3" }, base),
    Object.assign({ titulo: "C", interprete: "Z", arquivo: "04.wav" }, base),
    Object.assign({ titulo: "D", interprete: "W", arquivo: "", especial: "karaoke" }, base)
  ];
  const analise = Catalogo.analisar(lista);
  const textos = analise.problemas.map((problema) => problema.texto).join("\n");
  assert.match(textos, /Música 2: usa o mesmo arquivo da música 1/);
  assert.match(textos, /Música 3: "A" já aparece na posição 1/);
  assert.match(textos, /Música 4: o arquivo "04.wav" deveria terminar em .mp3/);
  assert.match(textos, /Música 5: falta o nome do arquivo/);
  assert.equal(analise.contagem.karaoke, 1);
  assert.equal(analise.contagem.total, 5);
});

test("Unitário: lista padrão não tem avisos e o código gerado volta igual", () => {
  const { Catalogo, MUSICAS, MUSICAS_DESEMPATE } = carregarBasicos();
  assert.equal(Catalogo.analisar(Catalogo.copiaAtual()).problemas.length, 0);
  const codigo = Catalogo.gerarCodigo(Catalogo.copiaAtual(), MUSICAS_DESEMPATE);
  const lido = vm.runInNewContext(`${codigo};({ MUSICAS, MUSICAS_DESEMPATE })`);
  assert.equal(lido.MUSICAS.length, MUSICAS.length);
  assert.equal(lido.MUSICAS[0].titulo, MUSICAS[0].titulo);
  assert.equal(lido.MUSICAS[5].especial, MUSICAS[5].especial);
  assert.equal(lido.MUSICAS_DESEMPATE.length, MUSICAS_DESEMPATE.length);
});

test("Unitário: nomes das mesas em lote e contagem", () => {
  const { Mesas } = carregarBasicos();
  Mesas.definirNomes(["Os Mamões", " ", "Rosa"], 5);
  assert.equal(Mesas.nome(1), "Os Mamões");
  assert.equal(Mesas.nome(2), "");
  assert.equal(Mesas.nome(3), "Rosa");
  assert.equal(Mesas.contarNomes(5), 2);
});

test("Unitário: configuração do 'vou cantar' é de 9 pontos", () => {
  const { CONFIGURACAO } = carregarBasicos();
  assert.equal(CONFIGURACAO.pontosMicrofone, 9);
});

test("Anos 90: aparelho CD, fundo próprio no tema escuro e no claro, diferente dos Anos 80", async () => {
  await comJogo({}, async ({ pagina }) => {
    await usarLista90(pagina);
    await N.iniciarPartida(pagina);
    await pagina.waitForTimeout(1200);
    assert.equal(await pagina.evaluate(() => document.body.dataset.decada), "anos-90");
    assert.ok(await pagina.evaluate(() => !!document.getElementById("aparelho-anos-90")));
    assert.match(await pagina.innerText(".emblema-epoca, .selo-epoca, [class*=epoca]"), /CD/);
    const fundos = {};
    for (const tema of ["escuro", "claro"]) {
      await pagina.evaluate((t) => { document.body.dataset.tema = t; }, tema);
      await pagina.waitForTimeout(500);
      fundos[tema] = await pagina.evaluate(() => {
        const camada = document.querySelector(".cenario__camada--cena");
        return getComputedStyle(camada).backgroundImage;
      });
      assert.match(fundos[tema], /svg/);
    }
    assert.notEqual(fundos.escuro, fundos.claro);
    await pagina.evaluate(() => { document.body.dataset.decada = "anos-80"; });
    const fundo80 = await pagina.evaluate(() => getComputedStyle(document.querySelector(".cenario__camada--cena")).backgroundImage);
    assert.notEqual(fundo80, fundos.claro);
  });
});

test("Anos 90: nada transborda no celular", async () => {
  await comJogo({ largura: 390, altura: 780 }, async ({ pagina }) => {
    await usarLista90(pagina);
    await N.iniciarPartida(pagina);
    await pagina.waitForTimeout(1500);
    const sobra = await pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(sobra <= 1, `rolagem horizontal de ${sobra}px`);
  });
});

test("'Não sei o nome, vou cantar' vale 9 pontos e o botão avisa", async () => {
  await comJogo({}, async ({ pagina }) => {
    await N.usarListaSimples(pagina);
    await N.iniciarPartida(pagina);
    await N.pausarEEscolherMesa(pagina, 4);
    assert.match(await pagina.innerText("#legendaMicrofone"), /vale 9/);
    await pagina.keyboard.press("c");
    await N.esperarEstado(pagina, "cantando");
    await pagina.keyboard.press("Enter");
    await pagina.waitForTimeout(300);
    await pagina.keyboard.press("Enter");
    await N.esperarEstado(pagina, "revelado");
    assert.equal(await N.pontos(pagina, 4), 9);
  });
});

test("Preparar evento: passos, resumos, aviso de arquivo repetido, busca e duplicar", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.click("#botaoPularParaJogo");
    await pagina.click("#botaoPreparar");
    assert.match(await pagina.innerText("#statusMesas"), /0 de 21 mesas com nome/);
    assert.match(await pagina.innerText("#statusMusicas"), /50 músicas/);
    await pagina.click("#botaoCartaoMusicas");
    assert.equal(await pagina.isVisible("#problemasMusicas"), false);
    await pagina.fill('#corpoEditorMusicas tr:nth-child(3) input[aria-label^="Arquivo"]', "01.mp3");
    assert.equal(await pagina.isVisible("#problemasMusicas"), true);
    assert.match(await pagina.innerText("#problemasMusicas"), /Música 3: usa o mesmo arquivo da música 1/);
    assert.equal(await pagina.locator("#corpoEditorMusicas tr.linha-com-problema").count(), 1);
    await pagina.fill("#filtroMusicas", "calhambeque");
    assert.equal(await pagina.locator("#corpoEditorMusicas tr:visible").count(), 1);
    await pagina.fill("#filtroMusicas", "");
    const antes = await pagina.locator("#corpoEditorMusicas tr").count();
    await pagina.locator("#corpoEditorMusicas tr").first().locator('button[aria-label="Duplicar"]').click();
    assert.equal(await pagina.locator("#corpoEditorMusicas tr").count(), antes + 1);
  });
});

test("Preparar evento: embaralhar, ordenar por década e baixar musicas.js", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.click("#botaoPularParaJogo");
    await pagina.click("#botaoPreparar");
    await pagina.click("#botaoCartaoMusicas");
    await pagina.click("#botaoOrdenarPorDecada");
    const decadas = await pagina.evaluate(() => Array.from(document.querySelectorAll('#corpoEditorMusicas select[aria-label^="Década"]')).map((s) => s.value));
    const ordenadas = decadas.slice().sort();
    assert.deepEqual(decadas, ordenadas);
    const primeiro = await pagina.inputValue('#corpoEditorMusicas tr:first-child input[aria-label^="Título"]');
    let mudou = false;
    for (let i = 0; i < 4 && !mudou; i++) {
      await pagina.click("#botaoEmbaralharMusicas");
      mudou = (await pagina.inputValue('#corpoEditorMusicas tr:first-child input[aria-label^="Título"]')) !== primeiro;
    }
    assert.ok(mudou, "embaralhar não mudou a ordem");
    const [download] = await Promise.all([pagina.waitForEvent("download"), pagina.click("#botaoBaixarMusicas")]);
    assert.equal(download.suggestedFilename(), "musicas.js");
    const caminho = await download.path();
    const codigo = require("fs").readFileSync(caminho, "utf8");
    const lido = vm.runInNewContext(`${codigo};({ MUSICAS, MUSICAS_DESEMPATE })`);
    assert.equal(lido.MUSICAS.length, 50);
    assert.equal(lido.MUSICAS_DESEMPATE.length, 3);
  });
});

test("Preparar evento: colar lista de nomes aplica nas primeiras mesas", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.click("#botaoPularParaJogo");
    await pagina.click("#botaoPreparar");
    await pagina.click("#botaoCartaoMesas");
    await pagina.click("#botaoColarNomes");
    await pagina.fill("#campoColarNomes", "Os Mamões\nVinil de Ouro\n\nRosa dos Ventos");
    await pagina.click("#botaoAplicarNomes");
    assert.match(await pagina.innerText("#resumoMesas"), /3 de 21/);
    assert.equal(await pagina.inputValue('#listaEditorMesas input[aria-label="Nome da mesa 1"]'), "Os Mamões");
    assert.equal(await pagina.inputValue('#listaEditorMesas input[aria-label="Nome da mesa 3"]'), "");
    assert.equal(await pagina.inputValue('#listaEditorMesas input[aria-label="Nome da mesa 4"]'), "Rosa dos Ventos");
  });
});

test("Preparar evento: linhas da tabela de músicas ficam compactas", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.click("#botaoPularParaJogo");
    await pagina.click("#botaoPreparar");
    await pagina.click("#botaoCartaoMusicas");
    const altura = await pagina.evaluate(() => document.querySelector("#corpoEditorMusicas tr").getBoundingClientRect().height);
    assert.ok(altura < 90, `linha com ${altura}px`);
  });
});

test("Lista real (js/musicas.js): carrega sem erro e todos os campos são válidos", () => {
  const caminho = require("path").join(__dirname, "..", "js", "musicas.js");
  const lista = vm.runInNewContext(`${require("fs").readFileSync(caminho, "utf8")};({ MUSICAS, MUSICAS_DESEMPATE })`);
  assert.ok(lista.MUSICAS.length >= 1);
  const especiaisValidos = ["dobro", "relampago", "surpresa", "karaoke", undefined];
  lista.MUSICAS.concat(lista.MUSICAS_DESEMPATE).forEach((musica, posicao) => {
    assert.ok(typeof musica.titulo === "string" && musica.titulo.trim(), `item ${posicao + 1} sem título`);
    assert.ok(typeof musica.interprete === "string" && musica.interprete.trim(), `item ${posicao + 1} sem cantor`);
    assert.match(String(musica.arquivo), /\.mp3$/, `item ${posicao + 1} com arquivo inválido`);
    assert.ok(especiaisValidos.includes(musica.especial), `item ${posicao + 1} com especial inválido: ${musica.especial}`);
    assert.ok(Number(musica.pontos) >= 1 && Number(musica.duracaoSegundos) >= 3, `item ${posicao + 1} com pontos ou trecho inválido`);
  });
});

test("Preparar evento abre mesmo com arquivos de versões misturadas (publicação parcial)", async () => {
  const fs = require("fs");
  const os = require("os");
  const path = require("path");
  const raiz = path.join(__dirname, "..");
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "bingo-misto-"));
  ["css", "js", "icones"].forEach((nome) => fs.cpSync(path.join(raiz, nome), path.join(pasta, nome), { recursive: true }));
  ["manifest.webmanifest", "sw.js"].forEach((arquivo) => fs.copyFileSync(path.join(raiz, arquivo), path.join(pasta, arquivo)));
  const idsNovos = ["statusMesas", "statusMusicas", "statusChecklist", "resumoMesas", "resumoMusicas", "problemasMusicas", "filtroMusicas", "areaColarNomes", "campoColarNomes", "botaoColarNomes", "botaoBaixarMusicas"];
  let html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  idsNovos.forEach((id) => { html = html.replace(new RegExp(`<[a-z]+ id="${id}"[^>]*>(</[a-z]+>)?`), ""); });
  fs.writeFileSync(path.join(pasta, "index.html"), html);
  const catalogo = fs.readFileSync(path.join(raiz, "js", "catalogo.js"), "utf8").replace("return { analisar, gerarCodigo, reconhecerDecada, salvar,", "return { salvar,");
  fs.writeFileSync(path.join(pasta, "js", "catalogo.js"), catalogo);
  const mesas = fs.readFileSync(path.join(raiz, "js", "mesas.js"), "utf8").replace("definirNomes, contarNomes, ", "");
  fs.writeFileSync(path.join(pasta, "js", "mesas.js"), mesas);
  try {
    await comJogo({ pasta }, async ({ pagina }) => {
      await pagina.click("#botaoPularParaJogo");
      await pagina.click("#botaoPreparar");
      await pagina.waitForSelector("#preparacao:not([hidden])", { state: "visible", timeout: 3000 });
      await pagina.click("#botaoCartaoMesas");
      await pagina.waitForSelector("#editorMesas", { state: "visible", timeout: 3000 });
      await pagina.keyboard.press("Escape");
      await pagina.click("#botaoCartaoMusicas");
      await pagina.waitForSelector("#editorMusicas", { state: "visible", timeout: 3000 });
    });
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test("Lista salva no navegador de uma versão antiga do arquivo é trocada pela lista nova e fica em backup", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.evaluate(() => {
      const antiga = [1, 2, 3].map((i) => ({ titulo: "Antiga " + i, interprete: "Cantor", decada: "Anos 70", categoria: "MPB", duracaoSegundos: 20, pontos: 10, arquivo: "0" + i + ".mp3" }));
      localStorage.setItem("bingoMusical.musicas.v1", JSON.stringify(antiga));
    });
    await pagina.reload();
    await pagina.waitForTimeout(500);
    assert.equal(await pagina.evaluate(() => Catalogo.copiaAtual().length), 50);
    assert.equal(await pagina.evaluate(() => localStorage.getItem("bingoMusical.musicas.v1")), null);
    assert.equal(await pagina.evaluate(() => JSON.parse(localStorage.getItem("bingoMusical.musicas.backup.v1")).length), 3);
    assert.match(await pagina.innerText("body"), /lista de músicas foi atualizada/);
  });
});

test("Lista editada no Preparar evento continua valendo enquanto o arquivo não mudar", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.click("#botaoPularParaJogo");
    await pagina.click("#botaoPreparar");
    await pagina.click("#botaoCartaoMusicas");
    await pagina.fill('#corpoEditorMusicas tr:first-child input[aria-label^="Título"]', "Título Editado");
    await pagina.click("#botaoSalvarMusicas");
    await pagina.reload();
    await pagina.waitForTimeout(500);
    assert.equal(await pagina.evaluate(() => Catalogo.copiaAtual()[0].titulo), "Título Editado");
    await pagina.evaluate(() => localStorage.setItem("bingoMusical.musicas.assinatura.v1", JSON.stringify("999")));
    await pagina.reload();
    await pagina.waitForTimeout(500);
    assert.notEqual(await pagina.evaluate(() => Catalogo.copiaAtual()[0].titulo), "Título Editado");
  });
});
