const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const N = require("./auxiliares/navegador");
const { raiz } = require("./auxiliares/carregar-modulos");

const arquivosJs = fs.readdirSync(path.join(raiz, "js")).filter((a) => a.endsWith(".js")).map((a) => path.join("js", a)).concat(["sw.js"]);
const lerArquivo = (arquivo) => fs.readFileSync(path.join(raiz, arquivo), "utf8");

test("SAST: nenhum uso de eval, new Function, document.write ou HTML dinâmico", () => {
  const padroes = [
    [/\beval\s*\(/, "eval"], [/new\s+Function\s*\(/, "new Function"], [/document\.write(ln)?\s*\(/, "document.write"],
    [/\.innerHTML\s*[+]?=/, "innerHTML"], [/\.outerHTML\s*=/, "outerHTML"], [/insertAdjacentHTML\s*\(/, "insertAdjacentHTML"],
    [/set(Timeout|Interval)\s*\(\s*["'`]/, "setTimeout com texto"], [/importScripts\s*\(\s*["'`]https?:/, "script externo"]
  ];
  const achados = [];
  arquivosJs.forEach((arquivo) => {
    const texto = lerArquivo(arquivo);
    padroes.forEach(([regex, nome]) => { if (regex.test(texto)) achados.push(`${arquivo}: ${nome}`); });
  });
  assert.deepEqual(achados, []);
});

test("SAST: nenhum segredo, token ou chave embutida no código", () => {
  const regex = /(api[_-]?key|secret|token|senha|password|passwd|bearer)\s*[:=]\s*["'][^"']{8,}["']|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/i;
  const achados = [];
  arquivosJs.filter((arquivo) => arquivo !== path.join("js", "config-firebase.js")).concat(["index.html", "css/estilo.css", "manifest.webmanifest", "vercel.json"]).forEach((arquivo) => { if (regex.test(lerArquivo(arquivo))) achados.push(arquivo); });
  assert.deepEqual(achados, []);
  const configuracaoPublica = lerArquivo(path.join("js", "config-firebase.js"));
  assert.doesNotMatch(configuracaoPublica, /private_key|client_secret|serviceAccount|-----BEGIN/i);
  assert.match(configuracaoPublica, /AIza[0-9A-Za-z_-]{35}/);
});

test("SAST: HTML sem manipuladores inline (onclick...), sem scripts inline e sem recursos http://", () => {
  const html = lerArquivo("index.html");
  assert.doesNotMatch(html, /\son[a-z]+\s*=\s*["']/i, "manipulador inline");
  const scripts = html.match(/<script\b[^>]*>/gi) || [];
  scripts.forEach((tag) => assert.match(tag, /\bsrc=/, "script inline: " + tag));
  assert.doesNotMatch(html.replace(/xmlns(:xlink)?="[^"]*"/g, ""), /(src|href)=["']http:\/\//i, "recurso http");
  assert.doesNotMatch(html, /<(iframe|object|embed)\b/i);
});

test("SAST: links externos usam rel noopener e window.open usa noopener", () => {
  const html = lerArquivo("index.html");
  (html.match(/<a\b[^>]*target="_blank"[^>]*>/gi) || []).forEach((tag) => assert.match(tag, /rel="[^"]*noopener/));
  arquivosJs.forEach((arquivo) => {
    (lerArquivo(arquivo).match(/window\.open\(.*\);/g) || []).forEach((chamada) => assert.match(chamada, /noopener/, `${arquivo}: ${chamada}`));
  });
});

test("SAST: nenhuma dependência de terceiros (nada para auditar com npm audit)", () => {
  assert.ok(!fs.existsSync(path.join(raiz, "package.json")), "package.json na raiz traria dependências ao deploy");
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(lerArquivo("index.html")), "link externo no index.html");
});

test("DAST: política CSP bloqueia script inline injetado e o jogo roda sem violações", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const resultado = await jogo.pagina.evaluate(() => new Promise((resolver) => {
      const violacoes = [];
      document.addEventListener("securitypolicyviolation", (e) => violacoes.push(e.violatedDirective));
      window.__executou = false;
      const script = document.createElement("script");
      script.textContent = "window.__executou = true";
      document.body.appendChild(script);
      setTimeout(() => resolver({ executou: window.__executou, violacoes }), 200);
    }));
    assert.equal(resultado.executou, false);
    assert.ok(resultado.violacoes.some((v) => /script-src/.test(v)), JSON.stringify(resultado));
    assert.deepEqual(jogo.erros.filter((e) => !/Content Security Policy/.test(e)), []);
  } finally {
    await jogo.fechar();
  }
});

const cargas = ['<img src=x onerror="window.__xss=1">', '<script>window.__xss=1</script>', '"><svg onload=window.__xss=1>', "javascript:window.__xss=1", "{{7*7}}", "${7*7}"];

test("DAST: XSS - nomes de mesa e músicas maliciosos aparecem como texto, nunca executam", async () => {
  for (const carga of cargas) {
    const jogo = await N.abrirJogo({ comCabecalhos: false });
    try {
      await jogo.pagina.evaluate((c) => {
        localStorage.setItem("bingoMusical.mesas.v1", JSON.stringify({ nomes: [c, c, c], cores: ["red", c, "#fff"] }));
        const musicas = Array.from({ length: 6 }, (_, i) => ({ titulo: c + i, interprete: c, decada: "Anos 70", categoria: c, duracaoSegundos: 5, pontos: 10, arquivo: "0" + (i + 1) + ".mp3", dica: c, parteParaCantar: c }));
        localStorage.setItem("bingoMusical.musicas.v1", JSON.stringify(musicas));
        localStorage.setItem("bingoMusical.musicas.assinatura.v1", JSON.stringify(Catalogo.assinaturaDoArquivo));
      }, carga);
      await jogo.pagina.reload();
      await jogo.pagina.waitForTimeout(400);
      await N.iniciarPartida(jogo.pagina);
      await N.pausarEEscolherMesa(jogo.pagina, 2);
      const musica = await N.dadosDaMusica(jogo.pagina);
      await N.clicarAlternativa(jogo.pagina, musica.titulo, true);
      await jogo.pagina.waitForTimeout(2500);
      await jogo.pagina.keyboard.press("p");
      await jogo.pagina.waitForTimeout(300);
      await jogo.pagina.keyboard.press("Escape");
      await jogo.pagina.keyboard.press("l");
      await jogo.pagina.keyboard.press("Enter");
      await jogo.pagina.waitForTimeout(300);
      const estado = await jogo.pagina.evaluate(() => ({
        xss: window.__xss, intrusos: document.querySelectorAll("img[src='x'], svg[onload], body script:not([src])").length
      }));
      assert.equal(estado.xss, undefined, `XSS executou com: ${carga}`);
      assert.equal(estado.intrusos, 0, `elemento injetado com: ${carga}`);
    } finally {
      await jogo.fechar();
    }
  }
});

test("DAST: dados corrompidos ou hostis no armazenamento não quebram o jogo", async () => {
  const hostis = [
    ["bingoMusical.progresso.v1", "{\"__proto__\":{\"polluido\":true},\"proximaMusica\":\"abc\"}"],
    ["bingoMusical.progresso.v1", "{\"proximaMusica\":99999,\"quantidadeMesas\":-5}"],
    ["bingoMusical.mesas.v1", "[1,2,3]"], ["bingoMusical.mesas.v1", "{\"nomes\":\"texto\",\"cores\":7}"],
    ["bingoMusical.musicas.v1", "[null, 1, \"x\"]"], ["bingoMusical.musicas.v1", "{\"a\":1}"],
    ["bingoMusical.ajustes.v1", "{\"escalaTexto\":\"enorme\",\"tema\":\"<script>\"}"],
    ["bingoMusical.ajustes.v1", "{\"escalaTexto\":9999,\"quantidadeMesas\":1e9}"],
    ["bingoMusical.progresso.v1", "x".repeat(200000)]
  ];
  for (const [chave, valor] of hostis) {
    const jogo = await N.abrirJogo({});
    try {
      await jogo.pagina.evaluate(([c, v]) => localStorage.setItem(c, v), [chave, valor]);
      await jogo.pagina.reload();
      await jogo.pagina.waitForTimeout(400);
      const polui = await jogo.pagina.evaluate(() => ({}).polluido === true);
      assert.equal(polui, false, "poluição de protótipo");
      await jogo.pagina.click("#botaoPularParaJogo");
      assert.ok(await jogo.pagina.isVisible("#botaoComecar") || await jogo.pagina.isVisible("#botaoContinuar"), `tela de início quebrada com ${chave}`);
      const tema = await jogo.pagina.getAttribute("body", "data-tema");
      assert.ok(["escuro", "claro"].includes(tema), `tema inválido aplicado: ${tema}`);
      const escala = await jogo.pagina.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--escala")) || 1);
      assert.ok(escala >= 0.5 && escala <= 3, `escala fora do limite: ${escala}`);
      assert.deepEqual(jogo.erros, [], `${chave}=${valor.slice(0, 30)}`);
    } finally {
      await jogo.fechar();
    }
  }
});

test("DAST: cabeçalhos de segurança presentes em todos os tipos de arquivo", async () => {
  const { iniciar } = require("./auxiliares/servidor");
  const servidor = await iniciar();
  try {
    for (const rota of ["/index.html", "/js/jogo.js", "/css/estilo.css", "/manifest.webmanifest", "/icones/icone-192.png"]) {
      const r = await fetch(servidor.endereco + rota);
      ["content-security-policy", "x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy"].forEach((h) => assert.ok(r.headers.get(h), `${rota} sem ${h}`));
    }
  } finally {
    await servidor.parar();
  }
});

test("PenTest: CSP não permite unsafe-eval, curingas, origens externas nem frames", () => {
  const csp = JSON.parse(lerArquivo("vercel.json")).headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
  assert.doesNotMatch(csp, /\*/);
  const permitidos = ["https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com", "https://firestore.googleapis.com", "https://bingo-musical-dc792.firebaseapp.com"];
  const usados = csp.match(/https?:\/\/[^\s;]+/g) || [];
  usados.forEach((origem) => assert.ok(permitidos.indexOf(origem) !== -1, `origem externa não prevista na CSP: ${origem}`));
  assert.doesNotMatch(csp, /script-src[^;]*https?:/);
  assert.doesNotMatch(csp, /default-src[^;]*https?:/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
});

test("PenTest: o jogo não faz nenhuma requisição para fora do próprio domínio", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const externas = [];
    jogo.pagina.on("request", (r) => { if (!r.url().startsWith(jogo.servidor.endereco) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) externas.push(r.url()); });
    await jogo.pagina.reload();
    await N.iniciarPartida(jogo.pagina);
    await N.pausarEEscolherMesa(jogo.pagina, 2);
    assert.deepEqual(externas, []);
  } finally {
    await jogo.fechar();
  }
});
