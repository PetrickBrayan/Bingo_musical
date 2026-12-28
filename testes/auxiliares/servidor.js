const http = require("http");
const fs = require("fs");
const path = require("path");
const { raiz } = require("./carregar-modulos");

const tipos = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".mp3": "audio/mpeg",
  ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8"
};

let regrasCache = null;

function carregarRegras() {
  if (!regrasCache) {
    const configuracao = JSON.parse(fs.readFileSync(path.join(raiz, "vercel.json"), "utf8"));
    regrasCache = configuracao.headers.map((regra) => ({
      padrao: new RegExp("^" + regra.source.replace(/\(\.\*\)/g, ".*").replace(/\./g, "\\.").replace(/\\\.\*/g, ".*") + "$"),
      headers: regra.headers
    }));
  }
  return regrasCache;
}

const cabecalhosEmCache = {};

function cabecalhosDoVercel(endereco) {
  if (!cabecalhosEmCache[endereco]) {
    const resultado = {};
    carregarRegras().forEach((regra) => {
      if (regra.padrao.test(endereco)) {
        regra.headers.forEach((item) => { resultado[item.key] = item.value; });
      }
    });
    cabecalhosEmCache[endereco] = resultado;
  }
  return Object.assign({}, cabecalhosEmCache[endereco]);
}

function iniciar(opcoes) {
  const configuracao = Object.assign({ comCabecalhos: true, porta: 0, pasta: raiz, musicasReais: false, chavePublica: "", revogadas: null, firebase: false }, opcoes);
  const contadores = { requisicoes: 0 };
  const servidor = http.createServer((requisicao, resposta) => {
    contadores.requisicoes += 1;
    const url = decodeURIComponent(requisicao.url.split("?")[0]);
    const relativo = url === "/" ? "/index.html" : url.endsWith("/") ? `${url}index.html` : url;
    if (relativo === "/js/config-firebase.js") {
      resposta.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
      return resposta.end(configuracao.firebase ? 'const CONFIG_FIREBASE = { controle: true, apiKey: "chave-de-teste", authDomain: "teste.firebaseapp.com", projectId: "teste", appId: "teste" };' : "const CONFIG_FIREBASE = {};");
    }
    if (configuracao.firebase && relativo === "/js/vendor/firebase-app-compat.js") {
      resposta.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
      return resposta.end(fs.readFileSync(path.join(__dirname, "firebase-falso.js")));
    }
    if (configuracao.firebase && (relativo === "/js/vendor/firebase-auth-compat.js" || relativo === "/js/vendor/firebase-firestore-compat.js")) {
      resposta.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
      return resposta.end("");
    }
    if (relativo === "/js/chave-publica.js" && configuracao.chavePublica) {
      resposta.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
      return resposta.end(`const CHAVE_PUBLICA_LICENCA = "${configuracao.chavePublica}";`);
    }
    if (relativo === "/licencas-revogadas.json" && configuracao.revogadas) {
      resposta.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return resposta.end(JSON.stringify({ revogadas: configuracao.revogadas }));
    }
    const arquivo = relativo === "/js/musicas.js" && !configuracao.musicasReais
      ? path.join(__dirname, "musicas-padrao.js")
      : path.normalize(path.join(configuracao.pasta, relativo));
    if ((!arquivo.startsWith(configuracao.pasta) && !arquivo.startsWith(__dirname)) || relativo.startsWith("/legado") || relativo.startsWith("/testes")) {
      resposta.writeHead(404);
      return resposta.end("Não encontrado");
    }
    fs.stat(arquivo, (erro, estado) => {
      if (erro || !estado.isFile()) {
        resposta.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return resposta.end("Não encontrado");
      }
      const cabecalhos = Object.assign({ "Content-Type": tipos[path.extname(arquivo)] || "application/octet-stream", "Accept-Ranges": "bytes" },
        configuracao.comCabecalhos ? cabecalhosDoVercel(relativo) : {});
      const faixa = /bytes=(\d*)-(\d*)/.exec(requisicao.headers.range || "");
      if (faixa) {
        const inicio = faixa[1] ? parseInt(faixa[1], 10) : 0;
        const fim = faixa[2] ? parseInt(faixa[2], 10) : estado.size - 1;
        if (inicio >= estado.size || fim < inicio) {
          resposta.writeHead(416, { "Content-Range": `bytes */${estado.size}` });
          return resposta.end();
        }
        resposta.writeHead(206, Object.assign(cabecalhos, { "Content-Range": `bytes ${inicio}-${fim}/${estado.size}`, "Content-Length": fim - inicio + 1 }));
        return fs.createReadStream(arquivo, { start: inicio, end: fim }).pipe(resposta);
      }
      resposta.writeHead(200, Object.assign(cabecalhos, { "Content-Length": estado.size }));
      fs.createReadStream(arquivo).pipe(resposta);
    });
  });
  return new Promise((resolver) => {
    servidor.listen(configuracao.porta, "127.0.0.1", () => {
      resolver({ endereco: `http://127.0.0.1:${servidor.address().port}`, contadores, parar: () => new Promise((ok) => servidor.close(ok)) });
    });
  });
}

module.exports = { iniciar };
