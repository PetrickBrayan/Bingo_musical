const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("./auxiliares/navegador");
const { carregarModulos } = require("./auxiliares/carregar-modulos");
const jsQR = N.carregarJsQR();

const configuracaoBase = {
  planos: [
    { id: "diario", nome: "Diário", horas: 30, preco: 19.9, ativo: true, descricao: "Do início do dia até as 6h da manhã seguinte." },
    { id: "mensal", nome: "Mensal", horas: 720, preco: 79.9, ativo: true, descricao: "30 dias seguidos." }
  ],
  pixTipo: "telefone", pixChave: "22998338818", pixNome: "PETRICK TESTE", pixCidade: "BRASIL", whatsapp: "22999990000", maxMesas: 45
};

function banco(extra) {
  return {
    admin: "admin@teste.com",
    contas: { "admin@teste.com": { uid: "admin1", senha: "admin123" } },
    docs: Object.assign({ "configuracao/geral": configuracaoBase }, extra || {})
  };
}

const naoErros = (erros) => erros.filter((erro) => !/Failed to load resource|net::ERR/i.test(erro));
const dadosDoBanco = (pagina) => pagina.evaluate(() => JSON.parse(localStorage.getItem("__bancoFalso")));

async function abrirTelaDeCadastro(pagina) {
  await pagina.waitForSelector("#acesso:not([hidden])");
  await pagina.click("#botaoIrParaCadastro");
}

async function preencherCadastro(pagina, email, extras) {
  const dados = Object.assign({ nome: "Maria da Silva", telefone: "(22) 99999-1111", entidade: "Grupo Boa Vista", senha: "senha1234", confirmacao: "senha1234", termos: true }, extras);
  await pagina.fill("#campoCadastroNome", dados.nome);
  await pagina.fill("#campoCadastroEmail", email);
  await pagina.fill("#campoCadastroTelefone", dados.telefone);
  await pagina.fill("#campoCadastroEntidade", dados.entidade);
  await pagina.fill("#campoCadastroSenha", dados.senha);
  await pagina.fill("#campoCadastroConfirmacao", dados.confirmacao);
  await pagina.setChecked("#caixaTermosConta", dados.termos);
}

async function cadastrar(pagina, email, extras) {
  await abrirTelaDeCadastro(pagina);
  await preencherCadastro(pagina, email, extras);
  await pagina.click("#botaoCriarConta");
  await pagina.waitForSelector("#vistaPainel:not([hidden])", { timeout: 8000 }).catch(async () => {
    throw new Error("cadastro: " + JSON.stringify(await pagina.evaluate(() => ({ a: document.getElementById("acesso").hidden, c: document.getElementById("conta").hidden, vp: document.getElementById("vistaPainel").hidden, m: document.getElementById("mensagemAcesso").textContent, vals: [...document.querySelectorAll("#formularioCadastro input")].map((i) => i.value).join("|"), mc: document.getElementById("mensagemConta").textContent, u: Conta.obterEstado().usuario, sit: Licenca.situacao().modo, est: document.body.dataset.estado }))));
  });
}

async function entrarComoCliente(pagina, email, senha) {
  if (!(await pagina.isVisible("#acesso"))) {
    await pagina.click("#botaoSeloLicenca");
  }
  await pagina.waitForSelector("#acesso:not([hidden]) #vistaEntrar:not([hidden])");
  await pagina.fill("#campoEntrarEmail", email);
  await pagina.fill("#campoEntrarSenha", senha || "senha1234");
  await pagina.click("#botaoEntrar");
  await pagina.waitForSelector("#acesso", { state: "hidden", timeout: 8000 }).catch(async (erro) => { throw new Error("portao: " + JSON.stringify(await pagina.evaluate(() => ({ m: document.getElementById("mensagemAcesso").textContent, busy: document.getElementById("acesso").getAttribute("aria-busy"), u: Conta.obterEstado().usuario, e: document.getElementById("campoEntrarEmail").value, s: document.getElementById("campoEntrarSenha").value, v: document.getElementById("vistaEntrar").hidden })))); });
  const apareceu = await pagina.waitForSelector("#vistaPainel:not([hidden])", { timeout: 3000 }).then(() => true, () => false);
  if (!apareceu) {
    await pagina.click("#botaoSeloLicenca");
  }
  await pagina.waitForSelector("#vistaPainel:not([hidden])");
}

