const Pix = (() => {
  const base = typeof document !== "undefined" && document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/pix\.js[^/]*$/, "") : "js/";
  let promessaQr = null;

  function semAcentos(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9 ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function campo(identificador, valor) {
    return identificador + String(valor.length).padStart(2, "0") + valor;
  }

  function crc16(texto) {
    let crc = 0xffff;
    for (let i = 0; i < texto.length; i++) {
      crc ^= texto.charCodeAt(i) << 8;
      for (let bit = 0; bit < 8; bit++) {
        crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
        crc &= 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }

  function normalizarChave(chave, tipo) {
    const texto = String(chave || "").trim();
    const digitos = texto.replace(/\D/g, "");
    if (tipo === "email") {
      return texto.toLowerCase();
    }
    if (tipo === "telefone") {
      return digitos.length >= 12 && digitos.indexOf("55") === 0 ? `+${digitos}` : `+55${digitos}`;
    }
    if (tipo === "cpf" || tipo === "cnpj") {
      return digitos;
    }
    return texto;
  }

  function gerarPayload(dados) {
    const chave = String(dados.chave || "").trim() ? normalizarChave(dados.chave, dados.tipo) : "";
    if (!chave) {
      return "";
    }
    const nome = semAcentos(dados.nome).toUpperCase().slice(0, 25) || "BINGO MUSICAL";
    const cidade = semAcentos(dados.cidade).toUpperCase().slice(0, 15) || "BRASIL";
    const referencia = String(dados.referencia || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
    const valor = Number(dados.valor);
    const conta = campo("00", "br.gov.bcb.pix") + campo("01", chave);
    const corpo = campo("00", "01")
      + campo("01", "11")
      + campo("26", conta)
      + campo("52", "0000")
      + campo("53", "986")
      + (valor > 0 ? campo("54", valor.toFixed(2)) : "")
      + campo("58", "BR")
      + campo("59", nome)
      + campo("60", cidade)
      + campo("62", campo("05", referencia))
      + "6304";
    return corpo + crc16(corpo);
  }

  function carregarQr() {
    if (typeof qrcode === "function") {
      return Promise.resolve();
    }
    if (!promessaQr) {
      promessaQr = new Promise((resolver, rejeitar) => {
        const elemento = document.createElement("script");
        elemento.src = `${base}vendor/qrcode.js`;
        elemento.onload = resolver;
        elemento.onerror = () => {
          promessaQr = null;
          rejeitar(new Error("qr"));
        };
        document.head.appendChild(elemento);
      });
    }
    return promessaQr;
  }

  function pintarQr(tela, texto) {
    const codigo = qrcode(0, "M");
    codigo.addData(texto, "Byte");
    codigo.make();
    const modulos = codigo.getModuleCount();
    const margem = 4;
    const escala = 6;
    const lado = (modulos + margem * 2) * escala;
    tela.width = lado;
    tela.height = lado;
    const contexto = tela.getContext("2d");
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, lado, lado);
    contexto.fillStyle = "#000000";
    for (let linha = 0; linha < modulos; linha++) {
      for (let coluna = 0; coluna < modulos; coluna++) {
        if (codigo.isDark(linha, coluna)) {
          contexto.fillRect((coluna + margem) * escala, (linha + margem) * escala, escala, escala);
        }
      }
    }
    tela.setAttribute("data-pronto", "1");
  }

  function desenharQr(tela, texto) {
    tela.removeAttribute("data-pronto");
    if (!texto) {
      return Promise.resolve(false);
    }
    return carregarQr().then(() => {
      pintarQr(tela, texto);
      return true;
    }, () => false);
  }

  function formatarValor(valor) {
    return `R$ ${Number(valor).toFixed(2).replace(".", ",")}`;
  }

  return { crc16, normalizarChave, gerarPayload, desenharQr, formatarValor, semAcentos };
})();
