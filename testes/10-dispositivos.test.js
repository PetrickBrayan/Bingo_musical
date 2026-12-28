const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");
const { iniciar } = require("./auxiliares/servidor");

const playwright = N.carregarPlaywright();

const aparelhos = [
  { nome: "iPhone 13", config: playwright.devices["iPhone 13"] },
  { nome: "iPhone SE", config: playwright.devices["iPhone SE"] },
  { nome: "Pixel 7", config: playwright.devices["Pixel 7"] },
  { nome: "Galaxy S9+ (paisagem)", config: playwright.devices["Galaxy S9+ landscape"] },
  { nome: "iPad (retrato)", config: playwright.devices["iPad (gen 7)"] },
  { nome: "iPad Pro 11 (paisagem)", config: playwright.devices["iPad Pro 11 landscape"] },
  { nome: "Galaxy Tab S4", config: playwright.devices["Galaxy Tab S4"] },
  { nome: "Smart TV 1080p", config: { viewport: { width: 1920, height: 1080 }, userAgent: "Mozilla/5.0 (Linux; Android 9; SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.0 Safari/537.36 SMART-TV" } },
  { nome: "Smart TV 720p", config: { viewport: { width: 1280, height: 720 }, userAgent: "Mozilla/5.0 (SMART-TV; Linux; Tizen 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.106 TV Safari/537.36" } },
  { nome: "Notebook 1366x768", config: { viewport: { width: 1366, height: 768 } } },
  { nome: "Projetor 1024x768", config: { viewport: { width: 1024, height: 768 } } },
  { nome: "Monitor 4K", config: { viewport: { width: 3840, height: 2160 } } }
];

aparelhos.forEach(({ nome, config }) => {
  test(`Aparelho: ${nome} abre, joga uma rodada e não quebra o layout`, async () => {
    assert.ok(config, "aparelho desconhecido");
    const servidor = await iniciar();
    const navegador = await playwright.chromium.launch();
    try {
      const contexto = await navegador.newContext(config);
      const pagina = await contexto.newPage();
      const erros = [];
      pagina.on("pageerror", (e) => erros.push(e.message));
      pagina.on("console", (m) => { if (m.type() === "error" && !/audios\/|Failed to load resource/.test(m.text())) erros.push(m.text()); });
      await pagina.goto(servidor.endereco + "/index.html");
      await pagina.waitForTimeout(400);

      const medir = async (momento) => {
        const m = await pagina.evaluate(() => ({ rolagemHorizontal: document.documentElement.scrollWidth - document.documentElement.clientWidth, largura: innerWidth }));
        assert.ok(m.rolagemHorizontal <= 2, `${nome} ${momento}: rolagem horizontal de ${m.rolagemHorizontal}px`);
      };

      await medir("boas-vindas");
      assert.ok(await pagina.isVisible("#botaoPularParaJogo"), "botão Ir para o jogo invisível");
      assert.ok(await pagina.isVisible(".creditos"), "créditos invisíveis");
      await pagina.click("#botaoPularParaJogo");
      await pagina.click("#botaoComecar");
      await pagina.waitForTimeout(400);
      await medir("preparando");

      await pagina.evaluate(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })); });
      await N.esperarEstado(pagina, "tocando");
      await pagina.evaluate(() => { ["2", "Enter"].forEach((tecla) => document.dispatchEvent(new KeyboardEvent("keydown", { key: tecla, bubbles: true }))); });
      await N.esperarEstado(pagina, "respondendo");
      await pagina.waitForTimeout(1500);
      await medir("respondendo");

      const posicao = await pagina.evaluate(() => {
        const titulo = document.getElementById("titulo").getBoundingClientRect();
        const cabecalho = document.querySelector(".cabecalho").getBoundingClientRect();
        return { topo: titulo.top, baseCabecalho: cabecalho.bottom };
      });
      assert.ok(posicao.topo >= posicao.baseCabecalho - 1, `${nome}: nome da mesa cortado no topo`);

      const musica = await pagina.evaluate(() => {
        const n = parseInt(/(\d+)\s+de/i.exec(document.querySelector(".rotulo-progresso").textContent)[1], 10);
        return JSON.parse(JSON.stringify(MUSICAS[n - 1]));
      });
      const botoes = pagina.locator("#areaAlternativas button");
      const total = await botoes.count();
      for (let i = 0; i < total; i++) {
        if ((await botoes.nth(i).innerText()).includes(musica.titulo)) {
          await botoes.nth(i).scrollIntoViewIfNeeded();
          await botoes.nth(i).click();
          break;
        }
      }
      await pagina.waitForFunction(() => document.body.dataset.estado !== "respondendo", null, { timeout: 5000 });
      await pagina.waitForTimeout(500);
      const pontos = await pagina.evaluate(() => Placar.exportar().historico.length);
      assert.ok(pontos >= 1, `${nome}: toque na resposta não pontuou`);
      assert.deepEqual(erros, []);
      await contexto.close();
    } finally {
      await navegador.close();
      await servidor.parar();
    }
  });
});

["firefox", "webkit"].forEach((motor) => {
  test(`Navegador ${motor}: abre o jogo e joga (se instalado)`, async (t) => {
    let navegador;
    try {
      navegador = await playwright[motor].launch();
    } catch (erro) {
      t.skip(`${motor} não instalado neste computador`);
      return;
    }
    const servidor = await iniciar();
    try {
      const pagina = await navegador.newPage({ viewport: { width: 1366, height: 768 } });
      const erros = [];
      pagina.on("pageerror", (e) => erros.push(e.message));
      await pagina.goto(servidor.endereco + "/index.html");
      await pagina.click("#botaoPularParaJogo");
      await pagina.click("#botaoComecar");
      await pagina.keyboard.press("Space");
      await pagina.waitForFunction(() => document.body.dataset.estado === "tocando", null, { timeout: 8000 });
      assert.deepEqual(erros, []);
    } finally {
      await navegador.close();
      await servidor.parar();
    }
  });
});
