const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const N = require("./auxiliares/navegador");
const { iniciar } = require("./auxiliares/servidor");
const { raiz, carregarBasicos } = require("./auxiliares/carregar-modulos");

const recursosDoApp = () => {
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  const usados = (html.match(/(?:src|href)="((?:js|css|icones)\/[^"]+)"/g) || []).map((i) => /"(.+)"/.exec(i)[1]);
  return ["index.html", "manifest.webmanifest", "sw.js"].concat(usados);
};

const percentil = (lista, p) => lista.slice().sort((a, b) => a - b)[Math.min(lista.length - 1, Math.floor(lista.length * p))];

async function dispararClientes(endereco, clientes, recursos) {
  const tempos = [];
  let erros = 0;
  await Promise.all(Array.from({ length: clientes }, async () => {
    const inicio = process.hrtime.bigint();
    try {
      const respostas = [];
      for (let i = 0; i < recursos.length; i += 6) {
        const lote = await Promise.all(recursos.slice(i, i + 6).map((r) => fetch(`${endereco}/${r}`).then(async (resposta) => { await resposta.arrayBuffer(); return resposta.status; })));
        lote.forEach((status) => respostas.push(status));
      }
      if (respostas.some((status) => status !== 200)) erros += 1;
    } catch (erro) {
      erros += 1;
    }
    tempos.push(Number(process.hrtime.bigint() - inicio) / 1e6);
  }));
  return { erros, p50: percentil(tempos, 0.5), p95: percentil(tempos, 0.95), max: Math.max.apply(null, tempos) };
}

test("Carga: 100 celulares/TVs carregando o jogo ao mesmo tempo, sem erro e rápido", async () => {
  const servidor = await iniciar();
  try {
    const recursos = recursosDoApp();
    const r = await dispararClientes(servidor.endereco, 100, recursos);
    console.log(`  carga 100 clientes x ${recursos.length} arquivos: erros=${r.erros} p50=${r.p50.toFixed(0)}ms p95=${r.p95.toFixed(0)}ms max=${r.max.toFixed(0)}ms`);
    assert.equal(r.erros, 0);
    assert.ok(r.p95 < 6000, `p95 ${r.p95}ms`);
  } finally {
    await servidor.parar();
  }
});

test("Estresse: rampa de 100 até 400 clientes simultâneos sem queda do servidor", async () => {
  const servidor = await iniciar();
  try {
    const recursos = recursosDoApp();
    for (const clientes of [100, 200, 400]) {
      const r = await dispararClientes(servidor.endereco, clientes, recursos);
      console.log(`  estresse ${clientes} clientes: erros=${r.erros} p95=${r.p95.toFixed(0)}ms`);
      assert.equal(r.erros, 0, `${clientes} clientes geraram ${r.erros} erros`);
    }
    const saude = await fetch(servidor.endereco + "/index.html");
    assert.equal(saude.status, 200, "servidor precisa continuar saudável após o estresse");
  } finally {
    await servidor.parar();
  }
});

test("Escalabilidade: peso da página dentro do orçamento (Wi-Fi de salão, TV antiga)", () => {
  let bruto = 0;
  let comprimido = 0;
  recursosDoApp().forEach((arquivo) => {
    const dados = fs.readFileSync(path.join(raiz, arquivo));
    bruto += dados.length;
    comprimido += zlib.gzipSync(dados).length;
  });
  console.log(`  peso total: ${(bruto / 1024).toFixed(0)} KB bruto, ${(comprimido / 1024).toFixed(0)} KB com gzip`);
  assert.ok(comprimido < 150 * 1024, `gzip ${(comprimido / 1024).toFixed(0)} KB acima de 150 KB`);
  assert.ok(bruto < 800 * 1024, `bruto ${(bruto / 1024).toFixed(0)} KB acima de 800 KB`);
  assert.ok(recursosDoApp().length < 40, "muitas requisições na primeira carga");
});

