const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const N = require("./auxiliares/navegador");
const { raiz, carregarBasicos } = require("./auxiliares/carregar-modulos");

async function comJogo(opcoes, corpo) {
  const jogo = await N.abrirJogo(opcoes);
  try {
    await corpo(jogo);
    assert.deepEqual(jogo.erros, []);
  } finally {
    await jogo.fechar();
  }
}

test("Fonte: A+ e A− realmente mudam o tamanho das letras", async () => {
  await comJogo({}, async ({ pagina }) => {
    const tamanho = () => pagina.evaluate(() => parseFloat(getComputedStyle(document.getElementById("titulo")).fontSize));
    const normal = await tamanho();
    await pagina.click("#botaoTextoMaior");
    await pagina.click("#botaoTextoMaior");
    await pagina.waitForTimeout(200);
    const maior = await tamanho();
    assert.ok(maior > normal * 1.15, `A+ não aumentou (${normal} -> ${maior})`);
    await pagina.click("#botaoTextoMenor");
    await pagina.click("#botaoTextoMenor");
    await pagina.click("#botaoTextoMenor");
    await pagina.click("#botaoTextoMenor");
    await pagina.waitForTimeout(200);
    const menor = await tamanho();
    assert.ok(menor < normal * 0.95, `A− não diminuiu (${normal} -> ${menor})`);
  });
});

test("Fonte: letras maiores não geram rolagem horizontal em nenhuma tela de jogo", async () => {
  for (const [largura, altura] of [[1366, 768], [390, 780]]) {
    await comJogo({ largura, altura }, async ({ pagina }) => {
      for (let i = 0; i < 5; i++) await pagina.click("#botaoTextoMaior");
      await N.iniciarPartida(pagina);
      await N.pausarEEscolherMesa(pagina, 2);
      await pagina.waitForTimeout(1500);
      const sobra = await pagina.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(sobra <= 2, `${largura}x${altura}: ${sobra}px`);
    });
  }
});

test("Tela cheia: se o navegador bloquear (extensão de volume), o jogo avisa e sugere F11", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.click("#botaoPularParaJogo");
    await pagina.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new Error("bloqueado")); });
    await pagina.click("#botaoTelaCheia");
    await pagina.waitForTimeout(900);
    assert.ok(await pagina.evaluate(() => document.body.classList.contains("tela-cheia-simulada")));
    assert.match(await pagina.innerText("#aviso"), /F11/);
    assert.equal(await pagina.getAttribute("#botaoTelaCheia", "aria-pressed"), "true");
    await pagina.click("#botaoTelaCheia");
    assert.equal(await pagina.getAttribute("#botaoTelaCheia", "aria-pressed"), "false");
  });
});

test("Tela cheia: quando silenciosamente não entra (sem erro), também avisa", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.resolve(); });
    await pagina.click("#botaoTelaCheia");
    await pagina.waitForTimeout(1000);
    assert.match(await pagina.innerText("#aviso"), /F11/);
  });
});

test("Volume extra: botão cicla 100% → 150% → 200% → 300% → 100%", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.click("#botaoPularParaJogo");
    assert.ok(await pagina.isVisible("#botaoVolume"));
    const lidos = [];
    for (let i = 0; i < 4; i++) {
      await pagina.click("#botaoVolume");
      lidos.push((await pagina.innerText("#botaoVolume")).replace(/\s+/g, " ").trim());
    }
    assert.deepEqual(lidos, ["🔊 150%", "🔊 200%", "🔊 300%", "🔊"]);
    await pagina.keyboard.press("w");
    assert.match(await pagina.innerText("#botaoVolume"), /150%/);
  });
});

test("Teclas: nenhuma tecla repetida no mapa (V continua sendo revelar)", () => {
  const texto = fs.readFileSync(path.join(raiz, "js", "principal.js"), "utf8");
  const bloco = /comandosPorTecla = \{([\s\S]*?)\n\};/.exec(texto) || /const comandosPorTecla\s*=\s*\{([\s\S]*?)\};/.exec(texto);
  const mapa = bloco ? bloco[1] : texto.slice(0, texto.indexOf("comandosPorCodigoDeTecla"));
  const chaves = (mapa.match(/^\s*"([^"]+)":/gm) || []).map((linha) => /"([^"]+)"/.exec(linha)[1]);
  const repetidas = chaves.filter((tecla, indice) => chaves.indexOf(tecla) !== indice);
  assert.deepEqual(repetidas, []);
  assert.match(texto, /"v": "revelar"/);
});

test("Karaokê: 6 músicas valem 15 pontos fixos e estão marcadas", () => {
  const { MUSICAS, CONFIGURACAO } = carregarBasicos();
  const karaoke = MUSICAS.filter((m) => m.especial === "karaoke");
  assert.equal(karaoke.length, 6);
  karaoke.forEach((m) => assert.equal(m.pontos, 15));
  assert.equal(CONFIGURACAO.pontosKaraoke, 15);
});

test("Karaokê: acertar uma música karaokê rende 15 pontos (+3 do cantor)", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.evaluate(() => {
      const lista = [{ titulo: "Música K", interprete: "Cantor K", decada: "Anos 70", categoria: "MPB", duracaoSegundos: 8, pontos: 15, arquivo: "01.mp3", especial: "karaoke" }]
        .concat([1, 2, 3, 4, 5].map((i) => ({ titulo: "Música " + i, interprete: "Cantor " + i, decada: "Anos 70", categoria: "MPB", duracaoSegundos: 8, pontos: 10, arquivo: "0" + (i + 1) + ".mp3" })));
      localStorage.setItem("bingoMusical.musicas.v1", JSON.stringify(lista));
      localStorage.setItem("bingoMusical.musicas.assinatura.v1", JSON.stringify(Catalogo.assinaturaDoArquivo));
    });
    await pagina.reload();
    await pagina.waitForTimeout(400);
    await N.iniciarPartida(pagina);
    await pagina.keyboard.press("Space");
    await pagina.waitForTimeout(700);
    assert.match(await pagina.innerText("body"), /Karaokê/i);
    await N.esperarEstado(pagina, "tocando");
    await pagina.keyboard.press("2");
    await pagina.keyboard.press("Enter");
    await N.esperarEstado(pagina, "respondendo");
    await N.clicarAlternativa(pagina, "Música K", true);
    await N.esperarEstado(pagina, "cantor");
    await N.clicarAlternativa(pagina, "Cantor K", true);
    await pagina.waitForTimeout(1800);
    assert.equal(await N.pontos(pagina, 2), 18);
  });
});

