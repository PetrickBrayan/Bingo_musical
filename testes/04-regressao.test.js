const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");

const telas = [[1915, 870], [1366, 768], [1366, 640], [1280, 720], [1024, 600], [820, 1180], [390, 780]];

async function medirTitulo(pagina) {
  return pagina.evaluate(() => {
    const titulo = document.getElementById("titulo").getBoundingClientRect();
    const cabecalho = document.querySelector(".cabecalho").getBoundingClientRect();
    const barra = document.querySelector(".barra-controles").getBoundingClientRect();
    return { topoTitulo: titulo.top, baseTitulo: titulo.bottom, baseCabecalho: cabecalho.bottom, topoBarra: barra.top, altura: window.innerHeight,
      rolagemHorizontal: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
}

test("Regressão: nome da mesa no topo nunca fica cortado (todas as telas)", async () => {
  for (const [largura, altura] of telas) {
    const jogo = await N.abrirJogo({ largura, altura });
    try {
      await N.iniciarPartida(jogo.pagina);
      await N.pausarEEscolherMesa(jogo.pagina, 2);
      const m = await medirTitulo(jogo.pagina);
      const rotulo = `${largura}x${altura}`;
      assert.ok(m.topoTitulo >= m.baseCabecalho - 1, `${rotulo}: título (${m.topoTitulo}) acima do cabeçalho (${m.baseCabecalho})`);
      assert.ok(m.baseTitulo <= m.altura, `${rotulo}: título fora da tela`);
      assert.ok(m.rolagemHorizontal <= 1, `${rotulo}: rolagem horizontal ${m.rolagemHorizontal}`);
      assert.deepEqual(jogo.erros, []);
    } finally {
      await jogo.fechar();
    }
  }
});

test("Regressão: botão Desistir e alternativas alcançáveis com mesa de nome longo", async () => {
  for (const [largura, altura] of [[1366, 640], [1280, 720], [390, 780]]) {
    const jogo = await N.abrirJogo({ largura, altura });
    try {
      await jogo.pagina.evaluate(() => { localStorage.setItem("bingoMusical.mesas.v1", JSON.stringify({ nomes: ["", "Os Seresteiros Apaixonados da Radiola de Ouro", ""], cores: [] })); });
      await jogo.pagina.reload();
      await jogo.pagina.waitForTimeout(400);
      await N.iniciarPartida(jogo.pagina);
      await N.pausarEEscolherMesa(jogo.pagina, 2);
      await jogo.pagina.waitForTimeout(1500);
      const m = await medirTitulo(jogo.pagina);
      assert.ok(m.topoTitulo >= m.baseCabecalho - 1, `${largura}x${altura}: título cortado`);
      const alcanca = await jogo.pagina.evaluate(() => {
        const botoes = Array.from(document.querySelectorAll(".area-alternativas button, .area-resposta button")).filter((b) => b.offsetParent !== null);
        const cena = document.querySelector(".cena");
        const limite = document.querySelector(".barra-controles").getBoundingClientRect().top + 1;
        const dentro = botoes.every((b) => { b.scrollIntoView({ block: "nearest" }); const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= limite; });
        return { dentro, largura: cena.scrollWidth - cena.clientWidth };
      });
      assert.ok(alcanca.dentro, `${largura}x${altura}: botão fora da área visível mesmo rolando`);
      assert.ok(alcanca.largura <= 1, `${largura}x${altura}: conteúdo mais largo que a tela (${alcanca.largura}px)`);
    } finally {
      await jogo.fechar();
    }
  }
});

test("Regressão: botões do topo não cobrem 'Música X de N' nem a etiqueta da época", async () => {
  for (const [largura, altura] of telas) {
    const jogo = await N.abrirJogo({ largura, altura });
    try {
      await N.iniciarPartida(jogo.pagina);
      const sobrepoe = await jogo.pagina.evaluate(() => {
        const interseccao = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
        const ferramentas = Array.from(document.querySelectorAll(".ferramentas-topo button")).map((b) => b.getBoundingClientRect());
        const alvos = [".rotulo-progresso", ".rotulo-rodada", ".rotulo-valor"].map((s) => document.querySelector(s)).filter((e) => e && e.offsetParent !== null);
        return alvos.filter((alvo) => ferramentas.some((f) => interseccao(f, alvo.getBoundingClientRect()))).map((e) => e.className);
      });
      assert.deepEqual(sobrepoe, [], `${largura}x${altura}`);
    } finally {
      await jogo.fechar();
    }
  }
});

test("Regressão: bônus do cantor mostra alternativas e a regra de pontos", async () => {
  for (const [largura, altura] of [[1366, 640], [1366, 768]]) {
    const jogo = await N.abrirJogo({ largura, altura });
    try {
      await N.iniciarPartida(jogo.pagina);
      await N.pausarEEscolherMesa(jogo.pagina, 2);
      const musica = await N.dadosDaMusica(jogo.pagina);
      await N.clicarAlternativa(jogo.pagina, musica.titulo, true);
      await N.esperarEstado(jogo.pagina, "cantor");
      const corpo = await jogo.pagina.innerText("body");
      assert.match(corpo, /Acertou: \+3/);
      assert.match(corpo, /Errou: [−-]2/);
      const visiveis = await jogo.pagina.locator("#areaAlternativas button:visible").count();
      assert.equal(visiveis, 4);
    } finally {
      await jogo.fechar();
    }
  }
});

test("Regressão: guia sem texto estourando a página (todas as páginas, várias telas)", async () => {
  for (const [largura, altura] of [[1366, 720], [1280, 720], [1024, 768], [1920, 1080]]) {
    const jogo = await N.abrirJogo({ largura, altura });
    try {
      await jogo.pagina.click("#botaoBoasVindasGuia");
      await jogo.pagina.waitForTimeout(300);
      const total = await jogo.pagina.locator(".pagina-guia").count();
      const estouros = [];
      for (let i = 0; i < total; i++) {
        const sobra = await jogo.pagina.evaluate(() => { const g = document.getElementById("guia"); return g.scrollHeight - g.clientHeight; });
        if (sobra > 4) estouros.push([i + 1, sobra]);
        await jogo.pagina.keyboard.press("ArrowRight");
        await jogo.pagina.waitForTimeout(80);
      }
      assert.deepEqual(estouros, [], `${largura}x${altura}`);
    } finally {
      await jogo.fechar();
    }
  }
});

test("Regressão: aparelho e ícone da época aparecem em cada década e tema", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const resultados = await jogo.pagina.evaluate(() => {
      const saida = [];
      ["escuro", "claro"].forEach((tema) => {
        document.body.dataset.tema = tema;
        ["anos-50", "anos-60", "anos-70", "anos-80"].forEach((decada) => {
          document.body.dataset.decada = decada;
          const cena = getComputedStyle(document.querySelector(".cenario__camada--cena")).backgroundImage;
          saida.push({ tema, decada, temCena: /^url\(/.test(cena) });
        });
      });
      return saida;
    });
    resultados.forEach((item) => assert.ok(item.temCena, `sem cena de fundo: ${item.tema} ${item.decada}`));
    const fundos = await jogo.pagina.evaluate(() => {
      const mapa = {};
      ["escuro", "claro"].forEach((tema) => {
        document.body.dataset.tema = tema;
        ["anos-50", "anos-60", "anos-70", "anos-80"].forEach((decada) => {
          document.body.dataset.decada = decada;
          mapa[tema + decada] = getComputedStyle(document.querySelector(".cenario__camada--cena")).backgroundImage.length;
        });
      });
      return mapa;
    });
    assert.equal(new Set(Object.values(fundos)).size >= 6, true, "cenas devem ser diferentes entre temas e décadas");
  } finally {
    await jogo.fechar();
  }
});

test("Regressão: tema claro mantém texto legível (fundo claro, texto escuro)", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await jogo.pagina.click("#botaoTema");
    const cores = await jogo.pagina.evaluate(() => ({ fundo: getComputedStyle(document.body).backgroundColor, texto: getComputedStyle(document.getElementById("titulo")).color }));
    const luz = (cor) => { const [r, g, b] = cor.match(/\d+/g).map(Number); return 0.299 * r + 0.587 * g + 0.114 * b; };
    assert.ok(luz(cores.fundo) > 150, "fundo claro");
    assert.ok(luz(cores.texto) < 120, "texto escuro");
  } finally {
    await jogo.fechar();
  }
});

test("Regressão: pontuação negativa permitida e desfazer restaura", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await N.iniciarPartida(jogo.pagina);
    await N.pausarEEscolherMesa(jogo.pagina, 5);
    const musica = await N.dadosDaMusica(jogo.pagina);
    await N.clicarAlternativa(jogo.pagina, musica.titulo, false);
    await jogo.pagina.waitForTimeout(2000);
    assert.equal(await N.pontos(jogo.pagina, 5), -3);
    await jogo.pagina.evaluate(() => Jogo.desfazerPontuacao());
    await jogo.pagina.waitForTimeout(400);
    assert.equal(await N.pontos(jogo.pagina, 5), 0);
  } finally {
    await jogo.fechar();
  }
});
