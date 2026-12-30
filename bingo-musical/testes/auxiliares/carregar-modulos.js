const fs = require("fs");
const path = require("path");
const vm = require("vm");

const raiz = path.join(__dirname, "..", "..");

function criarArmazenamentoFalso() {
  const dados = {};
  return {
    dados,
    getItem: (chave) => (Object.prototype.hasOwnProperty.call(dados, chave) ? dados[chave] : null),
    setItem: (chave, valor) => { dados[chave] = String(valor); },
    removeItem: (chave) => { delete dados[chave]; }
  };
}

function carregarModulos(arquivos, exportados, preparo) {
  const localStorage = criarArmazenamentoFalso();
  if (preparo) {
    preparo(localStorage);
  }
  const contexto = vm.createContext({ localStorage, console, Math, JSON, Date, Number, String, Array, Object, Boolean, Blob: global.Blob, Uint8Array });
  const codigo = arquivos
    .map((arquivo) => fs.readFileSync(arquivo === "musicas.js" ? path.join(__dirname, "musicas-padrao.js") : path.join(raiz, "js", arquivo), "utf8"))
    .join("\n");
  const resultado = vm.runInContext(`${codigo}\n;({ ${exportados.join(", ")} })`, contexto);
  resultado.localStorage = localStorage;
  return resultado;
}

const modulosBasicos = ["configuracao.js", "musicas.js", "armazenamento.js", "dicas.js", "certificado.js", "catalogo.js", "mesas.js", "placar.js", "narrador.js", "trofeus.js"];
const exportadosBasicos = ["CONFIGURACAO", "MUSICAS", "MUSICAS_DESEMPATE", "DESAFIOS_SURPRESA", "Armazenamento", "Catalogo", "Dicas", "Certificado", "Mesas", "Placar", "Narrador", "Trofeus"];

function carregarBasicos(preparo) {
  return carregarModulos(modulosBasicos, exportadosBasicos, preparo);
}

module.exports = { carregarModulos, carregarBasicos, raiz };