test("Relatório final: gera páginas com classificação e destaques, PDF válido", async () => {
  await comJogo({}, async ({ pagina }) => {
    const resultado = await pagina.evaluate(async () => {
      const tipos = ["acerto", "erro", "microfone", "bonus", "penalidade-cantor", "acerto"];
      for (let i = 0; i < 60; i++) Placar.adicionar((i * 5) % 21 + 1, (i % 4) * 3 - 1, i % 20, tipos[i % tipos.length], false);
      Preparacao.abrirRelatorio();
      const imagens = document.querySelectorAll("#relatorios img").length;
      const visivel = !document.getElementById("relatorio").hidden;
      const paginas = Relatorio.gerarPaginas({ historico: Placar.exportar().historico, classificacao: Placar.classificacao(), trofeus: [], musicas: MUSICAS, nomeDaMesa: (m) => "Mesa " + m, momento: new Date(2026, 10, 8, 20, 30) });
      const pdf = Certificado.montarPdf(paginas.map((p) => Certificado.jpegEmBytes(p)));
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      return { imagens, visivel, paginas: paginas.length, inicio: String.fromCharCode.apply(null, bytes.slice(0, 5)), tamanho: bytes.length };
    });
    assert.ok(resultado.visivel);
    assert.equal(resultado.imagens, 3);
    assert.equal(resultado.paginas, 3);
    assert.equal(resultado.inicio, "%PDF-");
    assert.ok(resultado.tamanho > 30000);
  });
});

test("Relatório final: sem dados, avisa em vez de abrir", async () => {
  await comJogo({}, async ({ pagina }) => {
    await pagina.evaluate(() => Preparacao.abrirRelatorio());
    assert.ok(await pagina.evaluate(() => document.getElementById("relatorio").hidden));
    assert.match(await pagina.innerText("#aviso"), /Ainda não há dados/);
  });
});

test("Relatório final: botão aparece na tela final depois de uma partida", async () => {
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
    assert.ok(await pagina.isVisible("#botaoRelatorio"));
    await pagina.click("#botaoRelatorio");
    await pagina.waitForTimeout(600);
    assert.ok(await pagina.isVisible("#relatorio"));
  });
});

test("Guia: páginas curtas, cada uma marcada 'Para todos' ou 'Para quem opera o jogo'", async () => {
  await comJogo({}, async ({ pagina }) => {
    const paginas = await pagina.evaluate(() => Array.from(document.querySelectorAll(".pagina-guia")).map((p) => ({ quem: p.querySelector(".guia-quem").textContent, palavras: p.innerText.split(/\s+/).length || p.textContent.trim().split(/\s+/).length })));
    assert.equal(paginas.length, 13);
    paginas.forEach((p, i) => {
      assert.ok(["Para todos", "Para quem opera o jogo"].includes(p.quem), `página ${i + 1}`);
      assert.ok(p.palavras <= 110, `página ${i + 1} com ${p.palavras} palavras`);
    });
  });
});

test("Primeira tela: botão principal em destaque, apoio embaixo e créditos bonitos", async () => {
  await comJogo({}, async ({ pagina }) => {
    const ordem = await pagina.evaluate(() => {
      const topo = (id) => document.getElementById(id).getBoundingClientRect().top;
      return { principal: topo("botaoPularParaJogo"), guia: topo("botaoBoasVindasGuia"), comandos: topo("botaoBoasVindasComandos") };
    });
    assert.ok(ordem.principal < ordem.guia);
    assert.ok(Math.abs(ordem.guia - ordem.comandos) < 5);
    assert.match(await pagina.innerText(".creditos"), /Petrick Brayan/);
    assert.equal(await pagina.locator(".chips-proposta li").count(), 3);
  });
});

test("Celular: botão Voltar do guia não fica sobre os botões do topo", async () => {
  for (const [largura, altura] of [[390, 780], [360, 640], [320, 568]]) {
    await comJogo({ largura, altura }, async ({ pagina }) => {
      await pagina.click("#botaoBoasVindasGuia");
      await pagina.waitForTimeout(300);
      const sobrepoe = await pagina.evaluate(() => {
        const voltar = document.querySelector("#guia .botao-fechar, .botao-fechar:not([hidden])");
        const alvo = voltar.getBoundingClientRect();
        return Array.from(document.querySelectorAll(".ferramentas-topo button")).some((b) => {
          const r = b.getBoundingClientRect();
          return !(r.right <= alvo.left || r.left >= alvo.right || r.bottom <= alvo.top || r.top >= alvo.bottom);
        });
      });
      assert.equal(sobrepoe, false, `${largura}x${altura}`);
    });
  }
});
