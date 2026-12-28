const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");
const { carregarBasicos } = require("./auxiliares/carregar-modulos");

const filtroErros = (erros) => erros.filter((erro) => !/Failed to load resource|MEDIA_ELEMENT_ERROR|net::ERR/i.test(erro));
const pngPequeno = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC", "base64");

test("Unitário: quatro modelos, o clássico é o padrão", () => {
  const { Certificado } = carregarBasicos();
  assert.deepEqual(Object.keys(Certificado.modelos).join(","), "classico,azul,verde,moderno");
  assert.equal(Certificado.normalizarPersonalizacao(null).modelo, "classico");
  assert.equal(Certificado.normalizarPersonalizacao({ modelo: "azul" }).modelo, "azul");
  assert.equal(Certificado.normalizarPersonalizacao({ modelo: "inexistente" }).modelo, "classico");
});

test("Unitário: posição do logo e troféus escondidos são validados", () => {
  const { Certificado } = carregarBasicos();
  const p = Certificado.normalizarPersonalizacao({ logoPosicao: "ambos", trofeusEscondidos: ["Coragem", "Inventado", 5] });
  assert.equal(p.logoPosicao, "ambos");
  assert.equal(p.trofeusEscondidos.length, 1);
  assert.equal(p.trofeusEscondidos[0], "Coragem");
  assert.equal(Certificado.normalizarPersonalizacao({ logoPosicao: "cima" }).logoPosicao, "esquerda");
  assert.equal(Certificado.normalizarPersonalizacao(null).trofeusEscondidos.length, 0);
});

