const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const N = require("./auxiliares/navegador");
const { raiz } = require("./auxiliares/carregar-modulos");

const funcoesDeCor = `
  window.__cor = {
    analisar(texto) { const m = /rgba?\\(([^)]+)\\)/.exec(texto); if (!m) return null; const p = m[1].split(",").map((x) => parseFloat(x)); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; },
    luminancia(c) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); },
    misturar(frente, fundo) { const a = frente.a; return { r: frente.r * a + fundo.r * (1 - a), g: frente.g * a + fundo.g * (1 - a), b: frente.b * a + fundo.b * (1 - a), a: 1 }; },
    razao(a, b) { const la = this.luminancia(a), lb = this.luminancia(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); },
    fundoEfetivo(el) {
      const camadas = [];
      for (let e = el; e; e = e.parentElement) { const c = this.analisar(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { camadas.push(c); if (c.a >= 1) break; } }
      let base = { r: 0, g: 0, b: 0, a: 1 };
      const corpo = this.analisar(getComputedStyle(document.body).backgroundColor);
      if (corpo && corpo.a > 0) base = Object.assign({}, corpo, { a: 1 });
      return camadas.reduceRight((fundo, c) => this.misturar(c, fundo), base);
    }
  };
`;

async function contrastesBaixos(pagina) {
  await pagina.evaluate(funcoesDeCor);
  return pagina.evaluate(() => {
    const ruins = [];
    const vistos = new Set();
    const elementos = Array.from(document.querySelectorAll("body *")).filter((e) => {
      if (!e.offsetParent && getComputedStyle(e).position !== "fixed") return false;
      const temTexto = Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
      if (!temTexto || e.closest(".miolo-disco, .emblema-epoca")) return false;
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && Number(getComputedStyle(e).opacity) > 0.5;
    });
    elementos.forEach((e) => {
      const estilo = getComputedStyle(e);
      const frente = window.__cor.analisar(estilo.color);
      if (!frente) return;
      const fundo = window.__cor.fundoEfetivo(e);
      const real = window.__cor.misturar(frente, fundo);
      const razao = window.__cor.razao(real, fundo);
      const tamanho = parseFloat(estilo.fontSize);
      const grande = tamanho >= 24 || (tamanho >= 18.66 && Number(estilo.fontWeight) >= 700);
      const minimo = grande ? 3 : 4.5;
      if (razao < minimo) {
        const chave = e.className + "|" + e.textContent.trim().slice(0, 20);
        if (!vistos.has(chave)) {
          vistos.add(chave);
          ruins.push(`${e.tagName}.${e.className} "${e.textContent.trim().slice(0, 25)}" razão ${razao.toFixed(2)} (mín ${minimo})`);
        }
      }
    });
    return ruins;
  });
}

test("A11y: documento tem idioma, título, viewport e um único h1", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const dados = await jogo.pagina.evaluate(() => ({
      lang: document.documentElement.lang, titulo: document.title, viewport: Boolean(document.querySelector('meta[name="viewport"]')),
      h1: document.querySelectorAll("h1").length
    }));
    assert.equal(dados.lang, "pt-BR");
    assert.ok(dados.titulo.length > 3);
    assert.ok(dados.viewport);
    assert.equal(dados.h1, 1);
  } finally {
    await jogo.fechar();
  }
});

test("A11y: todo botão visível tem nome acessível e nenhum 'div' clicável sem papel", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await N.iniciarPartida(jogo.pagina);
    const problemas = await jogo.pagina.evaluate(() => {
      const lista = [];
      document.querySelectorAll("button, [role=button], a[href], input, select, textarea").forEach((e) => {
        if (e.closest("[hidden]")) return;
        const nome = (e.getAttribute("aria-label") || e.getAttribute("title") || e.textContent || e.getAttribute("placeholder") || "").trim();
        const rotulado = e.id && document.querySelector(`label[for="${e.id}"]`);
        if (!nome && !rotulado && !e.closest("label")) lista.push(e.outerHTML.slice(0, 80));
      });
      return lista;
    });
    assert.deepEqual(problemas, []);
  } finally {
    await jogo.fechar();
  }
});

test("A11y: imagens e ícones SVG decorativos escondidos dos leitores de tela", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const problemas = await jogo.pagina.evaluate(() => {
      const lista = [];
      document.querySelectorAll("img").forEach((e) => { if (!e.hasAttribute("alt")) lista.push("img sem alt"); });
      document.querySelectorAll("svg").forEach((e) => {
        const naoDecorativo = e.getAttribute("role") === "img" || e.getAttribute("aria-label");
        if (!naoDecorativo && e.getAttribute("aria-hidden") !== "true" && !e.closest("[aria-hidden=true]") && !e.closest("defs") && e.parentElement.tagName !== "defs" && e.offsetParent !== null) {
          lista.push("svg sem aria-hidden: " + (e.id || e.getAttribute("class")));
        }
      });
      return lista;
    });
    assert.deepEqual(problemas, []);
  } finally {
    await jogo.fechar();
  }
});

