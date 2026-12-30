const crypto = require("crypto");

function emBase64Url(buffer) {
  return Buffer.from(buffer).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function gerarChaves() {
  const par = crypto.generateKeyPairSync("ed25519");
  const publicaDer = par.publicKey.export({ type: "spki", format: "der" });
  return { privada: par.privateKey, publicaBase64: Buffer.from(publicaDer.slice(publicaDer.length - 32)).toString("base64") };
}

function hoje(deslocamentoEmDias) {
  const data = new Date();
  data.setDate(data.getDate() + (deslocamentoEmDias || 0));
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

function emitirCodigo(privada, dados) {
  const payload = Object.assign({ id: "BM-TESTE-0001", cliente: "Cliente de Teste", evento: "Festa de Teste", tipo: "paga", emitidaEm: hoje(0), validaAte: hoje(30), maxMesas: 30 }, dados);
  const corpo = `BM1.${emBase64Url(Buffer.from(JSON.stringify(payload), "utf8"))}`;
  const assinatura = crypto.sign(null, Buffer.from(corpo), privada);
  return `${corpo}.${emBase64Url(assinatura)}`;
}

module.exports = { gerarChaves, emitirCodigo, hoje };