async function abrirAdmin(jogo) {
  const admin = await jogo.contexto.newPage();
  const erros = [];
  admin.on("pageerror", (erro) => erros.push("pageerror: " + erro.message));
  await admin.goto(jogo.servidor.endereco + "/admin/");
  admin.erros = erros;
  return admin;
}

async function entrarComoAdmin(admin) {
  await admin.waitForSelector("#areaEntrada:not([hidden])");
  await admin.fill("#campoAdminEmail", "admin@teste.com");
  await admin.fill("#campoAdminSenha", "admin123");
  await admin.click("#botaoAdminEntrar");
  await admin.waitForSelector("#areaAdmin:not([hidden])");
}

test("Pix: CRC16 confere com o valor de referência e o código gerado é válido", () => {
  const { Pix } = carregarModulos(["pix.js"], ["Pix"]);
  assert.equal(Pix.crc16("123456789"), "29B1");
  const codigo = Pix.gerarPayload({ chave: "(22) 99833-8818", tipo: "telefone", nome: "Petrick Brayan Mendonça Marques", cidade: "Cabo Frio", valor: 19.9, referencia: "BM7K3Q9X" });
  assert.match(codigo, /^000201010211/);
  assert.ok(codigo.includes("0014br.gov.bcb.pix0114+5522998338818"));
  assert.ok(codigo.includes("540519.90"));
  assert.ok(codigo.includes("5802BR"));
  assert.ok(codigo.includes("5925PETRICK BRAYAN MENDONCA M"));
  assert.ok(codigo.includes("6009CABO FRIO"));
  assert.ok(codigo.includes("0508BM7K3Q9X"));
  assert.equal(codigo.slice(-4), Pix.crc16(codigo.slice(0, -4)));
  assert.equal(Pix.gerarPayload({ chave: "", tipo: "telefone" }), "");
  assert.equal(Pix.normalizarChave("+55 22 99833-8818", "telefone"), "+5522998338818");
  assert.equal(Pix.normalizarChave("123.456.789-09", "cpf"), "12345678909");
});

