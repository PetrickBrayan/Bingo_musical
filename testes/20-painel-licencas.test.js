const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const N = require("./auxiliares/navegador");

const pastaDoPainel = path.join(__dirname, "..", "..", "painel-licencas");
const existe = fs.existsSync(path.join(pastaDoPainel, "index.html"));
const filtroErros = (erros) => erros.filter((erro) => !/Failed to load resource|net::ERR/i.test(erro));

async function abrirPainel() {
  const navegador = await N.carregarPlaywright().chromium.launch();
  const contexto = await navegador.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (erro) => erros.push("pageerror: " + erro.message));
  pagina.on("console", (msg) => { if (msg.type() === "error") { erros.push("console: " + msg.text()); } });
  pagina.on("dialog", (dialogo) => dialogo.accept());
  await pagina.goto("file://" + path.join(pastaDoPainel, "index.html"));
  return { navegador, contexto, pagina, erros, fechar: () => navegador.close() };
}

async function prepararBase(pagina) {
  await pagina.click('[data-aba="chaves"]');
  await pagina.click("#botaoGerarChaves");
  await pagina.waitForFunction(() => document.getElementById("campoChavePublica").value.length > 20);
  await pagina.click('[data-aba="clientes"]');
  await pagina.fill("#campoClienteNome", "Associação Boa Vista");
  await pagina.fill("#campoClienteContato", "Dona Maria");
  await pagina.fill("#campoClienteTelefone", "(11) 99999-0000");
  await pagina.click("#botaoSalvarCliente");
}

