const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { iniciar } = require("./auxiliares/servidor");
const { raiz } = require("./auxiliares/carregar-modulos");

const ler = (arquivo) => fs.readFileSync(path.join(raiz, arquivo), "utf8");

test("API estática: arquivos principais respondem 200 com o tipo correto", async () => {
  const servidor = await iniciar();
  try {
    const esperados = {
      "/": "text/html", "/index.html": "text/html", "/css/estilo.css": "text/css", "/css/epocas.css": "text/css",
      "/js/jogo.js": "text/javascript", "/sw.js": "text/javascript", "/manifest.webmanifest": "application/manifest+json",
      "/icones/icone-192.png": "image/png", "/icones/icone-512.png": "image/png"
    };
    for (const [rota, tipo] of Object.entries(esperados)) {
      const resposta = await fetch(servidor.endereco + rota);
      assert.equal(resposta.status, 200, rota);
      assert.ok((resposta.headers.get("content-type") || "").startsWith(tipo), `${rota}: ${resposta.headers.get("content-type")}`);
    }
    assert.equal((await fetch(servidor.endereco + "/nao-existe.js")).status, 404);
  } finally {
    await servidor.parar();
  }
});

test("API estática: áudio responde com Range (206) e Content-Range corretos", async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "bingo-audio-"));
  fs.mkdirSync(path.join(pasta, "audios"));
  fs.writeFileSync(path.join(pasta, "audios", "01.mp3"), Buffer.alloc(1000, 7));
  const servidor = await iniciar({ pasta });
  try {
    const parcial = await fetch(servidor.endereco + "/audios/01.mp3", { headers: { Range: "bytes=100-199" } });
    assert.equal(parcial.status, 206);
    assert.equal(parcial.headers.get("content-range"), "bytes 100-199/1000");
    assert.equal((await parcial.arrayBuffer()).byteLength, 100);
    const completo = await fetch(servidor.endereco + "/audios/01.mp3");
    assert.equal(completo.status, 200);
    assert.equal(completo.headers.get("cache-control"), "public, max-age=86400");
    const invalido = await fetch(servidor.endereco + "/audios/01.mp3", { headers: { Range: "bytes=5000-6000" } });
    assert.equal(invalido.status, 416);
  } finally {
    await servidor.parar();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test("API estática: pastas legado e testes não são publicadas", async () => {
  const servidor = await iniciar();
  try {
    assert.equal((await fetch(servidor.endereco + "/legado/telao.html")).status, 404);
    assert.equal((await fetch(servidor.endereco + "/testes/01-unitarios.test.js")).status, 404);
    assert.equal((await fetch(servidor.endereco + "/../../etc/passwd")).status, 404);
  } finally {
    await servidor.parar();
  }
});

test("Contrato: todo arquivo do cache offline existe", () => {
  const texto = ler("sw.js");
  const lista = /ARQUIVOS_DO_APP = \[([\s\S]*?)\]/.exec(texto)[1].match(/"([^"]+)"/g).map((item) => item.replace(/"/g, ""));
  assert.ok(lista.length > 15);
  lista.forEach((arquivo) => {
    if (arquivo === "./") return;
    assert.ok(fs.existsSync(path.join(raiz, arquivo)), `faltando: ${arquivo}`);
  });
});

test("Contrato: todo js/css usado no index.html está no cache offline e vice-versa", () => {
  const html = ler("index.html");
  const usados = [].concat(html.match(/(?:src|href)="((?:js|css)\/[^"]+)"/g).map((item) => /"(.+)"/.exec(item)[1]));
  const texto = ler("sw.js");
  const lista = /ARQUIVOS_DO_APP = \[([\s\S]*?)\]/.exec(texto)[1].match(/"([^"]+)"/g).map((item) => item.replace(/"/g, ""));
  usados.forEach((arquivo) => assert.ok(lista.includes(arquivo), `fora do cache offline: ${arquivo}`));
  lista.filter((arquivo) => /^(js|css)\//.test(arquivo)).forEach((arquivo) => assert.ok(usados.includes(arquivo), `no cache mas não usado: ${arquivo}`));
});

test("Contrato: manifest do PWA é válido", () => {
  const manifesto = JSON.parse(ler("manifest.webmanifest"));
  assert.ok(manifesto.name && manifesto.start_url);
  assert.ok(["standalone", "fullscreen", "minimal-ui"].includes(manifesto.display));
  manifesto.icons.forEach((icone) => assert.ok(fs.existsSync(path.join(raiz, "icones", path.basename(icone.src))), icone.src));
});

test("Contrato: vercel.json válido com cabeçalhos de segurança essenciais", () => {
  const configuracao = JSON.parse(ler("vercel.json"));
  const chaves = configuracao.headers.flatMap((regra) => regra.headers.map((item) => item.key));
  ["Content-Security-Policy", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"].forEach((chave) => assert.ok(chaves.includes(chave), chave));
});

test("Contrato: servidor devolve os cabeçalhos de segurança configurados", async () => {
  const servidor = await iniciar();
  try {
    const resposta = await fetch(servidor.endereco + "/index.html");
    assert.match(resposta.headers.get("content-security-policy"), /default-src 'self'/);
    assert.equal(resposta.headers.get("x-content-type-options"), "nosniff");
    assert.equal(resposta.headers.get("x-frame-options"), "DENY");
  } finally {
    await servidor.parar();
  }
});

test("Contrato: ordem dos scripts respeita as dependências", () => {
  const html = ler("index.html");
  const ordem = html.match(/src="js\/([^"]+)\.js"/g).map((item) => /js\/(.+)\.js/.exec(item)[1]);
  const depende = { catalogo: ["configuracao", "musicas", "armazenamento"], placar: ["configuracao"], tela: ["configuracao"], jogo: ["tela", "placar", "narrador", "trofeus", "reprodutor"], principal: ["jogo"] };
  Object.entries(depende).forEach(([modulo, antes]) => {
    antes.forEach((requisito) => assert.ok(ordem.indexOf(requisito) !== -1 && ordem.indexOf(requisito) < ordem.indexOf(modulo), `${requisito} deve vir antes de ${modulo}`));
  });
});

test("Contrato: API pública dos módulos no navegador", async () => {
  const N = require("./auxiliares/navegador");
  const jogo = await N.abrirJogo({});
  try {
    const nomes = await jogo.pagina.evaluate(() => ({
      Jogo: Object.keys(Jogo), Tela: Object.keys(Tela), Placar: Object.keys(Placar), Mesas: Object.keys(Mesas),
      Catalogo: Object.keys(Catalogo), Certificado: Object.keys(Certificado), Trofeus: Object.keys(Trofeus), Narrador: Object.keys(Narrador)
    }));
    const exigidos = {
      Jogo: ["pedirEncerramento", "confirmarEncerramento", "alternarCoringa", "estadoAtual", "novoJogo"],
      Tela: ["alternarTema", "mostrarMiniPlacar", "marcarResultadoAlternativa"],
      Placar: ["adicionar", "desfazerUltimo", "classificacao", "exportar", "importar"],
      Certificado: ["gerarCanvas", "montarPdf", "jpegEmBytes", "baixarArquivo"],
      Trofeus: ["calcular"], Narrador: ["acerto", "erro", "final"], Catalogo: ["salvar", "restaurarPadrao"]
    };
    Object.entries(exigidos).forEach(([modulo, funcoes]) => funcoes.forEach((funcao) => assert.ok(nomes[modulo].includes(funcao), `${modulo}.${funcao}`)));
  } finally {
    await jogo.fechar();
  }
});