test("Conta: sem login o jogo roda em demonstração e abre a tela de entrada", async () => {
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco() });
  try {
    await jogo.pagina.waitForSelector("#acesso:not([hidden])");
    assert.equal(await jogo.pagina.isVisible("#vistaEntrar"), true);
    assert.equal(await jogo.pagina.evaluate(() => document.body.dataset.acesso), "aberto");
    assert.equal(await jogo.pagina.isVisible("#conta"), false);
    await jogo.pagina.keyboard.press("Escape");
    assert.equal(await jogo.pagina.isVisible("#acesso"), true);
    await jogo.pagina.click("#botaoDemonstracao");
    assert.equal(await jogo.pagina.isVisible("#acesso"), false);
    const situacao = await jogo.pagina.evaluate(() => ({ modo: Licenca.situacao().modo, mesas: Licenca.limites().mesas, selo: document.getElementById("botaoSeloLicenca").textContent, oculto: document.getElementById("botaoSeloLicenca").hidden }));
    assert.equal(situacao.modo, "demonstracao");
    assert.equal(situacao.mesas, 4);
    assert.equal(situacao.oculto, false);
    assert.match(situacao.selo, /entrar ou assinar/);
    assert.deepEqual(naoErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("Conta: cadastro valida os campos e grava o perfil e o aceite dos termos", async () => {
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco() });
  try {
    const p = jogo.pagina;
    await abrirTelaDeCadastro(p);
    await p.click("#botaoCriarConta");
    assert.match(await p.innerText("#mensagemAcesso"), /nome completo/i);
    await preencherCadastro(p, "maria@teste.com", { confirmacao: "outra-senha" });
    await p.click("#botaoCriarConta");
    assert.match(await p.innerText("#mensagemAcesso"), /confirmação/i);
    await preencherCadastro(p, "maria@teste.com", { termos: false });
    await p.click("#botaoCriarConta");
    assert.match(await p.innerText("#mensagemAcesso"), /termos/i);
    await preencherCadastro(p, "Maria@Teste.com");
    await p.click("#botaoCriarConta");
    await p.waitForSelector("#vistaPainel:not([hidden])");
    const registro = await dadosDoBanco(p);
    const perfil = Object.keys(registro.docs).filter((chave) => chave.indexOf("usuarios/") === 0).map((chave) => registro.docs[chave])[0];
    assert.equal(perfil.email, "maria@teste.com");
    assert.equal(perfil.nome, "Maria da Silva");
    assert.equal(perfil.telefone, "22999991111");
    assert.equal(perfil.termosVersao, "2026-12-22");
    assert.ok(perfil.termosAceitoEm && perfil.criadoEm);
    assert.match(await p.innerText("#estadoConta"), /demonstração/i);
    await p.click("#botaoSairConta");
    await p.waitForSelector("#acesso:not([hidden]) #vistaEntrar:not([hidden])");
    await p.click("#botaoIrParaCadastro");
    await preencherCadastro(p, "maria@teste.com");
    await p.click("#botaoCriarConta");
    await p.waitForFunction(() => /Já existe uma conta/.test(document.getElementById("mensagemAcesso").textContent));
    assert.deepEqual(naoErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("Conta: Enter envia o formulário de entrada e a senha pode ser mostrada", async () => {
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco() });
  try {
    const p = jogo.pagina;
    await p.waitForSelector("#acesso:not([hidden])");
    await p.fill("#campoEntrarEmail", "ninguem@teste.com");
    await p.fill("#campoEntrarSenha", "qualquer123");
    await p.click('[data-alvo="campoEntrarSenha"]');
    assert.equal(await p.getAttribute("#campoEntrarSenha", "type"), "text");
    await p.press("#campoEntrarSenha", "Enter");
    await p.waitForFunction(() => /incorretos/.test(document.getElementById("mensagemAcesso").textContent));
    await p.click("#botaoIrParaCadastro");
    await p.fill("#campoCadastroSenha", "abc");
    assert.equal(await p.getAttribute("#forcaDaSenha", "data-nivel"), "1");
    await p.fill("#campoCadastroSenha", "Senha-Forte-2026!");
    assert.equal(await p.getAttribute("#forcaDaSenha", "data-nivel"), "3");
    await p.click("#botaoLerTermos");
    assert.equal(await p.isVisible("#termosAcesso"), true);
    await p.keyboard.press("Escape");
    assert.equal(await p.isVisible("#termosAcesso"), false);
    assert.equal(await p.isVisible("#acesso"), true);
  } finally {
    await jogo.fechar();
  }
});

test("Conta: login errado avisa, recuperar senha registra o pedido", async () => {
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco() });
  try {
    const p = jogo.pagina;
    await p.waitForSelector("#acesso:not([hidden])");
    await p.fill("#campoEntrarEmail", "ninguem@teste.com");
    await p.fill("#campoEntrarSenha", "qualquer123");
    await p.click("#botaoEntrar");
    await p.waitForFunction(() => /incorretos/.test(document.getElementById("mensagemAcesso").textContent));
    await p.click("#botaoIrParaRecuperar");
    await p.fill("#campoRecuperarEmail", "ninguem@teste.com");
    await p.click("#botaoEnviarRecuperacao");
    await p.waitForFunction(() => /link chegará/.test(document.getElementById("mensagemAcesso").textContent));
    assert.deepEqual((await dadosDoBanco(p)).recuperacoes, ["ninguem@teste.com"]);
  } finally {
    await jogo.fechar();
  }
});