test("E2E: cada modelo gera uma imagem diferente e o clássico segue o padrão", async () => {
  const jogo = await N.abrirJogo();
  try {
    const r = await jogo.pagina.evaluate(() => {
      const base = { mesa: "Mesa 2", numeroMesa: 2, pontos: 80, posicao: 1, totalMesas: 21, trofeus: [], momento: new Date(2026, 11, 20, 19, 0) };
      const gerar = (modelo) => Certificado.gerarCanvas(Object.assign({}, base, { personalizacao: modelo ? { modelo } : undefined })).toDataURL("image/png");
      const padrao = gerar(null);
      const todos = ["classico", "azul", "verde", "moderno"].map(gerar);
      return { classicoIgualPadrao: todos[0] === padrao, distintos: new Set(todos).size };
    });
    assert.equal(r.classicoIgualPadrao, true);
    assert.equal(r.distintos, 4);
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("E2E: Preparar evento com 2º e 3º lugar gera três modelos em branco e avisa na tela", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    await pagina.waitForSelector("#certificados img");
    assert.equal(await pagina.locator("#certificados img").count(), 1);
    await pagina.check("#caixaCertPodio");
    await pagina.waitForFunction(() => document.querySelectorAll("#certificados img").length === 3, null, { timeout: 15000 });
    const alts = await pagina.$$eval("#certificados img", (imgs) => imgs.map((i) => i.alt));
    assert.match(alts[0], /1º lugar/);
    assert.match(alts[1], /2º lugar/);
    assert.match(alts[2], /3º lugar/);
    assert.match(await pagina.innerText("#resumoCertificados"), /3 modelos em branco/);
    await pagina.uncheck("#caixaCertPodio");
    await pagina.waitForFunction(() => document.querySelectorAll("#certificados img").length === 1, null, { timeout: 15000 });
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("E2E: com jogo, avisa quando só uma mesa pontuou e gera os três quando há pódio", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => {
      Placar.adicionar(3, 50, 0, "acerto", false);
      Preparacao.abrirCertificado();
    });
    await pagina.waitForSelector("#certificados img");
    await pagina.evaluate(() => { document.getElementById("personalizarCertificado").open = true; });
    await pagina.check("#caixaCertPodio");
    await pagina.waitForTimeout(1500);
    assert.match(await pagina.innerText("#resumoCertificados"), /Só uma mesa pontuou/);
    await pagina.evaluate(() => {
      Placar.adicionar(5, 40, 1, "acerto", false);
      Placar.adicionar(7, 30, 2, "acerto", false);
    });
    await pagina.uncheck("#caixaCertPodio");
    await pagina.check("#caixaCertPodio");
    await pagina.waitForFunction(() => document.querySelectorAll("#certificados img").length === 3, null, { timeout: 15000 });
    assert.match(await pagina.innerText("#resumoCertificados"), /3 certificados prontos/);
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("E2E: logo enviado é guardado, aparece no certificado e pode ser removido", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    await pagina.waitForSelector("#certificados img");
    const semLogo = await pagina.getAttribute("#certificados img", "src");
    assert.match(await pagina.innerText("#statusLogo"), /Nenhum logo/);
    await pagina.setInputFiles("#campoCertLogo", { name: "logo.png", mimeType: "image/png", buffer: pngPequeno });
    await pagina.waitForFunction(() => /Logo salvo/.test(document.getElementById("statusLogo").textContent), null, { timeout: 10000 });
    await pagina.waitForTimeout(800);
    const comLogo = await pagina.getAttribute("#certificados img", "src");
    assert.notEqual(semLogo, comLogo);
    assert.equal(await pagina.isVisible("#botaoRemoverLogo"), true);
    await pagina.reload();
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    await pagina.waitForFunction(() => /Logo salvo/.test(document.getElementById("statusLogo").textContent));
    await pagina.selectOption("#campoCertLogoPosicao", "centro");
    await pagina.waitForTimeout(1200);
    const centro = await pagina.getAttribute("#certificados img", "src");
    assert.notEqual(centro, comLogo);
    await pagina.click("#botaoRemoverLogo");
    assert.match(await pagina.innerText("#statusLogo"), /Nenhum logo/);
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("E2E: arquivo que não é imagem é recusado com aviso", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    await pagina.waitForSelector("#certificados img");
    await pagina.setInputFiles("#campoCertLogo", { name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("oi") });
    await pagina.waitForTimeout(800);
    assert.match(await pagina.innerText("#statusLogo"), /Nenhum logo/);
  } finally {
    await jogo.fechar();
  }
});

test("E2E: desmarcar um troféu remove só ele do certificado", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    const r = await pagina.evaluate(() => {
      const base = { mesa: "Mesa 2", numeroMesa: 2, pontos: 80, posicao: 1, totalMesas: 21, trofeus: ["Ouvido de Ouro", "Coragem"], momento: new Date(2026, 11, 20, 19, 0) };
      const gerar = (escondidos) => Certificado.gerarCanvas(Object.assign({}, base, { personalizacao: { trofeusEscondidos: escondidos } })).toDataURL("image/png");
      const todos = gerar([]);
      const semUm = gerar(["Coragem"]);
      const semTodos = gerar(["Coragem", "Ouvido de Ouro"]);
      const semTrofeusNaMesa = Certificado.gerarCanvas(Object.assign({}, base, { trofeus: [] })).toDataURL("image/png");
      return { a: todos !== semUm, b: semUm !== semTodos, c: semTodos === semTrofeusNaMesa };
    });
    assert.deepEqual(r, { a: true, b: true, c: true });
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    await pagina.evaluate(() => { document.getElementById("personalizarCertificado").open = true; });
    assert.equal(await pagina.locator("[data-trofeu]").count(), 4);
    await pagina.uncheck('[data-trofeu="Coragem"]');
    const salvo = await pagina.evaluate(() => Certificado.carregarPersonalizacao().trofeusEscondidos);
    assert.equal(salvo.length, 1);
    assert.equal(salvo[0], "Coragem");
  } finally {
    await jogo.fechar();
  }
});

test("E2E: trocar de modelo pelo seletor salva e atualiza a prévia", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    await pagina.waitForSelector("#certificados img");
    const antes = await pagina.getAttribute("#certificados img", "src");
    await pagina.selectOption("#campoCertModelo", "verde");
    await pagina.waitForTimeout(1200);
    assert.notEqual(await pagina.getAttribute("#certificados img", "src"), antes);
    assert.equal(await pagina.evaluate(() => Certificado.carregarPersonalizacao().modelo), "verde");
    await pagina.reload();
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    assert.equal(await pagina.inputValue("#campoCertModelo"), "verde");
  } finally {
    await jogo.fechar();
  }
});
