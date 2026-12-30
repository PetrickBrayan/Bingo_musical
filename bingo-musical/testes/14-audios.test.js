const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const N = require("./auxiliares/navegador");
const { carregarBasicos } = require("./auxiliares/carregar-modulos");

const raiz = path.join(__dirname, "..");

function montarPasta(arquivosDeAudio) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "bingo-audios-"));
  ["css", "js", "icones"].forEach((nome) => fs.cpSync(path.join(raiz, nome), path.join(pasta, nome), { recursive: true }));
  ["index.html", "manifest.webmanifest", "sw.js"].forEach((arquivo) => fs.copyFileSync(path.join(raiz, arquivo), path.join(pasta, arquivo)));
  fs.mkdirSync(path.join(pasta, "audios"));
  arquivosDeAudio.forEach((nome) => fs.writeFileSync(path.join(pasta, "audios", nome), Buffer.alloc(2048, 1)));
  return pasta;
}

async function comPasta(arquivosDeAudio, corpo) {
  const pasta = montarPasta(arquivosDeAudio);
  const jogo = await N.abrirJogo({ pasta });
  try {
    await corpo(jogo);
    assert.deepEqual(jogo.erros.filter((erro) => !/Failed to load resource|MEDIA_ELEMENT_ERROR|net::ERR/i.test(erro)), []);
  } finally {
    await jogo.fechar();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
}

test("Unitário: músicas sem áudio saem da partida, mas continuam na lista de edição", () => {
  const { Catalogo, MUSICAS } = carregarBasicos();
  const total = Catalogo.copiaAtual().length;
  const ignoradas = Catalogo.definirIndisponiveis(["01.mp3", "02.mp3", "03.mp3"]);
  assert.equal(ignoradas, 3);
  assert.equal(MUSICAS.length, total - 3);
  assert.equal(Catalogo.copiaAtual().length, total);
  assert.equal(Catalogo.quantasIgnoradas(), 3);
});

test("Unitário: se nenhuma música tem áudio, o jogo mantém todas", () => {
  const { Catalogo, MUSICAS } = carregarBasicos();
  const todas = Catalogo.copiaAtual().map((musica) => musica.arquivo);
  assert.equal(Catalogo.definirIndisponiveis(todas), 0);
  assert.equal(MUSICAS.length, todas.length);
});

test("Só 3 MP3 na pasta: o jogo pula sozinho as outras e joga com 3 músicas", async () => {
  await comPasta(["01.mp3", "02.mp3", "03.mp3"], async ({ pagina }) => {
    await pagina.waitForFunction(() => MUSICAS.length === 3, null, { timeout: 15000 });
    assert.equal(await pagina.evaluate(() => Catalogo.copiaAtual().length), 50);
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await pagina.waitForTimeout(1200);
    const texto = await pagina.innerText("body");
    assert.match(texto, /Música \d+ de 3\b/i);
    assert.doesNotMatch(texto, /de 50\b/i);
  });
});

test("Sem nenhum MP3 na pasta: continua com as 50 músicas (só cronômetro)", async () => {
  await comPasta([], async ({ pagina }) => {
    await pagina.waitForFunction(() => document.getElementById("seloPreparacao").textContent.indexOf("faltando") !== -1, null, { timeout: 20000 });
    assert.equal(await pagina.evaluate(() => MUSICAS.length), 50);
  });
});

test("Checklist explica que o jogo pula sozinho e não pede ação urgente", async () => {
  await comPasta(["01.mp3", "02.mp3"], async ({ pagina }) => {
    await pagina.waitForFunction(() => MUSICAS.length === 2, null, { timeout: 15000 });
    await pagina.click("#botaoPularParaJogo");
    await pagina.click("#botaoPreparar");
    await pagina.click("#botaoCartaoChecklist");
    await pagina.waitForFunction(() => /pula sozinho/.test(document.getElementById("resumoChecklist").textContent), null, { timeout: 20000 });
    assert.equal(await pagina.evaluate(() => document.getElementById("resumoChecklist").classList.contains("problema")), false);
    assert.doesNotMatch(await pagina.innerText("#resumoChecklist"), /ATENÇÃO/);
  });
});

test("Com a partida em andamento a lista não encolhe no meio do jogo", async () => {
  await comPasta(["01.mp3", "02.mp3", "03.mp3"], async ({ pagina }) => {
    await pagina.waitForFunction(() => MUSICAS.length === 3, null, { timeout: 15000 });
    await pagina.evaluate(() => {
      const mapa = {};
      Catalogo.copiaAtual().forEach((musica) => { mapa[musica.arquivo] = true; });
      Jogo.aplicarDisponibilidadeDeAudios(Object.keys(mapa).filter((arquivo) => arquivo !== "01.mp3" && arquivo !== "02.mp3"));
    });
    assert.equal(await pagina.evaluate(() => MUSICAS.length), 2);
    await N.iniciarPartida(pagina);
    await pagina.evaluate(() => Jogo.aplicarDisponibilidadeDeAudios([]));
    assert.equal(await pagina.evaluate(() => MUSICAS.length), 2);
  });
});