test("Fluxo completo: plano diário, Pix com QR válido, admin confirma e o acesso libera", async () => {
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco() });
  try {
    const p = jogo.pagina;
    await cadastrar(p, "cliente@teste.com");
    await p.waitForSelector("#gradePlanos .cartao-plano");
    assert.equal(await p.locator("#gradePlanos .cartao-plano").count(), 2);
    assert.match(await p.innerText("#gradePlanos"), /R\$ 19,90/);
    assert.match(await p.innerText("#gradePlanos"), /R\$ 79,90/);
    await p.click('[data-plano="diario"]');
    await p.waitForSelector("#vistaPagamento:not([hidden])");
    const payload = await p.inputValue("#campoPixCopia");
    assert.match(payload, /^000201/);
    assert.ok(payload.includes("+5522998338818"));
    assert.ok(payload.includes("540519.90"));
    const crcConfere = await p.evaluate((texto) => texto.slice(-4) === Pix.crc16(texto.slice(0, -4)), payload);
    assert.equal(crcConfere, true);
    await p.waitForSelector('#qrPix[data-pronto="1"]');
    const imagem = await p.evaluate(() => {
      const tela = document.getElementById("qrPix");
      const dados = tela.getContext("2d").getImageData(0, 0, tela.width, tela.height);
      return { largura: tela.width, altura: tela.height, pixels: Array.from(dados.data) };
    });
    const lido = jsQR(Uint8ClampedArray.from(imagem.pixels), imagem.largura, imagem.altura);
    assert.ok(lido, "o QR Code deveria ser legível");
    assert.equal(lido.data, payload);
    assert.match(await p.innerText("#dadosPix"), /PETRICK TESTE/);
    await p.click("#botaoJaPaguei");
    await p.waitForFunction(() => /Pagamento informado/.test(document.getElementById("botaoJaPaguei").textContent));
    const registro = await dadosDoBanco(p);
    const pedidoGravado = Object.keys(registro.docs).filter((chave) => chave.indexOf("pedidos/") === 0).map((chave) => registro.docs[chave])[0];
    assert.equal(pedidoGravado.status, "informado");
    assert.equal(pedidoGravado.planoId, "diario");
    assert.equal(pedidoGravado.valor, 19.9);
    assert.match(pedidoGravado.referencia, /^BM[A-Z0-9]{6}$/);

    const admin = await abrirAdmin(jogo);
    await entrarComoAdmin(admin);
    await admin.click('[data-aba="pedidos"]');
    const referencia = pedidoGravado.referencia;
    await admin.waitForSelector(`li[data-pedido="${referencia}"]`);
    assert.match(await admin.innerText(`li[data-pedido="${referencia}"]`), /Cliente diz que pagou/);
    await admin.click(`#confirmar-${referencia}`);
    await admin.waitForSelector("#dialogo:not([hidden])");
    await admin.click("#botaoConfirmarDialogo");
    await admin.waitForFunction(() => /Pagamento confirmado/.test(document.getElementById("mensagemAdmin").textContent));
    const depois = await dadosDoBanco(admin);
    const acesso = Object.keys(depois.docs).filter((chave) => chave.indexOf("acessos/") === 0).map((chave) => depois.docs[chave])[0];
    assert.equal(acesso.tipo, "paga");
    assert.equal(acesso.plano, "diario");
    assert.equal(acesso.maxMesas, 45);
    const inicioDoDia = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
    assert.equal(acesso.validaDe.__ts, inicioDoDia);
    assert.equal(acesso.validaAte.__ts, inicioDoDia + 30 * 3600000 - 1000);
    const pedidoPago = Object.keys(depois.docs).filter((chave) => chave.indexOf("pedidos/") === 0).map((chave) => depois.docs[chave])[0];
    assert.equal(pedidoPago.status, "pago");
    assert.equal(pedidoPago.valorConfirmado, 19.9);
    await admin.click('[data-aba="resumo"]');
    assert.match(await admin.innerText("#cartoesResumo"), /R\$ 19,90/);
    await admin.click("#botaoAdminSair");
    await admin.waitForSelector("#areaEntrada:not([hidden])");
    assert.deepEqual(admin.erros, []);

    await p.reload();
    await p.waitForFunction(() => Conta.obterEstado().usuario === null, null, { timeout: 8000 });
    await entrarComoCliente(p, "cliente@teste.com");
    await p.waitForFunction(() => Licenca.situacao().modo === "licenciado");
    assert.match(await p.innerText("#estadoConta"), /Acesso completo liberado/);
    const liberado = await p.evaluate(() => ({ mesas: Licenca.limites().mesas, musicas: Licenca.limites().musicas, selo: document.getElementById("botaoSeloLicenca").textContent }));
    assert.equal(liberado.mesas, 45);
    assert.equal(liberado.musicas, 0);
    assert.match(liberado.selo, /Acesso liberado/);
    assert.deepEqual(naoErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("Código promocional: libera pelo tempo do admin, respeita usos e bloqueia repetição", async () => {
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco({
    "codigos/NATAL2026": { horas: 48, usosMax: 2, usos: 0, ativo: true, maxMesas: 20, observacao: "teste" },
    "codigos/VENCIDO1": { horas: 24, usosMax: 5, usos: 0, ativo: true, maxMesas: 20, validoAte: { __ts: Date.now() - 86400000 } },
    "codigos/PARADO22": { horas: 24, usosMax: 5, usos: 0, ativo: false, maxMesas: 20 }
  }) });
  try {
    const p = jogo.pagina;
    await cadastrar(p, "um@teste.com");
    for (const [codigo, trecho] of [["naoexiste", /não encontrado/], ["VENCIDO1", /venceu/], ["PARADO22", /desativado/], ["a", /não parece válido/]]) {
      await p.fill("#campoCodigoPromocional", codigo);
      await p.click("#botaoUsarCodigo");
      await p.waitForFunction((fonte) => new RegExp(fonte).test(document.getElementById("mensagemConta").textContent), trecho.source);
    }
    const antes = Date.now();
    await p.fill("#campoCodigoPromocional", " natal 2026 ");
    await p.click("#botaoUsarCodigo");
    await p.waitForFunction(() => /Código aceito/.test(document.getElementById("mensagemConta").textContent));
    assert.match(await p.innerText("#mensagemConta"), /2 dias/);
    const situacao = await p.evaluate(() => ({ modo: Licenca.situacao().modo, mesas: Licenca.limites().mesas, tipo: Licenca.situacao().dados.tipo }));
    assert.equal(situacao.modo, "licenciado");
    assert.equal(situacao.mesas, 20);
    assert.equal(situacao.tipo, "teste");
    const registro = await dadosDoBanco(p);
    assert.equal(registro.docs["codigos/NATAL2026"].usos, 1);
    const acesso = Object.keys(registro.docs).filter((chave) => chave.indexOf("acessos/") === 0).map((chave) => registro.docs[chave])[0];
    assert.equal(acesso.tipo, "promocional");
    assert.ok(acesso.validaAte.__ts - antes >= 48 * 3600000 - 5000 && acesso.validaAte.__ts - antes <= 48 * 3600000 + 5000);
    assert.ok(Object.keys(registro.docs).some((chave) => /^resgates\/u\d+_NATAL2026$/.test(chave)));
    await p.fill("#campoCodigoPromocional", "NATAL2026");
    await p.click("#botaoUsarCodigo");
    await p.waitForFunction(() => /acesso ativo/.test(document.getElementById("mensagemConta").textContent));
    assert.deepEqual(naoErros(jogo.erros), []);
  } finally {
    await jogo.fechar();
  }
});

