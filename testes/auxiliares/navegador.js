const { iniciar } = require("./servidor");

function carregarPlaywright() {
  try {
    return require("playwright");
  } catch (erro) {
    const caminho = require("child_process").execSync("npm root -g").toString().trim();
    return require(require("path").join(caminho, "playwright"));
  }
}

function carregarJsQR() {
  try {
    return require("jsqr");
  } catch (erro) {
    const caminho = require("child_process").execSync("npm root -g").toString().trim();
    return require(require("path").join(caminho, "jsqr"));
  }
}

async function abrirJogo(opcoes) {
  const configuracao = Object.assign({ largura: 1366, altura: 768, comCabecalhos: true, aoErro: null, chavePublica: "", revogadas: null, licencaInicial: "", firebase: false, bancoInicial: null }, opcoes);
  const servidor = await iniciar(Object.assign({ comCabecalhos: configuracao.comCabecalhos, chavePublica: configuracao.chavePublica, revogadas: configuracao.revogadas, firebase: configuracao.firebase }, configuracao.pasta ? { pasta: configuracao.pasta } : {}));
  const navegador = await carregarPlaywright().chromium.launch();
  const contexto = await navegador.newContext({ viewport: { width: configuracao.largura, height: configuracao.altura }, acceptDownloads: true });
  if (configuracao.licencaInicial) {
    await contexto.addInitScript((codigo) => {
      if (!sessionStorage.getItem("__licencaInicial")) {
        localStorage.setItem("bingoMusical.licenca.v1", JSON.stringify(codigo));
        sessionStorage.setItem("__licencaInicial", "1");
      }
    }, configuracao.licencaInicial);
  }
  if (configuracao.bancoInicial) {
    await contexto.addInitScript((inicial) => {
      if (!sessionStorage.getItem("__bancoInicial") && !localStorage.getItem("__bancoFalso")) {
        localStorage.setItem("__bancoFalso", JSON.stringify(Object.assign({ docs: {}, contas: {}, sessao: null, contador: 100, recuperacoes: [], admin: "" }, inicial)));
        sessionStorage.setItem("__bancoInicial", "1");
      }
    }, configuracao.bancoInicial);
  }
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (erro) => erros.push("pageerror: " + erro.message));
  pagina.on("console", (msg) => {
    if (msg.type() === "error" && !/audios\/|Failed to load resource/.test(msg.text())) {
      erros.push("console: " + msg.text());
    }
  });
  await pagina.goto(servidor.endereco + "/index.html");
  await pagina.waitForTimeout(400);
  return {
    pagina, contexto, navegador, servidor, erros,
    async fechar() { await navegador.close(); await servidor.parar(); }
  };
}

async function iniciarPartida(pagina) {
  await pagina.click("#botaoPularParaJogo");
  await pagina.click("#botaoComecar");
  await pagina.waitForTimeout(350);
}

async function estado(pagina) {
  return pagina.evaluate(() => document.body.dataset.estado);
}

async function esperarEstado(pagina, desejado, tempo) {
  await pagina.waitForFunction((e) => document.body.dataset.estado === e, desejado, { timeout: tempo || 15000 });
}

async function pausarEEscolherMesa(pagina, mesa) {
  if ((await estado(pagina)) === "preparando") {
    await pagina.keyboard.press("Space");
    await esperarEstado(pagina, "tocando");
  }
  for (const digito of String(mesa)) {
    await pagina.keyboard.press(digito);
  }
  await pagina.keyboard.press("Enter");
  await esperarEstado(pagina, "respondendo");
}

async function textoDaCerta(pagina) {
  return pagina.evaluate(() => {
    const botoes = Array.from(document.querySelectorAll("#areaAlternativas button"));
    return botoes.map((b) => b.innerText);
  });
}

module.exports = { abrirJogo, iniciarPartida, estado, esperarEstado, pausarEEscolherMesa, textoDaCerta, carregarPlaywright, carregarJsQR };

async function numeroDaMusica(pagina) {
  return pagina.evaluate(() => {
    const texto = document.querySelector(".rotulo-progresso").textContent;
    return parseInt(/(\d+)\s+de/i.exec(texto)[1], 10);
  });
}

async function dadosDaMusica(pagina) {
  const numero = await numeroDaMusica(pagina);
  return pagina.evaluate((n) => JSON.parse(JSON.stringify(MUSICAS[n - 1])), numero);
}

async function clicarAlternativa(pagina, titulo, certa) {
  const botoes = pagina.locator("#areaAlternativas button");
  const total = await botoes.count();
  for (let i = 0; i < total; i++) {
    const texto = await botoes.nth(i).innerText();
    const eACerta = texto.includes(titulo);
    if (eACerta === certa) {
      await botoes.nth(i).click();
      return;
    }
  }
  throw new Error("Alternativa não encontrada");
}

async function pontos(pagina, mesa) {
  return pagina.evaluate((m) => Placar.pontosDaMesa(m), mesa);
}

async function usarListaSimples(pagina) {
  await pagina.evaluate(() => {
    const lista = [1, 2, 3, 4, 5, 6].map((i) => ({ titulo: "Música " + i, interprete: "Cantor " + i, decada: "Anos 70", categoria: "MPB", duracaoSegundos: 20, pontos: 10, arquivo: "0" + i + ".mp3" }));
    localStorage.setItem("bingoMusical.musicas.v1", JSON.stringify(lista));
    localStorage.setItem("bingoMusical.musicas.assinatura.v1", JSON.stringify(Catalogo.assinaturaDoArquivo));
  });
  await pagina.reload();
  await pagina.waitForTimeout(400);
}

module.exports.usarListaSimples = usarListaSimples;
module.exports.numeroDaMusica = numeroDaMusica;
module.exports.dadosDaMusica = dadosDaMusica;
module.exports.clicarAlternativa = clicarAlternativa;
module.exports.pontos = pontos;
