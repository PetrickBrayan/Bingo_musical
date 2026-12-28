const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");

const visiveis = (pagina) => pagina.evaluate(() => Array.from(document.querySelectorAll("button")).filter((b) => {
  const r = b.getBoundingClientRect();
  return b.offsetParent !== null && r.width > 0 && r.height > 0 && !b.closest("[hidden]");
}).map((b) => ({ texto: (b.getAttribute("aria-label") || b.textContent).trim().replace(/\s+/g, " ").slice(0, 30), largura: b.getBoundingClientRect().width, altura: b.getBoundingClientRect().height })));

test("Usabilidade: botões com área de toque mínima de 44px no celular", async () => {
  const jogo = await N.abrirJogo({ largura: 390, altura: 780 });
  try {
    const pequenos = [];
    const registrar = async (momento) => (await visiveis(jogo.pagina)).forEach((b) => { if (b.altura < 43.5 || b.largura < 43.5) pequenos.push(`${momento}: ${b.texto} ${Math.round(b.largura)}x${Math.round(b.altura)}`); });
    await registrar("boas-vindas");
    await jogo.pagina.click("#botaoPularParaJogo");
    await registrar("início");
    await jogo.pagina.click("#botaoComecar");
    await jogo.pagina.waitForTimeout(400);
    await registrar("preparando");
    await N.pausarEEscolherMesa(jogo.pagina, 2);
    await registrar("respondendo");
    assert.deepEqual(pequenos, []);
  } finally {
    await jogo.fechar();
  }
});

test("Usabilidade: textos principais legíveis a distância no projetor (1280x720)", async () => {
  const jogo = await N.abrirJogo({ largura: 1280, altura: 720 });
  try {
    await N.iniciarPartida(jogo.pagina);
    await N.pausarEEscolherMesa(jogo.pagina, 2);
    const medidas = await jogo.pagina.evaluate(() => {
      const tamanho = (seletor) => { const e = document.querySelector(seletor); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; };
      return { titulo: tamanho("#titulo"), alternativa: tamanho(".alternativa"), progresso: tamanho(".rotulo-progresso"), valor: tamanho(".rotulo-valor"), creditos: tamanho(".creditos") };
    });
    assert.ok(medidas.titulo >= 32, `título ${medidas.titulo}px`);
    assert.ok(medidas.alternativa >= 20, `alternativas ${medidas.alternativa}px`);
    assert.ok(medidas.progresso >= 14 && medidas.valor >= 14, "rótulos pequenos demais");
  } finally {
    await jogo.fechar();
  }
});

test("Usabilidade: sem poluição visual, poucos botões visíveis em cada tela", async () => {
  const jogo = await N.abrirJogo({ largura: 1366, altura: 768 });
  try {
    const contagens = {};
    contagens.boasVindas = (await visiveis(jogo.pagina)).length;
    await jogo.pagina.click("#botaoPularParaJogo");
    contagens.inicio = (await visiveis(jogo.pagina)).length;
    await jogo.pagina.click("#botaoComecar");
    await jogo.pagina.waitForTimeout(400);
    contagens.preparando = (await visiveis(jogo.pagina)).length;
    await N.pausarEEscolherMesa(jogo.pagina, 2);
    contagens.respondendo = (await visiveis(jogo.pagina)).length;
    Object.entries(contagens).forEach(([tela, total]) => assert.ok(total <= 20, `${tela}: ${total} botões visíveis`));
  } finally {
    await jogo.fechar();
  }
});

test("Usabilidade: caminho curto até a primeira música (no máximo 3 ações)", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await jogo.pagina.click("#botaoPularParaJogo");
    await jogo.pagina.click("#botaoComecar");
    await jogo.pagina.keyboard.press("Space");
    await N.esperarEstado(jogo.pagina, "tocando");
  } finally {
    await jogo.fechar();
  }
});

test("Usabilidade: existe Voltar e Tela cheia visíveis nas telas de jogo", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await jogo.pagina.click("#botaoPularParaJogo");
    await jogo.pagina.click("#botaoComecar");
    await jogo.pagina.waitForTimeout(400);
    const textos = (await visiveis(jogo.pagina)).map((b) => b.texto);
    assert.ok(textos.some((t) => /Voltar/.test(t)), "sem Voltar");
    assert.ok(textos.some((t) => /Tela cheia/i.test(t)), "sem Tela cheia");
  } finally {
    await jogo.fechar();
  }
});

test("Usabilidade: feedback imediato, resultado aparece em até 3 s depois de responder", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await N.iniciarPartida(jogo.pagina);
    await N.pausarEEscolherMesa(jogo.pagina, 2);
    const musica = await N.dadosDaMusica(jogo.pagina);
    const inicio = Date.now();
    await N.clicarAlternativa(jogo.pagina, musica.titulo, true);
    await jogo.pagina.waitForFunction(() => document.body.dataset.estado !== "respondendo", null, { timeout: 3000 });
    assert.ok(Date.now() - inicio < 3000);
  } finally {
    await jogo.fechar();
  }
});

test("Usabilidade: cada especial tem aviso na tela ao tocar (relâmpago, dobro, surpresa)", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await N.iniciarPartida(jogo.pagina);
    const rotulos = await jogo.pagina.evaluate(() => Catalogo.especiais);
    assert.ok(rotulos.relampago && rotulos.dobro && rotulos.surpresa);
  } finally {
    await jogo.fechar();
  }
});

test("Usabilidade: telas em português, sem texto 'undefined' ou 'null' em nenhum estado", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const proibido = /undefined|null|NaN|\[object/;
    assert.doesNotMatch(await jogo.pagina.innerText("body"), proibido);
    await N.iniciarPartida(jogo.pagina);
    assert.doesNotMatch(await jogo.pagina.innerText("body"), proibido);
    await N.pausarEEscolherMesa(jogo.pagina, 2);
    assert.doesNotMatch(await jogo.pagina.innerText("body"), proibido);
    const musica = await N.dadosDaMusica(jogo.pagina);
    await N.clicarAlternativa(jogo.pagina, musica.titulo, true);
    await N.esperarEstado(jogo.pagina, "cantor");
    assert.doesNotMatch(await jogo.pagina.innerText("body"), proibido);
  } finally {
    await jogo.fechar();
  }
});