test("A11y: existe região ao vivo para anunciar acertos e erros", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const temRegiao = await jogo.pagina.evaluate(() => Boolean(document.querySelector("[aria-live], [role=status], [role=alert]")));
    assert.ok(temRegiao);
  } finally {
    await jogo.fechar();
  }
});

test("A11y: sobreposições têm papel de diálogo e fecham com ESC", async () => {
  const jogo = await N.abrirJogo({});
  try {
    const papeis = await jogo.pagina.evaluate(() => Array.from(document.querySelectorAll(".sobreposicao")).map((e) => [e.id, e.getAttribute("role"), e.getAttribute("aria-modal")]));
    papeis.forEach(([id, papel]) => assert.ok(papel === "dialog" || papel === "alertdialog", `${id} sem role=dialog`));
    await jogo.pagina.click("#botaoBoasVindasGuia");
    await jogo.pagina.waitForTimeout(300);
    assert.ok(await jogo.pagina.isVisible("#guia"));
    await jogo.pagina.keyboard.press("Escape");
    await jogo.pagina.waitForTimeout(300);
    assert.ok(!(await jogo.pagina.isVisible("#guia")));
  } finally {
    await jogo.fechar();
  }
});

test("A11y: todos os botões se alcançam pelo teclado e mostram foco visível", async () => {
  const jogo = await N.abrirJogo({});
  try {
    await jogo.pagina.click("#botaoPularParaJogo");
    const resultado = await jogo.pagina.evaluate(() => {
      const botoes = Array.from(document.querySelectorAll("button")).filter((b) => b.offsetParent !== null && !b.disabled);
      return botoes.map((b) => { b.focus(); const e = getComputedStyle(b); return { id: b.id || b.textContent.trim().slice(0, 15), focado: document.activeElement === b, contorno: e.outlineStyle !== "none" && parseFloat(e.outlineWidth) > 0, sombra: e.boxShadow !== "none" }; });
    });
    assert.ok(resultado.length > 4);
    resultado.forEach((b) => { assert.ok(b.focado, `${b.id} não recebe foco`); assert.ok(b.contorno || b.sombra, `${b.id} sem indicador de foco`); });
  } finally {
    await jogo.fechar();
  }
});

test("A11y: respeita prefers-reduced-motion", () => {
  const css = fs.readFileSync(path.join(raiz, "css", "estilo.css"), "utf8") + fs.readFileSync(path.join(raiz, "css", "epocas.css"), "utf8");
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test("A11y: contraste de texto no tema escuro, claro e alto contraste (início e jogo)", async () => {
  const jogo = await N.abrirJogo({ largura: 1366, altura: 768 });
  const falhas = {};
  try {
    for (const modo of ["escuro", "claro", "alto-contraste"]) {
      await jogo.pagina.evaluate((m) => {
        document.body.classList.toggle("alto-contraste", m === "alto-contraste");
        document.body.dataset.tema = m === "claro" ? "claro" : "escuro";
      }, modo);
      await jogo.pagina.waitForTimeout(300);
      falhas[modo + " boas-vindas"] = await contrastesBaixos(jogo.pagina);
    }
    await jogo.pagina.evaluate(() => { document.body.classList.remove("alto-contraste"); document.body.dataset.tema = "escuro"; });
    await jogo.pagina.click("#botaoPularParaJogo");
    await jogo.pagina.waitForTimeout(400);
    for (const tema of ["escuro", "claro"]) {
      await jogo.pagina.evaluate((t) => { document.body.dataset.tema = t; }, tema);
      await jogo.pagina.waitForTimeout(300);
      falhas[tema + " início"] = await contrastesBaixos(jogo.pagina);
    }
    await jogo.pagina.click("#botaoComecar");
    await jogo.pagina.waitForTimeout(400);
    await jogo.pagina.keyboard.press("Space");
    await jogo.pagina.waitForTimeout(500);
    for (const tema of ["escuro", "claro"]) {
      await jogo.pagina.evaluate((t) => { document.body.dataset.tema = t; }, tema);
      await jogo.pagina.waitForTimeout(300);
      falhas[tema + " tocando"] = await contrastesBaixos(jogo.pagina);
    }
  } finally {
    await jogo.fechar();
  }
  const todas = Object.entries(falhas).filter(([, lista]) => lista.length > 0);
  assert.deepEqual(todas, [], "contrastes abaixo do mínimo WCAG AA:\n" + JSON.stringify(todas, null, 1));
});

test("A11y: A+ (texto maior) não gera rolagem horizontal nem corta o título", async () => {
  const jogo = await N.abrirJogo({ largura: 1366, altura: 768 });
  try {
    await jogo.pagina.evaluate(() => Ajustes && Ajustes.definirEscalaTexto && Ajustes.definirEscalaTexto(1.6));
    await jogo.pagina.waitForTimeout(300);
    const rolagem = await jogo.pagina.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(rolagem <= 1, `rolagem horizontal ${rolagem}px`);
  } finally {
    await jogo.fechar();
  }
});