test("Código esgotado: depois do máximo de usos o código não vale mais", async () => {
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco({ "codigos/UNICO001": { horas: 24, usosMax: 1, usos: 1, ativo: true, maxMesas: 20 } }) });
  try {
    const p = jogo.pagina;
    await cadastrar(p, "dois@teste.com");
    await p.fill("#campoCodigoPromocional", "UNICO001");
    await p.click("#botaoUsarCodigo");
    await p.waitForFunction(() => /máximo de vezes/.test(document.getElementById("mensagemConta").textContent));
    assert.equal(await p.evaluate(() => Licenca.situacao().modo), "demonstracao");
  } finally {
    await jogo.fechar();
  }
});

test("Acesso: vencido ou ainda não iniciado mantém a demonstração, e o acesso guardado vale sem internet", async () => {
  const agora = Date.now();
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco() });
  try {
    const p = jogo.pagina;
    await cadastrar(p, "tres@teste.com");
    const uid = await p.evaluate(() => Conta.obterEstado().usuario.uid);
    const gravar = (acesso) => p.evaluate(([chave, valor]) => {
      const dados = JSON.parse(localStorage.getItem("__bancoFalso"));
      dados.docs[chave] = valor;
      localStorage.setItem("__bancoFalso", JSON.stringify(dados));
    }, [`acessos/${uid}`, acesso]);
    await gravar({ tipo: "paga", plano: "mensal", nome: "Tres", maxMesas: 45, validaDe: { __ts: agora - 5 * 86400000 }, validaAte: { __ts: agora - 3600000 } });
    await p.evaluate(() => Conta.carregarTudo());
    await p.waitForFunction(() => Licenca.situacao().motivo === "acessoVencido");
    assert.equal(await p.evaluate(() => Licenca.situacao().modo), "demonstracao");
    assert.match(await p.innerText("#dadosConta"), /venceu em/);
    await gravar({ tipo: "paga", plano: "mensal", nome: "Tres", maxMesas: 45, validaDe: { __ts: agora + 86400000 }, validaAte: { __ts: agora + 3 * 86400000 } });
    await p.evaluate(() => Conta.carregarTudo());
    await p.waitForFunction(() => Licenca.situacao().motivo === "aindaNaoValida");
    assert.match(await p.innerText("#dadosConta"), /agendado|começa em/);
    await gravar({ tipo: "paga", plano: "mensal", nome: "Tres", maxMesas: 30, validaDe: { __ts: agora - 3600000 }, validaAte: { __ts: agora + 10 * 86400000 } });
    await p.evaluate(() => Conta.carregarTudo());
    await p.waitForFunction(() => Licenca.situacao().modo === "licenciado");
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForTimeout(500);
    const offline = await p.evaluate(() => ({ modo: Licenca.situacao().modo, mesas: Licenca.limites().mesas }));
    assert.equal(offline.modo, "licenciado");
    assert.equal(offline.mesas, 30);
    await p.context().setOffline(false);
  } finally {
    await jogo.fechar();
  }
});

