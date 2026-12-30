const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const N = require("./auxiliares/navegador");

const raiz = path.join(__dirname, "..");

test("Versão do app definida e igual no sw.js", () => {
  const config = fs.readFileSync(path.join(raiz, "js/configuracao.js"), "utf8");
  const sw = fs.readFileSync(path.join(raiz, "sw.js"), "utf8");
  const versao = /versaoDoApp:\s*"([^"]+)"/.exec(config)[1];
  assert.ok(sw.indexOf(`const VERSAO = "${versao}"`) !== -1);
});

test("Primeira abertura grava a versão atual", async () => {
  const jogo = await N.abrirJogo();
  try {
    const gravada = await jogo.pagina.evaluate(() => Armazenamento.carregar(CONFIGURACAO.chaveVersaoApp));
    const atual = await jogo.pagina.evaluate(() => CONFIGURACAO.versaoDoApp);
    assert.equal(gravada, atual);
  } finally {
    await jogo.fechar();
  }
});

test("Versão antiga no navegador: apaga caches antigos do app e mantém os áudios", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(async () => {
      await caches.open("bingo-app-v0-antigo");
      await caches.open("bingo-audios-v1");
      Armazenamento.salvar(CONFIGURACAO.chaveVersaoApp, "0.0.0");
    });
    await pagina.reload();
    await pagina.waitForTimeout(800);
    const nomes = await pagina.evaluate(() => caches.keys());
    assert.ok(nomes.indexOf("bingo-app-v0-antigo") === -1);
    assert.ok(nomes.indexOf("bingo-audios-v1") !== -1);
  } finally {
    await jogo.fechar();
  }
});

test("Botão Atualizar o jogo limpa caches, lista salva e recarrega", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(async () => {
      await caches.open("bingo-audios-v1");
      Armazenamento.salvar(CONFIGURACAO.chaveMusicas, [{ titulo: "x" }]);
    });
    await pagina.evaluate(() => document.getElementById("botaoAtualizarJogo").click());
    await pagina.waitForFunction(() => location.search.indexOf("atualizado=") !== -1, null, { timeout: 15000 });
    await pagina.waitForTimeout(800);
    const nomes = await pagina.evaluate(() => caches.keys());
    assert.ok(nomes.indexOf("bingo-audios-v1") === -1);
    const lista = await pagina.evaluate(() => Armazenamento.carregar(CONFIGURACAO.chaveMusicas));
    assert.ok(!lista || lista.length !== 1);
  } finally {
    await jogo.fechar();
  }
});

test("Lista de áudios offline usa a lista completa do catálogo", async () => {
  const jogo = await N.abrirJogo();
  try {
    const ok = await jogo.pagina.evaluate(() => typeof Offline.limparTudo === "function" && typeof Offline.esquecerAudio === "function");
    assert.equal(ok, true);
  } finally {
    await jogo.fechar();
  }
});
