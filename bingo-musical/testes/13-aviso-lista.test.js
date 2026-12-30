const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");

async function comJogo(opcoes, corpo) {
  const jogo = await N.abrirJogo(opcoes);
  try {
    await corpo(jogo);
    assert.deepEqual(jogo.erros, []);
  } finally {
    await jogo.fechar();
  }
}

const aviso = (pagina) => pagina.isVisible("#avisoLista");
const lista = (pagina) => pagina.isVisible("#listaDeMusicas");

async function irParaOJogo(pagina) {
  await pagina.click("#botaoPularParaJogo");
  await pagina.waitForTimeout(300);
}

test("Clicar em Músicas mostra o aviso e ainda não mostra a lista", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.click("#botaoMusicas");
    assert.equal(await aviso(pagina), true);
    assert.equal(await lista(pagina), false);
    assert.match(await pagina.innerText("#avisoLista"), /respostas ficam à mostra/);
    assert.match(await pagina.innerText("#avisoLista"), /Não me avise outra vez/);
    assert.equal(await pagina.isChecked("#caixaNaoAvisarLista"), false);
  });
});

test("'Não, voltar' fecha o aviso sem mostrar a lista, e o aviso volta na próxima vez", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.click("#botaoMusicas");
    await pagina.click("#botaoCancelarAvisoLista");
    assert.equal(await aviso(pagina), false);
    assert.equal(await lista(pagina), false);
    await pagina.click("#botaoMusicas");
    assert.equal(await aviso(pagina), true);
  });
});

test("'Sim' mostra a lista; sem marcar a caixa, o aviso continua aparecendo", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.click("#botaoMusicas");
    await pagina.click("#botaoConfirmarAvisoLista");
    assert.equal(await aviso(pagina), false);
    assert.equal(await lista(pagina), true);
    assert.ok((await pagina.locator("#corpoTabelaMusicas tr").count()) >= 50);
    await pagina.keyboard.press("l");
    assert.equal(await lista(pagina), false);
    await pagina.click("#botaoMusicas");
    assert.equal(await aviso(pagina), true);
  });
});

test("Marcando 'Não me avise outra vez' a lista abre direto, até depois de recarregar a página", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.click("#botaoMusicas");
    await pagina.check("#caixaNaoAvisarLista");
    await pagina.click("#botaoConfirmarAvisoLista");
    assert.equal(await lista(pagina), true);
    await pagina.keyboard.press("l");
    assert.equal(await lista(pagina), false);
    await pagina.click("#botaoMusicas");
    assert.equal(await aviso(pagina), false);
    assert.equal(await lista(pagina), true);
    await pagina.reload();
    await pagina.waitForTimeout(400);
    await irParaOJogo(pagina);
    await pagina.click("#botaoMusicas");
    assert.equal(await aviso(pagina), false);
    assert.equal(await lista(pagina), true);
  });
});

test("Marcar a caixa e escolher 'Não, voltar' não desliga o aviso", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.click("#botaoMusicas");
    await pagina.check("#caixaNaoAvisarLista");
    await pagina.click("#botaoCancelarAvisoLista");
    await pagina.click("#botaoMusicas");
    assert.equal(await aviso(pagina), true);
    assert.equal(await pagina.isChecked("#caixaNaoAvisarLista"), false);
  });
});

test("Recomeçar o jogo do zero faz o aviso voltar", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.click("#botaoMusicas");
    await pagina.check("#caixaNaoAvisarLista");
    await pagina.click("#botaoConfirmarAvisoLista");
    await pagina.keyboard.press("l");
    assert.equal(await pagina.evaluate(() => localStorage.getItem("bingoMusical.semAvisoLista.v1")), "true");
    await pagina.click("#botaoComecar");
    await pagina.waitForTimeout(500);
    assert.equal(await pagina.evaluate(() => localStorage.getItem("bingoMusical.semAvisoLista.v1")), null);
    await pagina.keyboard.press("l");
    assert.equal(await aviso(pagina), true);
    assert.equal(await lista(pagina), false);
  });
});

test("Novo jogo (tecla N, no fim) também faz o aviso voltar", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.evaluate(() => localStorage.setItem("bingoMusical.semAvisoLista.v1", "true"));
    await pagina.keyboard.press("n");
    await pagina.waitForTimeout(400);
    assert.equal(await pagina.evaluate(() => localStorage.getItem("bingoMusical.semAvisoLista.v1")), null);
  });
});

test("Teclado: L abre o aviso, setas marcam a caixa, Esc volta, Enter confirma", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.keyboard.press("l");
    assert.equal(await aviso(pagina), true);
    await pagina.keyboard.press("ArrowDown");
    assert.equal(await pagina.isChecked("#caixaNaoAvisarLista"), true);
    await pagina.keyboard.press("ArrowUp");
    assert.equal(await pagina.isChecked("#caixaNaoAvisarLista"), false);
    await pagina.keyboard.press("Escape");
    assert.equal(await aviso(pagina), false);
    assert.equal(await lista(pagina), false);
    await pagina.keyboard.press("l");
    await pagina.keyboard.press("ArrowDown");
    await pagina.keyboard.press("Enter");
    assert.equal(await lista(pagina), true);
    await pagina.keyboard.press("l");
    await pagina.keyboard.press("l");
    assert.equal(await aviso(pagina), false);
    assert.equal(await lista(pagina), true);
  });
});

test("O item 'Lista de músicas' do menu também passa pelo aviso", async () => {
  await comJogo({}, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.evaluate(() => Tela.ativarModoToque());
    await pagina.click("#botaoMenu");
    await pagina.locator("#listaMenu li", { hasText: "Lista de músicas" }).click();
    assert.equal(await aviso(pagina), true);
    assert.equal(await lista(pagina), false);
  });
});

test("Aviso da lista no celular: cabe na tela, botões e caixa com área de toque grande", async () => {
  await comJogo({ largura: 390, altura: 780 }, async ({ pagina }) => {
    await irParaOJogo(pagina);
    await pagina.evaluate(() => Tela.ativarModoToque());
    await pagina.click("#botaoMenu");
    await pagina.locator("#listaMenu li", { hasText: "Lista de músicas" }).click();
    await pagina.waitForTimeout(400);
    const medidas = await pagina.evaluate(() => {
      const caixa = document.getElementById("caixaNaoAvisarLista").getBoundingClientRect();
      const confirmar = document.getElementById("botaoConfirmarAvisoLista").getBoundingClientRect();
      const cancelar = document.getElementById("botaoCancelarAvisoLista").getBoundingClientRect();
      return { caixa: Math.min(caixa.width, caixa.height), confirmar, cancelar, rolagem: document.documentElement.scrollWidth - window.innerWidth, altura: window.innerHeight };
    });
    assert.ok(medidas.caixa >= 24);
    assert.ok(medidas.confirmar.height >= 44 && medidas.cancelar.height >= 44);
    assert.ok(medidas.confirmar.bottom <= medidas.altura && medidas.cancelar.bottom <= medidas.altura, "botões fora da tela");
    assert.ok(medidas.rolagem <= 1);
  });
});