test("Jogo: com a licença da conta o limite de mesas sobe e a marca de demonstração some", async () => {
  const agora = Date.now();
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco() });
  try {
    const p = jogo.pagina;
    await cadastrar(p, "quatro@teste.com");
    const demonstracao = await p.evaluate(() => ({ mesas: CONFIGURACAO.quantidadeMesas, marca: Licenca.emDemonstracao() }));
    assert.equal(demonstracao.mesas, 4);
    assert.equal(demonstracao.marca, true);
    const uid = await p.evaluate(() => Conta.obterEstado().usuario.uid);
    await p.evaluate(([chave, valor]) => {
      const dados = JSON.parse(localStorage.getItem("__bancoFalso"));
      dados.docs[chave] = valor;
      localStorage.setItem("__bancoFalso", JSON.stringify(dados));
    }, [`acessos/${uid}`, { tipo: "cortesia", plano: "", nome: "Quatro", maxMesas: 45, validaDe: { __ts: agora - 1000 }, validaAte: { __ts: agora + 86400000 } }]);
    await p.evaluate(() => Conta.carregarTudo());
    await p.waitForFunction(() => Licenca.situacao().modo === "licenciado");
    assert.equal(await p.evaluate(() => Licenca.emDemonstracao()), false);
    await p.keyboard.press("Escape");
    const musicas = await p.evaluate(() => MUSICAS.length);
    assert.ok(musicas > 8, `esperava mais de 8 músicas, veio ${musicas}`);
  } finally {
    await jogo.fechar();
  }
});

test("Admin: conta que não é de administrador é barrada", async () => {
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: banco() });
  try {
    const p = jogo.pagina;
    await cadastrar(p, "curioso@teste.com");
    await p.click("#botaoSairConta");
    const admin = await abrirAdmin(jogo);
    await admin.waitForSelector("#areaEntrada:not([hidden])");
    await admin.fill("#campoAdminEmail", "curioso@teste.com");
    await admin.fill("#campoAdminSenha", "senha1234");
    await admin.click("#botaoAdminEntrar");
    await admin.waitForFunction(() => /não é de administrador/.test(document.getElementById("mensagemEntrada").textContent));
    assert.equal(await admin.isVisible("#areaAdmin"), false);
  } finally {
    await jogo.fechar();
  }
});

