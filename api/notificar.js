const LIMITE_DO_CORPO = 2000;
const JANELA_DO_PEDIDO_MS = 15 * 60 * 1000;

function escaparHtml(texto) {
  return String(texto === undefined || texto === null ? "" : texto)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function lerValor(campo) {
  if (!campo || typeof campo !== "object") {
    return undefined;
  }
  if ("stringValue" in campo) {
    return campo.stringValue;
  }
  if ("integerValue" in campo) {
    return Number(campo.integerValue);
  }
  if ("doubleValue" in campo) {
    return Number(campo.doubleValue);
  }
  if ("booleanValue" in campo) {
    return campo.booleanValue;
  }
  if ("timestampValue" in campo) {
    return Date.parse(campo.timestampValue);
  }
  return undefined;
}

function lerDocumento(documento) {
  const resultado = {};
  const campos = documento && documento.fields ? documento.fields : {};
  Object.keys(campos).forEach((nome) => {
    resultado[nome] = lerValor(campos[nome]);
  });
  return resultado;
}

function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatarDataHora(milissegundos) {
  if (!Number.isFinite(milissegundos)) {
    return "";
  }
  return new Date(milissegundos).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
}

function formatarDia(texto) {
  const partes = String(texto || "").split("-");
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : String(texto || "");
}

const rotulosDoTipo = { paga: "Plano pago", promocional: "Código promocional", cortesia: "Cortesia", mestra: "Acesso mestre" };

function moldura(titulo, linhas, rodape) {
  const itens = linhas.map((linha) => `<tr><td style="padding:6px 12px 6px 0;color:#6b5a4a;vertical-align:top">${escaparHtml(linha[0])}</td><td style="padding:6px 0;font-weight:bold;color:#2d121b">${escaparHtml(linha[1])}</td></tr>`).join("");
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e6d3a8;border-radius:12px;overflow:hidden"><div style="background:#2d121b;color:#f4c95d;padding:18px 22px;font-size:20px;font-weight:bold">Bingo Musical</div><div style="padding:22px"><h2 style="margin:0 0 14px;color:#2d121b;font-size:18px">${escaparHtml(titulo)}</h2><table style="border-collapse:collapse;font-size:15px">${itens}</table>${rodape ? `<p style="margin:18px 0 0;color:#6b5a4a;font-size:14px">${rodape}</p>` : ""}</div></div>`;
}

function montarEmailDoAdmin(pedido, enderecoDoSite) {
  const ehCodigo = pedido.planoId === "codigo";
  const linhas = [
    ["Cliente", pedido.nome],
    ["E-mail", pedido.email],
    ["Telefone", pedido.telefone || "não informado"],
    ["Pedido", ehCodigo ? "Pedido de código promocional" : `${pedido.planoNome} (${formatarMoeda(pedido.valor)})`],
    ["Referência", pedido.referencia]
  ];
  if (!ehCodigo) {
    linhas.push(["Uso em", formatarDia(pedido.dataInicio)]);
  }
  const link = `${enderecoDoSite}/admin/`;
  return {
    assunto: ehCodigo ? `Pedido de código: ${pedido.nome}` : `Novo pedido ${pedido.referencia}: ${pedido.planoNome} - ${pedido.nome}`,
    texto: `${linhas.map((linha) => `${linha[0]}: ${linha[1]}`).join("\n")}\n\nAbra o painel: ${link}`,
    html: moldura(ehCodigo ? "Novo pedido de código" : "Novo pedido de acesso", linhas, `<a href="${escaparHtml(link)}" style="color:#8a5a00">Abrir o painel do administrador</a>`)
  };
}

function montarEmailDoPedidoRecebido(pedido, enderecoDoSite) {
  const ehCodigo = pedido.planoId === "codigo";
  const linhas = [["Pedido", ehCodigo ? "Código promocional" : `${pedido.planoNome} (${formatarMoeda(pedido.valor)})`], ["Referência", pedido.referencia]];
  const aviso = ehCodigo ? "O administrador vai analisar e liberar o seu acesso. Você receberá outro e-mail quando for liberado." : "Assim que o pagamento for conferido, o acesso será liberado e você receberá outro e-mail.";
  return {
    assunto: `Recebemos o seu pedido ${pedido.referencia}`,
    texto: `Olá, ${pedido.nome}!\n\nRecebemos o seu pedido.\n${linhas.map((linha) => `${linha[0]}: ${linha[1]}`).join("\n")}\n\n${aviso}\n${enderecoDoSite}`,
    html: moldura(`Olá, ${pedido.nome}! Recebemos o seu pedido`, linhas, escaparHtml(aviso))
  };
}

function montarEmailDeAcessoLiberado(usuario, acesso, enderecoDoSite) {
  const linhas = [
    ["Tipo", rotulosDoTipo[acesso.tipo] || "Acesso"],
    ["Válido de", formatarDataHora(acesso.validaDe)],
    ["Válido até", formatarDataHora(acesso.validaAte)],
    ["Mesas liberadas", String(acesso.maxMesas || "")]
  ];
  return {
    assunto: "Seu acesso ao Bingo Musical foi liberado",
    texto: `Olá, ${usuario.nome}!\n\nSeu acesso foi liberado.\n${linhas.map((linha) => `${linha[0]}: ${linha[1]}`).join("\n")}\n\nEntre com o seu e-mail e senha em ${enderecoDoSite}`,
    html: moldura(`Olá, ${usuario.nome}! Seu acesso foi liberado`, linhas, `Entre com o seu e-mail e senha em <a href="${escaparHtml(enderecoDoSite)}" style="color:#8a5a00">${escaparHtml(enderecoDoSite)}</a>.`)
  };
}

function criarTransportadorPadrao(ambiente) {
  const nodemailer = require("nodemailer");
  const porta = Number(ambiente.SMTP_PORTA) || 465;
  return nodemailer.createTransport({
    host: ambiente.SMTP_HOST || "smtp.gmail.com",
    port: porta,
    secure: porta === 465,
    auth: { user: ambiente.SMTP_USUARIO, pass: ambiente.SMTP_SENHA }
  });
}

function criarManipulador(dependencias) {
  const ambiente = dependencias.ambiente;
  const buscar = dependencias.buscar;
  const agora = dependencias.agora || Date.now;
  const obterTransportador = dependencias.obterTransportador || (() => criarTransportadorPadrao(ambiente));

  function configurado() {
    return Boolean(ambiente.EMAIL_ADMIN && ambiente.SMTP_USUARIO && ambiente.SMTP_SENHA && ambiente.FIREBASE_API_KEY && ambiente.FIREBASE_PROJECT_ID);
  }

  function responder(resposta, status, corpo) {
    resposta.statusCode = status;
    resposta.setHeader("Content-Type", "application/json; charset=utf-8");
    resposta.setHeader("Cache-Control", "no-store");
    resposta.end(JSON.stringify(corpo));
  }

  function verificarToken(token) {
    return buscar(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(ambiente.FIREBASE_API_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token })
    }).then((resposta) => (resposta.ok ? resposta.json() : null)).then((dados) => {
      const usuario = dados && dados.users && dados.users[0];
      if (!usuario || !usuario.localId || !usuario.email) {
        return null;
      }
      return { uid: usuario.localId, email: String(usuario.email).toLowerCase() };
    });
  }

  function lerDocumentoRemoto(caminho, token) {
    return buscar(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(ambiente.FIREBASE_PROJECT_ID)}/databases/(default)/documents/${caminho}`, {
      headers: { Authorization: `Bearer ${token}` }
    }).then((resposta) => (resposta.ok ? resposta.json() : null)).then((documento) => (documento ? lerDocumento(documento) : null));
  }

  function enviar(mensagem, destino) {
    const remetente = ambiente.SMTP_REMETENTE || `Bingo Musical <${ambiente.SMTP_USUARIO}>`;
    return obterTransportador().sendMail({ from: remetente, to: destino, subject: mensagem.assunto, text: mensagem.texto, html: mensagem.html });
  }

  function tratarPedido(identificador, quem, token, enderecoDoSite) {
    return lerDocumentoRemoto(`pedidos/${encodeURIComponent(identificador)}`, token).then((pedido) => {
      if (!pedido || pedido.uid !== quem.uid) {
        return { status: 403, corpo: { ok: false, erro: "Pedido não encontrado." } };
      }
      if (!Number.isFinite(pedido.criadoEm) || agora() - pedido.criadoEm > JANELA_DO_PEDIDO_MS) {
        return { status: 409, corpo: { ok: false, erro: "Pedido antigo demais para notificar." } };
      }
      return Promise.all([
        enviar(montarEmailDoAdmin(pedido, enderecoDoSite), ambiente.EMAIL_ADMIN),
        enviar(montarEmailDoPedidoRecebido(pedido, enderecoDoSite), pedido.email)
      ]).then(() => ({ status: 200, corpo: { ok: true, enviados: 2 } }));
    });
  }

  function tratarLiberacao(uidDoCliente, quem, token, enderecoDoSite) {
    if (quem.email !== String(ambiente.EMAIL_ADMIN).toLowerCase()) {
      return Promise.resolve({ status: 403, corpo: { ok: false, erro: "Somente o administrador." } });
    }
    return Promise.all([lerDocumentoRemoto(`usuarios/${encodeURIComponent(uidDoCliente)}`, token), lerDocumentoRemoto(`acessos/${encodeURIComponent(uidDoCliente)}`, token)]).then((resultados) => {
      const usuario = resultados[0];
      const acesso = resultados[1];
      if (!usuario || !acesso || !usuario.email) {
        return { status: 404, corpo: { ok: false, erro: "Cliente ou acesso não encontrado." } };
      }
      return enviar(montarEmailDeAcessoLiberado(usuario, acesso, enderecoDoSite), usuario.email).then(() => ({ status: 200, corpo: { ok: true, enviados: 1 } }));
    });
  }

  return function manipulador(requisicao, resposta) {
    if (requisicao.method !== "POST") {
      resposta.setHeader("Allow", "POST");
      return responder(resposta, 405, { ok: false, erro: "Use POST." });
    }
    if (!configurado()) {
      return responder(resposta, 503, { ok: false, erro: "Envio de e-mails não configurado." });
    }
    const autorizacao = String(requisicao.headers.authorization || "");
    const token = autorizacao.indexOf("Bearer ") === 0 ? autorizacao.slice(7).trim() : "";
    const corpo = typeof requisicao.body === "string" ? safeJson(requisicao.body) : requisicao.body;
    if (!token || !corpo || (JSON.stringify(corpo) || "").length > LIMITE_DO_CORPO) {
      return responder(resposta, 400, { ok: false, erro: "Requisição inválida." });
    }
    const tipo = corpo.tipo;
    const identificador = String(corpo.id || "");
    if ((tipo !== "pedido" && tipo !== "liberado") || !/^[A-Za-z0-9_-]{2,128}$/.test(identificador)) {
      return responder(resposta, 400, { ok: false, erro: "Requisição inválida." });
    }
    const enderecoDoSite = ambiente.SITE_URL || `https://${requisicao.headers.host}`;
    return verificarToken(token).then((quem) => {
      if (!quem) {
        return { status: 401, corpo: { ok: false, erro: "Sessão inválida." } };
      }
      return tipo === "pedido" ? tratarPedido(identificador, quem, token, enderecoDoSite) : tratarLiberacao(identificador, quem, token, enderecoDoSite);
    }).then((resultado) => responder(resposta, resultado.status, resultado.corpo), () => responder(resposta, 502, { ok: false, erro: "Não consegui enviar o e-mail agora." }));
  };
}

function safeJson(texto) {
  try {
    return JSON.parse(texto);
  } catch (erro) {
    return null;
  }
}

const manipuladorPadrao = criarManipulador({ ambiente: process.env, buscar: (...argumentos) => fetch(...argumentos) });

module.exports = manipuladorPadrao;
module.exports.criarManipulador = criarManipulador;
module.exports.montarEmailDoAdmin = montarEmailDoAdmin;
module.exports.montarEmailDeAcessoLiberado = montarEmailDeAcessoLiberado;
