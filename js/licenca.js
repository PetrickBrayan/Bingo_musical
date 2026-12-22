const Licenca = (() => {
  const prefixo = "BM1";
  const tiposValidos = ["paga", "gratuita", "teste", "parceria", "mestra"];
  const rotulosDosTipos = { paga: "Paga", gratuita: "Gratuita", teste: "Teste", parceria: "Parceria", mestra: "Mestra" };
  let revogadas = [];
  let situacaoAtual = { modo: "desativado", motivo: "", dados: null };
  const ouvintes = [];

  function licenciamentoAtivo() {
    return typeof CHAVE_PUBLICA_LICENCA === "string" && CHAVE_PUBLICA_LICENCA.length > 0 && typeof nacl !== "undefined";
  }

  function bytesDeBase64(texto) {
    let normal = texto.replace(/-/g, "+").replace(/_/g, "/");
    while (normal.length % 4 !== 0) {
      normal += "=";
    }
    const binario = atob(normal);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) {
      bytes[i] = binario.charCodeAt(i);
    }
    return bytes;
  }

  function bytesDeTexto(texto) {
    const bytes = new Uint8Array(texto.length);
    for (let i = 0; i < texto.length; i++) {
      bytes[i] = texto.charCodeAt(i) & 255;
    }
    return bytes;
  }

  function textoUtf8(bytes) {
    let binario = "";
    for (let i = 0; i < bytes.length; i++) {
      binario += String.fromCharCode(bytes[i]);
    }
    return decodeURIComponent(escape(binario));
  }

  function zeroEsquerda(valor) {
    return String(valor).padStart(2, "0");
  }

  function hojeEmTexto(data) {
    const agora = data || new Date();
    return `${agora.getFullYear()}-${zeroEsquerda(agora.getMonth() + 1)}-${zeroEsquerda(agora.getDate())}`;
  }

  function diasEntre(inicio, fim) {
    const a = new Date(`${inicio}T12:00:00`);
    const b = new Date(`${fim}T12:00:00`);
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function limparCodigo(codigo) {
    return String(codigo || "").replace(/\s+/g, "");
  }

  function validarCodigo(codigoBruto, hoje) {
    if (!licenciamentoAtivo()) {
      return { valida: false, motivo: "desativado", dados: null };
    }
    const codigo = limparCodigo(codigoBruto);
    const partes = codigo.split(".");
    if (partes.length !== 3 || partes[0] !== prefixo || !/^[A-Za-z0-9_=-]+$/.test(partes[1] + partes[2])) {
      return { valida: false, motivo: "formato", dados: null };
    }
    let assinaturaValida = false;
    let dados = null;
    try {
      const assinatura = bytesDeBase64(partes[2]);
      const chave = bytesDeBase64(CHAVE_PUBLICA_LICENCA);
      assinaturaValida = assinatura.length === 64 && chave.length === 32 && nacl.sign.detached.verify(bytesDeTexto(`${partes[0]}.${partes[1]}`), assinatura, chave);
      if (assinaturaValida) {
        dados = JSON.parse(textoUtf8(bytesDeBase64(partes[1])));
      }
    } catch (erro) {
      return { valida: false, motivo: "formato", dados: null };
    }
    if (!assinaturaValida) {
      return { valida: false, motivo: "assinatura", dados: null };
    }
    if (!dados || typeof dados.id !== "string" || tiposValidos.indexOf(dados.tipo) === -1) {
      return { valida: false, motivo: "dados", dados: null };
    }
    if (revogadas.indexOf(dados.id) !== -1) {
      return { valida: false, motivo: "revogada", dados };
    }
    const dia = hoje || hojeEmTexto();
    if (dados.validaAte && /^\d{4}-\d{2}-\d{2}$/.test(dados.validaAte) && dia > dados.validaAte) {
      return { valida: false, motivo: "expirada", dados };
    }
    if (dados.validaDe && /^\d{4}-\d{2}-\d{2}$/.test(dados.validaDe) && dia < dados.validaDe) {
      return { valida: false, motivo: "aindaNaoValida", dados };
    }
    return { valida: true, motivo: "", dados };
  }

  function avisarMudanca() {
    ouvintes.forEach((ouvinte) => ouvinte(situacaoAtual));
  }

  function carregar() {
    if (!licenciamentoAtivo()) {
      situacaoAtual = { modo: "desativado", motivo: "", dados: null };
      return situacaoAtual;
    }
    const guardado = Armazenamento.carregar(CONFIGURACAO.chaveLicenca);
    if (typeof guardado !== "string") {
      situacaoAtual = { modo: "demonstracao", motivo: "semLicenca", dados: null };
      return situacaoAtual;
    }
    const resultado = validarCodigo(guardado);
    situacaoAtual = resultado.valida
      ? { modo: "licenciado", motivo: "", dados: resultado.dados }
      : { modo: "demonstracao", motivo: resultado.motivo, dados: resultado.dados };
    return situacaoAtual;
  }

  function instalar(codigo) {
    const resultado = validarCodigo(codigo);
    if (!resultado.valida) {
      return resultado;
    }
    Armazenamento.salvar(CONFIGURACAO.chaveLicenca, limparCodigo(codigo));
    carregar();
    avisarMudanca();
    return resultado;
  }

  function remover() {
    Armazenamento.limpar(CONFIGURACAO.chaveLicenca);
    carregar();
    avisarMudanca();
  }

  function aoMudar(ouvinte) {
    ouvintes.push(ouvinte);
  }

  function situacao() {
    const base = Object.assign({ ativo: licenciamentoAtivo(), termosAceitos: termosAceitos() }, situacaoAtual);
    base.diasRestantes = situacaoAtual.dados && situacaoAtual.dados.validaAte ? diasEntre(hojeEmTexto(), situacaoAtual.dados.validaAte) : null;
    base.rotuloDoTipo = situacaoAtual.dados ? rotulosDosTipos[situacaoAtual.dados.tipo] || "" : "";
    return base;
  }

  function emDemonstracao() {
    return situacaoAtual.modo === "demonstracao";
  }

  function limites() {
    if (situacaoAtual.modo === "demonstracao") {
      return { mesas: CONFIGURACAO.demonstracao.mesas, musicas: CONFIGURACAO.demonstracao.musicas };
    }
    if (situacaoAtual.modo === "licenciado") {
      const maximo = Number(situacaoAtual.dados.maxMesas);
      return { mesas: Number.isFinite(maximo) && maximo >= CONFIGURACAO.quantidadeMinimaMesas ? Math.min(maximo, CONFIGURACAO.quantidadeMaximaMesas) : CONFIGURACAO.quantidadeMaximaMesas, musicas: 0 };
    }
    return { mesas: CONFIGURACAO.quantidadeMaximaMesas, musicas: 0 };
  }

  function termosAceitos() {
    const registro = Armazenamento.carregar(CONFIGURACAO.chaveTermos);
    return Boolean(registro && registro.versao === CONFIGURACAO.versaoDosTermos);
  }

  function aceitarTermos() {
    Armazenamento.salvar(CONFIGURACAO.chaveTermos, { versao: CONFIGURACAO.versaoDosTermos, aceitoEm: new Date().toISOString() });
  }

  function textoDoMotivo(motivo) {
    const mensagens = {
      formato: "Esse código não parece uma licença do Bingo Musical. Confira se copiou o código inteiro.",
      assinatura: "Código não reconhecido. Ele não foi emitido pelo responsável pelo jogo.",
      dados: "O código está incompleto ou alterado.",
      expirada: "Essa licença já venceu. Peça uma renovação.",
      revogada: "Essa licença foi cancelada. Fale com o responsável pelo jogo.",
      aindaNaoValida: "Essa licença ainda não começou a valer. Confira a data de início.",
      desativado: "O controle de licenças não está ligado neste jogo.",
      semLicenca: "Nenhuma licença ativada. O jogo está em modo de demonstração."
    };
    return mensagens[motivo] || "Não foi possível validar a licença.";
  }

  function verificarRevogadas() {
    if (!licenciamentoAtivo() || typeof fetch !== "function") {
      return Promise.resolve();
    }
    return fetch(CONFIGURACAO.arquivoRevogadas, { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((conteudo) => {
        if (!conteudo || !Array.isArray(conteudo.revogadas)) {
          return;
        }
        const novas = conteudo.revogadas.filter((id) => typeof id === "string");
        if (novas.join("|") === revogadas.join("|")) {
          return;
        }
        revogadas = novas;
        const antes = situacaoAtual.modo;
        carregar();
        if (situacaoAtual.modo !== antes) {
          avisarMudanca();
        }
      })
      .catch(() => null);
  }

  function desenharMarcaDeDemonstracao(contexto, largura, altura) {
    if (!emDemonstracao()) {
      return;
    }
    contexto.save();
    contexto.translate(largura / 2, altura / 2);
    contexto.rotate(-0.42);
    contexto.textAlign = "center";
    contexto.textBaseline = "middle";
    contexto.font = `bold ${Math.round(largura * 0.12)}px Georgia, 'Times New Roman', serif`;
    contexto.fillStyle = "rgba(180, 30, 30, 0.2)";
    contexto.fillText("DEMONSTRAÇÃO", 0, 0);
    contexto.font = `bold ${Math.round(largura * 0.028)}px Georgia, 'Times New Roman', serif`;
    contexto.fillText("SEM LICENÇA • NÃO VALE COMO CERTIFICADO OFICIAL", 0, Math.round(largura * 0.085));
    contexto.restore();
  }

  carregar();

  return { licenciamentoAtivo, validarCodigo, carregar, instalar, remover, situacao, emDemonstracao, limites, termosAceitos, aceitarTermos, textoDoMotivo, verificarRevogadas, aoMudar, desenharMarcaDeDemonstracao, hojeEmTexto, rotulosDosTipos, tiposValidos };
})();