test("Painel: sem chave, não emite; com chave gerada, emite e a assinatura vale no jogo", { skip: !existe }, async () => {
  const painel = await abrirPainel();
  try {
    const { pagina } = painel;
    await pagina.click('[data-aba="nova"]');
    assert.equal(await pagina.isVisible("#avisoSemChave"), true);
    await prepararBase(pagina);
    await pagina.click('[data-aba="nova"]');
    assert.equal(await pagina.isVisible("#avisoSemChave"), false);
    await pagina.fill("#campoLicencaEvento", "Confraternização 2026");
    await pagina.fill("#campoLicencaDataEvento", "2030-06-20");
    await pagina.selectOption("#campoLicencaPagamento", "pago");
    await pagina.fill("#campoLicencaValor", "300");
    await pagina.fill("#campoLicencaMesas", "15");
    await pagina.click("#botaoEmitir");
    await pagina.waitForSelector("#resultadoEmissao:not([hidden])");
    const codigo = await pagina.inputValue("#campoCodigoEmitido");
    const chavePublica = await pagina.inputValue("#campoChavePublica");
    assert.match(codigo, /^BM1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    assert.equal(await pagina.evaluate((c) => Assinatura.conferirLicenca(Dados.obter().chavePublica, c), codigo), true);
    assert.deepEqual(filtroErros(painel.erros), []);

    const jogo = await N.abrirJogo({ chavePublica });
    try {
      await jogo.pagina.evaluate(() => document.getElementById("botaoSeloLicenca").click());
      await jogo.pagina.check("#caixaTermosLicenca");
      await jogo.pagina.fill("#campoCodigoLicenca", codigo);
      await jogo.pagina.click("#botaoAtivarLicenca");
      await jogo.pagina.waitForFunction(() => Licenca.situacao().modo === "licenciado");
      const r = await jogo.pagina.evaluate(() => ({ cliente: Licenca.situacao().dados.cliente, evento: Licenca.situacao().dados.evento, id: Licenca.situacao().dados.id, mesas: Licenca.limites().mesas, ate: Licenca.situacao().dados.validaAte }));
      assert.equal(r.cliente, "Associação Boa Vista");
      assert.equal(r.evento, "Confraternização 2026");
      assert.match(r.id, /^BM-\d{4}-0001$/);
      assert.equal(r.mesas, 15);
      assert.equal(r.ate, "2030-06-23");
    } finally {
      await jogo.fechar();
    }
  } finally {
    await painel.fechar();
  }
});

test("Painel: tipos gratuita e teste ajustam pagamento e validade sozinhos", { skip: !existe }, async () => {
  const painel = await abrirPainel();
  try {
    const { pagina } = painel;
    await prepararBase(pagina);
    await pagina.click('[data-aba="nova"]');
    await pagina.selectOption("#campoLicencaTipo", "gratuita");
    assert.equal(await pagina.inputValue("#campoLicencaPagamento"), "isento");
    await pagina.selectOption("#campoLicencaTipo", "teste");
    const hojeMais7 = await pagina.evaluate(() => Dados.somarDias(Dados.hoje(), 7));
    assert.equal(await pagina.inputValue("#campoLicencaValidaAte"), hojeMais7);
    await pagina.selectOption("#campoLicencaTipo", "mestra");
    assert.equal(await pagina.inputValue("#campoLicencaValidaAte"), "");
    assert.equal(await pagina.isDisabled("#campoLicencaValidaAte"), true);
    await pagina.fill("#campoLicencaEvento", "Uso próprio");
    await pagina.click("#botaoEmitir");
    await pagina.waitForSelector("#resultadoEmissao:not([hidden])");
    const sem = await pagina.evaluate(() => Dados.obter().licencas[0]);
    assert.equal(sem.validaAte, "");
    assert.equal(sem.tipo, "mestra");
  } finally {
    await painel.fechar();
  }
});

test("Painel: licença paga pendente pede confirmação; pagamento e revogação atualizam o resumo", { skip: !existe }, async () => {
  const painel = await abrirPainel();
  try {
    const { pagina } = painel;
    await prepararBase(pagina);
    await pagina.click('[data-aba="nova"]');
    await pagina.fill("#campoLicencaEvento", "Baile de Natal");
    await pagina.fill("#campoLicencaDataEvento", "2030-12-20");
    await pagina.fill("#campoLicencaValor", "400");
    await pagina.click("#botaoEmitir");
    await pagina.waitForSelector("#dialogoAcao[open]");
    await pagina.click("#botaoConfirmarDialogo");
    await pagina.waitForSelector("#resultadoEmissao:not([hidden])");
    await pagina.click('[data-aba="resumo"]');
    assert.match(await pagina.innerText("#cartoesResumo"), /A receber\s*R\$\s?400,00/);
    await pagina.click("#corpoLicencas >> text=Pagamento");
    await pagina.waitForSelector("#dialogoAcao[open]");
    await pagina.fill("#campoDialogo", "400");
    await pagina.click("#botaoConfirmarDialogo");
    await pagina.waitForFunction(() => /Recebido\s*R\$\s?400,00/.test(document.getElementById("cartoesResumo").innerText));
    await pagina.click("#corpoLicencas >> text=Revogar");
    await pagina.waitForSelector("#dialogoAcao[open]");
    await pagina.fill("#campoDialogo", "teste de revogação");
    await pagina.click("#botaoConfirmarDialogo");
    await pagina.waitForFunction(() => /Revogada/.test(document.getElementById("corpoLicencas").innerText));
    const revogadas = await pagina.evaluate(() => Dados.idsRevogados());
    assert.equal(revogadas.length, 1);
    assert.deepEqual(filtroErros(painel.erros), []);
  } finally {
    await painel.fechar();
  }
});

test("Painel: chave privada baixada e recarregada emite licenças válidas para a mesma chave pública", { skip: !existe }, async () => {
  const painel = await abrirPainel();
  try {
    const { pagina } = painel;
    const chaves = await pagina.evaluate(() => Assinatura.gerarChaves());
    const arquivo = await pagina.evaluate((c) => Assinatura.arquivoDaChavePrivada(c), chaves);
    const lida = await pagina.evaluate((texto) => Assinatura.lerArquivoDaChavePrivada(texto), arquivo);
    assert.equal(lida.chavePublica, chaves.chavePublica);
    const invalida = await pagina.evaluate(() => Assinatura.lerArquivoDaChavePrivada('{"tipo":"outra"}'));
    assert.equal(invalida, null);
    const adulterada = await pagina.evaluate((texto) => Assinatura.lerArquivoDaChavePrivada(texto.replace(/"chavePublica": "./, '"chavePublica": "B')), arquivo);
    assert.equal(adulterada, null);
  } finally {
    await painel.fechar();
  }
});

test("Painel: backup, planilha e arquivo de revogadas saem corretos", { skip: !existe }, async () => {
  const painel = await abrirPainel();
  try {
    const { pagina } = painel;
    await prepararBase(pagina);
    await pagina.click('[data-aba="nova"]');
    await pagina.fill("#campoLicencaEvento", "Festa; com \"aspas\"");
    await pagina.selectOption("#campoLicencaTipo", "gratuita");
    await pagina.click("#botaoEmitir");
    await pagina.waitForSelector("#resultadoEmissao:not([hidden])");
    const csv = await pagina.evaluate(() => Dados.csv());
    assert.match(csv, /^\ufeff"Código";"Cliente"/);
    assert.match(csv, /"Festa; com ""aspas"""/);
    await pagina.click('[data-aba="chaves"]');
    const [download] = await Promise.all([pagina.waitForEvent("download"), pagina.click("#botaoBaixarRevogadas")]);
    assert.equal(download.suggestedFilename(), "licencas-revogadas.json");
    const conteudo = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    assert.deepEqual(conteudo, { revogadas: [] });
    const copia = await pagina.evaluate(() => JSON.stringify(Dados.obter()));
    await pagina.evaluate(() => Dados.substituirTudo({}));
    assert.equal(await pagina.evaluate(() => Dados.obter().licencas.length), 0);
    await pagina.evaluate((texto) => Dados.substituirTudo(JSON.parse(texto)), copia);
    assert.equal(await pagina.evaluate(() => Dados.obter().licencas.length), 1);
  } finally {
    await painel.fechar();
  }
});