test("Admin: configuração, código, cortesia, recusa e exclusão de cadastro funcionam", async () => {
  const agora = Date.now();
  const jogo = await N.abrirJogo({ firebase: true, bancoInicial: {
    admin: "admin@teste.com",
    contas: { "admin@teste.com": { uid: "admin1", senha: "admin123" } },
    docs: {
      "usuarios/u7": { nome: "Joana Prado", email: "joana@teste.com", telefone: "22988887777", entidade: "Clube", termosVersao: "2026-12-22", termosAceitoEm: { __ts: agora }, criadoEm: { __ts: agora } },
      "pedidos/p1": { uid: "u7", email: "joana@teste.com", nome: "Joana Prado", telefone: "22988887777", planoId: "mensal", planoNome: "Mensal", valor: 79.9, dataInicio: "2030-01-10", referencia: "BMTESTE1", status: "aguardando", criadoEm: { __ts: agora } }
    }
  } });
  try {
    const admin = await abrirAdmin(jogo);
    await entrarComoAdmin(admin);

    await admin.click('[data-aba="configuracao"]');
    assert.equal(await admin.inputValue("#campoPlano1Preco"), "19.9");
    await admin.fill("#campoPlano1Preco", "24.9");
    await admin.click("#botaoSalvarConfiguracao");
    await admin.waitForFunction(() => /Preencha a chave Pix/.test(document.getElementById("mensagemConfiguracao").textContent));
    await admin.fill("#campoPixChave", "22998338818");
    await admin.fill("#campoPixNome", "PETRICK TESTE");
    await admin.fill("#campoPixCidade", "BRASIL");
    await admin.fill("#campoWhatsapp", "(22) 99999-0000");
    await admin.click("#botaoSalvarConfiguracao");
    await admin.waitForFunction(() => /Configuração salva/.test(document.getElementById("mensagemConfiguracao").textContent));
    const configuracao = (await dadosDoBanco(admin)).docs["configuracao/geral"];
    assert.equal(configuracao.planos[0].preco, 24.9);
    assert.equal(configuracao.planos[1].horas, 720);
    assert.equal(configuracao.pixChave, "22998338818");
    assert.equal(configuracao.whatsapp, "22999990000");

    await admin.click('[data-aba="codigos"]');
    await admin.fill("#campoCodigoDuracao", "3");
    await admin.fill("#campoCodigoUsos", "5");
    await admin.fill("#campoCodigoObservacao", "Dona Maria");
    await admin.click("#botaoCriarCodigo");
    await admin.waitForFunction(() => /Código criado: BM-/.test(document.getElementById("mensagemCodigo").textContent));
    const codigos = Object.keys((await dadosDoBanco(admin)).docs).filter((chave) => chave.indexOf("codigos/") === 0);
    assert.equal(codigos.length, 1);
    assert.match(codigos[0], /^codigos\/BM-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const registroDoCodigo = (await dadosDoBanco(admin)).docs[codigos[0]];
    assert.equal(registroDoCodigo.horas, 72);
    assert.equal(registroDoCodigo.usosMax, 5);
    assert.equal(registroDoCodigo.usos, 0);
    assert.equal(registroDoCodigo.ativo, true);
    const idDoCodigo = codigos[0].replace("codigos/", "");
    await admin.click(`#alternar-${idDoCodigo}`);
    await admin.waitForFunction(() => /desativado/.test(document.getElementById("mensagemAdmin").textContent));
    assert.equal((await dadosDoBanco(admin)).docs[codigos[0]].ativo, false);

    await admin.click('[data-aba="clientes"]');
    await admin.fill("#buscaClientes", "joana");
    await admin.click("#liberar-joana\\@teste\\.com");
    await admin.waitForSelector("#dialogo:not([hidden])");
    await admin.selectOption("#dialogo-tipo", "cortesia");
    await admin.fill("#dialogo-duracao", "2");
    await admin.fill("#dialogo-mesas", "12");
    await admin.click("#botaoConfirmarDialogo");
    await admin.waitForFunction(() => /Acesso liberado para Joana/.test(document.getElementById("mensagemAdmin").textContent));
    const acesso = (await dadosDoBanco(admin)).docs["acessos/u7"];
    assert.equal(acesso.tipo, "cortesia");
    assert.equal(acesso.maxMesas, 12);
    assert.equal(acesso.validaAte.__ts - acesso.validaDe.__ts, 48 * 3600000 - 1000);
    assert.match(await admin.innerText('li[data-email="joana@teste.com"]'), /ativo até/);

    await admin.click('[data-aba="pedidos"]');
    await admin.click("#recusar-BMTESTE1");
    await admin.waitForSelector("#dialogo:not([hidden])");
    await admin.fill("#dialogo-motivo", "Pix não encontrado");
    await admin.click("#botaoConfirmarDialogo");
    await admin.waitForFunction(() => /Pedido recusado/.test(document.getElementById("mensagemAdmin").textContent));
    const recusado = (await dadosDoBanco(admin)).docs["pedidos/p1"];
    assert.equal(recusado.status, "recusado");
    assert.equal(recusado.motivo, "Pix não encontrado");

    await admin.click('[data-aba="clientes"]');
    await admin.click("#remover-joana\\@teste\\.com");
    await admin.waitForSelector("#dialogo:not([hidden])");
    await admin.click("#botaoConfirmarDialogo");
    await admin.waitForFunction(() => !(JSON.parse(localStorage.getItem("__bancoFalso")).docs["acessos/u7"]));
    await admin.click("#excluir-joana\\@teste\\.com");
    await admin.waitForSelector("#dialogo:not([hidden])");
    await admin.click("#botaoConfirmarDialogo");
    await admin.waitForFunction(() => /Cadastro excluído/.test(document.getElementById("mensagemAdmin").textContent));
    assert.equal((await dadosDoBanco(admin)).docs["usuarios/u7"], undefined);
    assert.deepEqual(admin.erros, []);
  } finally {
    await jogo.fechar();
  }
});

test("Segurança: o painel do admin e as regras não carregam dados pessoais nem segredos", () => {
  const fs = require("fs");
  const path = require("path");
  const { raiz } = require("./auxiliares/carregar-modulos");
  const ler = (arquivo) => fs.readFileSync(path.join(raiz, arquivo), "utf8");
  const regras = ler("firebase/firestore.rules");
  assert.ok(regras.includes("SEU_EMAIL_DE_ADMINISTRADOR"), "as regras do repositório devem usar o marcador, nunca o e-mail real");
  assert.doesNotMatch(regras, /@gmail\.com|@hotmail\.com|@outlook\.com/i);
  ["js/config-firebase.js", "js/conta.js", "js/nuvem.js", "js/pix.js", "js/tela-conta.js", "admin/admin.js", "admin/index.html", "firebase/firestore.rules"].forEach((arquivo) => {
    const texto = ler(arquivo);
    assert.doesNotMatch(texto, /22\s?9\d{4}-?\d{4}|\b229\d{8}\b/, `${arquivo}: telefone embutido`);
    assert.doesNotMatch(texto, /private_key|-----BEGIN|client_secret|serviceAccount/i, `${arquivo}: segredo`);
    assert.doesNotMatch(texto, /\.innerHTML\s*[+]?=|insertAdjacentHTML|\beval\s*\(/, `${arquivo}: HTML dinâmico`);
  });
  const configuracao = ler("js/config-firebase.js");
  assert.match(configuracao, /apiKey/);
  assert.doesNotMatch(configuracao, /measurementId/);
  assert.match(ler("admin/index.html"), /noindex/);
  const gitignore = ler(".gitignore");
  ["painel-licencas/", "serviceAccount*.json", "*chave-privada*", ".env"].forEach((item) => assert.ok(gitignore.includes(item), `.gitignore sem ${item}`));
});