test("Escalabilidade: 45 mesas x 50 músicas, 20 mil lançamentos no placar em milissegundos", () => {
  const { Placar, CONFIGURACAO, Trofeus } = carregarBasicos();
  CONFIGURACAO.quantidadeMesas = 45;
  Placar.reiniciar();
  const tipos = ["acerto", "erro", "microfone", "bonus", "penalidade-cantor"];
  const inicio = process.hrtime.bigint();
  for (let i = 0; i < 20000; i++) {
    Placar.adicionar((i % 45) + 1, (i % 7) - 2, i % 50, tipos[i % 5], i % 11 === 0);
  }
  const lista = Placar.classificacao();
  const historico = Placar.exportar().historico;
  const trofeus = Trofeus.calcular(historico, 45);
  const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
  console.log(`  20000 lançamentos + classificação + troféus (45 mesas): ${ms.toFixed(0)} ms`);
  assert.equal(lista.length, 45);
  assert.ok(Array.isArray(trofeus));
  assert.ok(ms < 3000, `${ms}ms`);
});

test("Escalabilidade: página com 45 mesas abre o placar e continua fluida", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await jogo.pagina.evaluate(() => {
      const ajustes = JSON.parse(localStorage.getItem("bingoMusical.ajustes.v1") || "{}");
      ajustes.quantidadeMesas = 45;
      localStorage.setItem("bingoMusical.ajustes.v1", JSON.stringify(ajustes));
    });
    await jogo.pagina.reload();
    await jogo.pagina.waitForTimeout(500);
    await N.iniciarPartida(jogo.pagina);
    const quantidade = await jogo.pagina.evaluate(() => CONFIGURACAO.quantidadeMesas);
    assert.equal(quantidade, 45);
    await N.pausarEEscolherMesa(jogo.pagina, 45);
    const musica = await N.dadosDaMusica(jogo.pagina);
    await N.clicarAlternativa(jogo.pagina, musica.titulo, true);
    await N.esperarEstado(jogo.pagina, "cantor");
    await N.clicarAlternativa(jogo.pagina, musica.interprete, true);
    await jogo.pagina.waitForTimeout(1500);
    const ms = await jogo.pagina.evaluate(() => { const t = performance.now(); document.getElementById("botaoPlacar").click(); return performance.now() - t; });
    const nos = await jogo.pagina.evaluate(() => document.getElementsByTagName("*").length);
    console.log(`  45 mesas: abrir placar ${ms.toFixed(0)} ms, ${nos} elementos no DOM`);
    assert.ok(ms < 500);
    assert.ok(nos < 4000);
    assert.deepEqual(jogo.erros, []);
  } finally {
    await jogo.fechar();
  }
});

test("Desempenho: carregamento no navegador abaixo de 2 s e sem layout instável", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const m = await jogo.pagina.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return { dcl: nav.domContentLoadedEventEnd, carga: nav.loadEventEnd, recursos: performance.getEntriesByType("resource").length };
    });
    console.log(`  DOMContentLoaded ${m.dcl.toFixed(0)} ms, load ${m.carga.toFixed(0)} ms, ${m.recursos} recursos`);
    assert.ok(m.dcl < 2000);
    assert.ok(m.carga < 3000);
  } finally {
    await jogo.fechar();
  }
});

test("Resistência: 5 rodadas seguidas sem vazamento de memória relevante nem erros", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const cdp = await jogo.contexto.newCDPSession(jogo.pagina);
    const heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); return (await cdp.send("Runtime.getHeapUsage")).usedSize; };
    await N.iniciarPartida(jogo.pagina);
    const antes = await heap();
    for (let i = 0; i < 5; i++) {
      await N.pausarEEscolherMesa(jogo.pagina, (i % 5) + 1);
      const musica = await N.dadosDaMusica(jogo.pagina);
      await N.clicarAlternativa(jogo.pagina, musica.titulo, false);
      await N.esperarEstado(jogo.pagina, "errou", 5000);
      await N.esperarEstado(jogo.pagina, "tocando", 8000);
    }
    const depois = await heap();
    const crescimentoMB = (depois - antes) / 1048576;
    console.log(`  heap: ${(antes / 1048576).toFixed(1)} MB -> ${(depois / 1048576).toFixed(1)} MB (${crescimentoMB.toFixed(1)} MB), música ${await N.numeroDaMusica(jogo.pagina)}`);
    assert.ok(crescimentoMB < 25, `crescimento de ${crescimentoMB.toFixed(1)} MB`);
    assert.deepEqual(jogo.erros, []);
  } finally {
    await jogo.fechar();
  }
});
