const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");
const { carregarBasicos } = require("./auxiliares/carregar-modulos");

const filtroErros = (erros) => erros.filter((erro) => !/Failed to load resource|MEDIA_ELEMENT_ERROR|net::ERR/i.test(erro));

test("Unitário: padrões iguais ao certificado original", () => {
  const { Certificado } = carregarBasicos();
  const p = Certificado.normalizarPersonalizacao(null);
  assert.equal(p.faixa, "CERTIFICADO DE MESA CAMPEÃ");
  assert.equal(p.subtitulo, "ANOS DOURADOS");
  assert.equal(p.cargoEsquerda, "Apresentador(a) do evento");
  assert.equal(p.cargoDireita, "Equipe Bingo Musical");
  assert.equal(p.nomeDireita, "Bingo Musical");
  assert.equal(p.nome, "");
  assert.equal(p.podio, false);
});

test("Unitário: aceita texto livre, limita o tamanho e ignora lixo", () => {
  const { Certificado } = carregarBasicos();
  const p = Certificado.normalizarPersonalizacao({ nome: "CAMPEÃO", cargoEsquerda: "Responsável pela festa", mensagem: "x".repeat(900), faixa: "   ", podio: "sim", inventado: 1 });
  assert.equal(p.nome, "CAMPEÃO");
  assert.equal(p.cargoEsquerda, "Responsável pela festa");
  assert.equal(p.mensagem.length, 260);
  assert.equal(p.faixa, "CERTIFICADO DE MESA CAMPEÃ");
  assert.equal(p.podio, false);
  assert.equal(p.inventado, undefined);
});

test("Unitário: salvar, carregar e restaurar", () => {
  const { Certificado, CONFIGURACAO, localStorage } = carregarBasicos();
  Certificado.salvarPersonalizacao({ nome: "CAMPEÃO", nomeDireita: "Maria" });
  assert.ok(localStorage.dados[CONFIGURACAO.chaveCertificado]);
  assert.equal(Certificado.carregarPersonalizacao().nomeDireita, "Maria");
  Certificado.restaurarPersonalizacao();
  assert.equal(Certificado.carregarPersonalizacao().nomeDireita, "Bingo Musical");
  assert.equal(localStorage.dados[CONFIGURACAO.chaveCertificado], undefined);
});

test("E2E: Preparar evento > Certificado abre o modelo, salva o texto e mantém depois de recarregar", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    await pagina.waitForSelector("#certificado:not([hidden])");
    assert.equal(await pagina.getAttribute("#certificado", "data-pai"), "preparacao");
    assert.match(await pagina.getAttribute("#certificados img", "alt"), /Modelo de certificado/);
    const antes = await pagina.getAttribute("#certificados img", "src");
    await pagina.fill("#campoCertNome", "CAMPEÃO");
    await pagina.fill("#campoCertCargoEsq", "Responsável pela festa");
    await pagina.fill("#campoCertNomeEsq", "Dona Maria");
    await pagina.fill("#campoCertFaixa", "CERTIFICADO DE CAMPEÃO");
    await pagina.waitForTimeout(1200);
    const depois = await pagina.getAttribute("#certificados img", "src");
    assert.notEqual(antes, depois);
    await pagina.reload();
    await pagina.waitForTimeout(500);
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    assert.equal(await pagina.inputValue("#campoCertNome"), "CAMPEÃO");
    assert.equal(await pagina.inputValue("#campoCertCargoEsq"), "Responsável pela festa");
    assert.equal(await pagina.inputValue("#campoCertFaixa"), "CERTIFICADO DE CAMPEÃO");
    await pagina.click("#botaoRestaurarCertificado");
    assert.equal(await pagina.inputValue("#campoCertNome"), "");
    assert.equal(await pagina.inputValue("#campoCertCargoEsq"), "Apresentador(a) do evento");
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("E2E: teclas de atalho não disparam enquanto escreve nos campos do certificado", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => document.getElementById("botaoCartaoCertificado").click());
    await pagina.click("#campoCertNome");
    await pagina.keyboard.type("Dona Lu 1 f l p");
    assert.equal(await pagina.inputValue("#campoCertNome"), "Dona Lu 1 f l p");
    assert.equal(await pagina.isVisible("#certificado"), true);
  } finally {
    await jogo.fechar();
  }
});

test("E2E: com mesas pontuadas, o certificado usa o nome escolhido e o pódio gera 3 imagens", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => {
      Placar.adicionar(3, 50, 0, "acerto", false);
      Placar.adicionar(5, 40, 1, "acerto", false);
      Placar.adicionar(7, 30, 2, "acerto", false);
      Preparacao.abrirCertificado();
    });
    await pagina.waitForSelector("#certificado:not([hidden])");
    assert.equal(await pagina.locator("#certificados img").count(), 1);
    assert.match(await pagina.getAttribute("#certificados img", "alt"), /1º lugar/);
    assert.equal(await pagina.getAttribute("#certificado", "data-pai"), null);
    await pagina.evaluate(() => { document.getElementById("personalizarCertificado").open = true; });
    await pagina.check("#caixaCertPodio");
    await pagina.waitForFunction(() => document.querySelectorAll("#certificados img").length === 3, null, { timeout: 15000 });
    const alts = await pagina.$$eval("#certificados img", (imgs) => imgs.map((i) => i.alt));
    assert.match(alts[1], /2º lugar/);
    assert.match(alts[2], /3º lugar/);
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("E2E: nome em branco e modelo geram imagens diferentes do padrão e PDF válido", async () => {
  const jogo = await N.abrirJogo();
  try {
    const { pagina } = jogo;
    const resultado = await pagina.evaluate(async () => {
      const base = { mesa: "Mesa 2", numeroMesa: 2, pontos: 80, posicao: 1, totalMesas: 21, trofeus: [], momento: new Date(2026, 11, 20, 19, 0) };
      const a = Certificado.jpegEmBytes(Certificado.gerarCanvas(base)).dataUrl;
      const b = Certificado.jpegEmBytes(Certificado.gerarCanvas(Object.assign({}, base, { personalizacao: { nomeEmBranco: true } }))).dataUrl;
      const c = Certificado.jpegEmBytes(Certificado.gerarCanvas(Object.assign({}, base, { personalizacao: { nome: "CAMPEÃO", mensagem: "pela vitória em {mesas} mesas", cargoDireita: "Responsável pela festa", nomeDireita: "Dona Maria Aparecida de Souza Lima" } }))).dataUrl;
      const pdf = Certificado.montarPdf([Certificado.jpegEmBytes(Certificado.gerarCanvas(Object.assign({}, base, { exemplo: true, mesa: "" })))]);
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      return { ab: a !== b, ac: a !== c, bc: b !== c, cabeca: String.fromCharCode.apply(null, bytes.slice(0, 5)) };
    });
    assert.deepEqual(resultado, { ab: true, ac: true, bc: true, cabeca: "%PDF-" });
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("Código: o selo mostra a colocação da mesa", () => {
  const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "js", "certificado.js"), "utf8");
  assert.ok(fonte.indexOf("${posicao || 1}º") !== -1);
  assert.ok(fonte.indexOf("desenharSelo(c, largura / 2, 1395, dados.posicao)") !== -1);
});
