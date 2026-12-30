const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");
const L = require("./auxiliares/licencas");

const chaves = L.gerarChaves();
const outrasChaves = L.gerarChaves();
const filtroErros = (erros) => erros.filter((erro) => !/Failed to load resource|MEDIA_ELEMENT_ERROR|net::ERR/i.test(erro));
const abrir = (opcoes) => N.abrirJogo(Object.assign({ chavePublica: chaves.publicaBase64 }, opcoes));

test("Sem chave pública instalada, o controle fica desligado e o jogo é completo", async () => {
  const jogo = await N.abrirJogo();
  try {
    const r = await jogo.pagina.evaluate(() => ({ ativo: Licenca.licenciamentoAtivo(), modo: Licenca.situacao().modo, selo: document.getElementById("botaoSeloLicenca").hidden, mesas: Licenca.limites().mesas }));
    assert.equal(r.ativo, false);
    assert.equal(r.modo, "desativado");
    assert.equal(r.selo, true);
    assert.equal(r.mesas, 45);
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("Com controle ligado e sem licença: demonstração com limites e selo visível", async () => {
  const jogo = await abrir();
  try {
    const { pagina } = jogo;
    const r = await pagina.evaluate(() => ({ modo: Licenca.situacao().modo, mesas: CONFIGURACAO.quantidadeMesas, musicas: MUSICAS.length, selo: document.getElementById("botaoSeloLicenca").textContent }));
    assert.equal(r.modo, "demonstracao");
    assert.equal(r.mesas, 4);
    assert.equal(r.musicas, 8);
    assert.match(r.selo, /Demonstração/);
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("Licença válida libera tudo e respeita o limite de mesas do contrato", async () => {
  const codigo = L.emitirCodigo(chaves.privada, { maxMesas: 12 });
  const jogo = await abrir({ licencaInicial: codigo });
  try {
    const { pagina } = jogo;
    const r = await pagina.evaluate(() => ({ modo: Licenca.situacao().modo, cliente: Licenca.situacao().dados.cliente, limite: Licenca.limites().mesas, musicas: MUSICAS.length, selo: document.getElementById("botaoSeloLicenca").textContent }));
    assert.equal(r.modo, "licenciado");
    assert.equal(r.cliente, "Cliente de Teste");
    assert.equal(r.limite, 12);
    assert.ok(r.musicas > 8);
    assert.match(r.selo, /Licenciado: Cliente de Teste/);
    await pagina.evaluate(() => { Ajustes.definirQuantidadeMesas(40); });
    assert.equal(await pagina.evaluate(() => CONFIGURACAO.quantidadeMesas), 12);
  } finally {
    await jogo.fechar();
  }
});

test("Validação: assinatura de outra chave, código adulterado e formato errado são recusados", async () => {
  const jogo = await abrir();
  try {
    const { pagina } = jogo;
    const boa = L.emitirCodigo(chaves.privada, {});
    const deOutro = L.emitirCodigo(outrasChaves.privada, {});
    const partes = boa.split(".");
    const adulterada = [partes[0], Buffer.from(JSON.stringify({ id: "BM-X", cliente: "Outro", tipo: "mestra", validaAte: "" })).toString("base64").replace(/=+$/, ""), partes[2]].join(".");
    const resultados = await pagina.evaluate((codigos) => codigos.map((codigo) => Licenca.validarCodigo(codigo).motivo || "ok"), [boa, deOutro, adulterada, "lixo", "BM1.a.b", ""]);
    assert.deepEqual(resultados, ["ok", "assinatura", "assinatura", "formato", "formato", "formato"]);
  } finally {
    await jogo.fechar();
  }
});

test("Validade: expirada volta à demonstração; vence hoje ainda vale; ainda não iniciada é recusada", async () => {
  const jogo = await abrir();
  try {
    const { pagina } = jogo;
    const codigos = [
      L.emitirCodigo(chaves.privada, { validaAte: L.hoje(-1) }),
      L.emitirCodigo(chaves.privada, { validaAte: L.hoje(0) }),
      L.emitirCodigo(chaves.privada, { validaAte: "" }),
      L.emitirCodigo(chaves.privada, { validaDe: L.hoje(3), validaAte: L.hoje(10) })
    ];
    const motivos = await pagina.evaluate((lista) => lista.map((codigo) => Licenca.validarCodigo(codigo).motivo || "ok"), codigos);
    assert.deepEqual(motivos, ["expirada", "ok", "ok", "aindaNaoValida"]);
  } finally {
    await jogo.fechar();
  }
});

test("Licença expirada guardada no aparelho: jogo abre em demonstração e explica o motivo", async () => {
  const jogo = await abrir({ licencaInicial: L.emitirCodigo(chaves.privada, { validaAte: L.hoje(-2) }) });
  try {
    const { pagina } = jogo;
    const r = await pagina.evaluate(() => Licenca.situacao());
    assert.equal(r.modo, "demonstracao");
    assert.equal(r.motivo, "expirada");
  } finally {
    await jogo.fechar();
  }
});

test("Lista de cancelamentos: licença revogada volta à demonstração", async () => {
  const jogo = await abrir({ licencaInicial: L.emitirCodigo(chaves.privada, { id: "BM-2026-0099" }), revogadas: ["BM-2026-0099"] });
  try {
    const { pagina } = jogo;
    await pagina.waitForFunction(() => Licenca.situacao().modo === "demonstracao", null, { timeout: 8000 });
    assert.equal(await pagina.evaluate(() => Licenca.situacao().motivo), "revogada");
    assert.equal(await pagina.evaluate(() => CONFIGURACAO.quantidadeMesas), 4);
  } finally {
    await jogo.fechar();
  }
});

test("Tela: ativar exige aceitar os termos, recusa código ruim e ativa código bom sem recarregar", async () => {
  const jogo = await abrir();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => document.getElementById("botaoSeloLicenca").click());
    await pagina.waitForSelector("#licenca:not([hidden])");
    assert.match(await pagina.innerText("#estadoLicenca"), /demonstração/i);
    const codigo = L.emitirCodigo(chaves.privada, { cliente: "Associação Boa Vista", evento: "Confraternização 2026", maxMesas: 25 });
    await pagina.fill("#campoCodigoLicenca", codigo);
    await pagina.click("#botaoAtivarLicenca");
    assert.match(await pagina.innerText("#mensagemLicenca"), /aceita os termos/);
    await pagina.check("#caixaTermosLicenca");
    await pagina.fill("#campoCodigoLicenca", "BM1.lixo.lixo");
    await pagina.click("#botaoAtivarLicenca");
    assert.match(await pagina.innerText("#mensagemLicenca"), /Código não reconhecido|não parece/);
    await pagina.fill("#campoCodigoLicenca", codigo);
    await pagina.click("#botaoAtivarLicenca");
    await pagina.waitForFunction(() => Licenca.situacao().modo === "licenciado");
    assert.match(await pagina.innerText("#estadoLicenca"), /ativa/);
    assert.match(await pagina.innerText("#dadosLicenca"), /Associação Boa Vista/);
    assert.match(await pagina.innerText("#dadosLicenca"), /Confraternização 2026/);
    assert.equal(await pagina.evaluate(() => Licenca.termosAceitos()), true);
    await pagina.reload();
    await pagina.waitForTimeout(400);
    assert.equal(await pagina.evaluate(() => Licenca.situacao().modo), "licenciado");
    await pagina.evaluate(() => document.getElementById("botaoSeloLicenca").click());
    await pagina.click("#botaoRemoverLicenca");
    assert.equal(await pagina.evaluate(() => Licenca.situacao().modo), "demonstracao");
    assert.deepEqual(filtroErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("Tela: arquivo .lic é lido para a caixa de código", async () => {
  const jogo = await abrir();
  try {
    const { pagina } = jogo;
    await pagina.evaluate(() => document.getElementById("botaoCartaoLicenca").click());
    await pagina.waitForSelector("#licenca:not([hidden])");
    assert.equal(await pagina.getAttribute("#licenca", "data-pai"), "preparacao");
    const codigo = L.emitirCodigo(chaves.privada, {});
    await pagina.setInputFiles("#campoArquivoLicenca", { name: "licenca.lic", mimeType: "text/plain", buffer: Buffer.from(codigo + "\n") });
    await pagina.waitForFunction(() => document.getElementById("campoCodigoLicenca").value.indexOf("BM1.") === 0);
    assert.equal(await pagina.inputValue("#campoCodigoLicenca"), codigo);
  } finally {
    await jogo.fechar();
  }
});

test("Demonstração marca o certificado e o relatório; licença válida deixa limpo", async () => {
  const demo = await abrir();
  const cheia = await abrir({ licencaInicial: L.emitirCodigo(chaves.privada, {}) });
  try {
    const gerar = () => {
      const base = { mesa: "Mesa 2", numeroMesa: 2, pontos: 80, posicao: 1, totalMesas: 4, trofeus: [], momento: new Date(2026, 11, 20, 19, 0) };
      return Certificado.gerarCanvas(base).toDataURL("image/png");
    };
    const a = await demo.pagina.evaluate(gerar);
    const b = await cheia.pagina.evaluate(gerar);
    assert.notEqual(a, b);
    const semControle = await N.abrirJogo();
    try {
      const c = await semControle.pagina.evaluate(gerar);
      assert.equal(c, b);
    } finally {
      await semControle.fechar();
    }
  } finally {
    await demo.fechar();
    await cheia.fechar();
  }
});
