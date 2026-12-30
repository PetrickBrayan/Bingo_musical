const TelaAcesso = (() => {
  const pegar = (identificador) => document.getElementById(identificador) || document.createElement("div");
  const portao = pegar("acesso");
  const mensagem = pegar("mensagemAcesso");
  const vistas = { entrar: pegar("vistaEntrar"), cadastro: pegar("vistaCadastro"), recuperar: pegar("vistaRecuperar") };
  const campoPrincipal = { entrar: "campoEntrarEmail", cadastro: "campoCadastroNome", recuperar: "campoRecuperarEmail" };
  const termos = pegar("termosAcesso");
  const chaveDemonstracao = "bingoMusical.demonstracao";
  const textosDaForca = ["Use pelo menos 8 caracteres.", "Senha fraca. Misture letras e números.", "Boa. Falta pouco para ficar forte.", "Senha forte."];
  let vistaAtual = "entrar";
  let ocupado = false;
  let tinhaUsuario = false;
  let ultimoFoco = null;

  function aberto() {
    return !portao.hidden;
  }

  function lerDemonstracao() {
    try {
      return sessionStorage.getItem(chaveDemonstracao) === "1";
    } catch (erro) {
      return false;
    }
  }

  function gravarDemonstracao(valor) {
    try {
      if (valor) {
        sessionStorage.setItem(chaveDemonstracao, "1");
      } else {
        sessionStorage.removeItem(chaveDemonstracao);
      }
    } catch (erro) {
      return;
    }
  }

  function irmaosDaPagina() {
    return Array.prototype.filter.call(document.body.children, (elemento) => elemento !== portao && elemento.tagName !== "SCRIPT" && elemento.tagName !== "SVG" && elemento.tagName !== "svg");
  }

  function isolarFundo(isolar) {
    irmaosDaPagina().forEach((elemento) => {
      if (isolar) {
        elemento.setAttribute("inert", "");
        elemento.setAttribute("aria-hidden", "true");
      } else {
        elemento.removeAttribute("inert");
        elemento.removeAttribute("aria-hidden");
      }
    });
  }

  function mostrarMensagem(texto, tipo) {
    mensagem.textContent = texto || "";
    mensagem.setAttribute("data-tipo", tipo || "");
    if (texto && mensagem.scrollIntoView) {
      mensagem.scrollIntoView({ block: "nearest" });
    }
  }

  function mostrarVista(nome, focar) {
    vistaAtual = nome;
    Object.keys(vistas).forEach((chave) => {
      vistas[chave].hidden = chave !== nome;
    });
    mostrarMensagem("", "");
    if (focar !== false) {
      pegar(campoPrincipal[nome]).focus();
    }
  }

  function abrir(vista) {
    if (!portao.hidden) {
      return;
    }
    if (portao.hidden) {
      ultimoFoco = document.activeElement;
      Tela.fecharSobreposicoes();
      portao.hidden = false;
      document.body.setAttribute("data-acesso", "aberto");
      isolarFundo(true);
      portao.scrollTop = 0;
    }
    mostrarVista(vista || "entrar");
  }

  function fechar() {
    if (portao.hidden) {
      return;
    }
    portao.hidden = true;
    termos.hidden = true;
    document.body.removeAttribute("data-acesso");
    isolarFundo(false);
    if (ultimoFoco && ultimoFoco.focus) {
      try {
        ultimoFoco.focus();
      } catch (erro) {
        ultimoFoco = null;
      }
    }
  }

  function definirOcupado(valor) {
    ocupado = valor;
    portao.setAttribute("aria-busy", valor ? "true" : "false");
    Array.prototype.forEach.call(portao.querySelectorAll("button[type=submit]"), (botao) => {
      botao.disabled = valor;
    });
  }

  function executar(promessa, sucesso) {
    if (ocupado) {
      return;
    }
    definirOcupado(true);
    mostrarMensagem("", "");
    promessa().then((resultado) => {
      definirOcupado(false);
      if (sucesso) {
        sucesso(resultado);
      }
    }, (erro) => {
      definirOcupado(false);
      mostrarMensagem(erro && erro.amigavel ? erro.message : Conta.traduzirErro(erro), "erro");
    });
  }

  function seguirParaOJogo(mensagemParaOPainel) {
    gravarDemonstracao(false);
    fechar();
    if (!Licenca.situacao().porConta || Licenca.emDemonstracao()) {
      TelaConta.abrir(mensagemParaOPainel, true);
    }
  }

  function aoEntrar(evento) {
    evento.preventDefault();
    executar(() => Conta.entrar(pegar("campoEntrarEmail").value, pegar("campoEntrarSenha").value), () => {
      pegar("campoEntrarSenha").value = "";
      seguirParaOJogo("");
    });
  }

  function aoCadastrar(evento) {
    evento.preventDefault();
    const dados = {
      nome: pegar("campoCadastroNome").value,
      email: pegar("campoCadastroEmail").value,
      telefone: pegar("campoCadastroTelefone").value,
      entidade: pegar("campoCadastroEntidade").value,
      senha: pegar("campoCadastroSenha").value,
      confirmacao: pegar("campoCadastroConfirmacao").value,
      termos: pegar("caixaTermosConta").checked
    };
    executar(() => Conta.cadastrar(dados), () => {
      pegar("campoCadastroSenha").value = "";
      pegar("campoCadastroConfirmacao").value = "";
      seguirParaOJogo("Conta criada! Escolha um plano ou use um código promocional.");
    });
  }

  function aoRecuperar(evento) {
    evento.preventDefault();
    executar(() => Conta.recuperarSenha(pegar("campoRecuperarEmail").value), () => {
      mostrarMensagem("Pronto. Se o e-mail tiver conta, o link chegará em instantes. Olhe também o spam.", "ok");
    });
  }

  function nivelDaSenha(senha) {
    if (!senha) {
      return 0;
    }
    let pontos = 0;
    if (senha.length >= 8) {
      pontos += 1;
    }
    if (/[a-z]/.test(senha) && /[A-Z0-9]/.test(senha)) {
      pontos += 1;
    }
    if (senha.length >= 12 || (/\d/.test(senha) && /[^A-Za-z0-9]/.test(senha))) {
      pontos += 1;
    }
    return Math.max(1, pontos);
  }

  function atualizarForcaDaSenha() {
    const senha = pegar("campoCadastroSenha").value;
    const nivel = nivelDaSenha(senha);
    pegar("forcaDaSenha").setAttribute("data-nivel", String(nivel));
    pegar("textoForcaSenha").textContent = textosDaForca[nivel];
  }

  function alternarSenha(botao) {
    const campo = pegar(botao.getAttribute("data-alvo"));
    const mostrar = campo.type === "password";
    campo.type = mostrar ? "text" : "password";
    botao.textContent = mostrar ? "Ocultar" : "Mostrar";
    botao.setAttribute("aria-pressed", mostrar ? "true" : "false");
  }

  function abrirTermos() {
    termos.hidden = false;
    pegar("botaoFecharTermos").focus();
  }

  function fecharTermos() {
    termos.hidden = true;
    pegar("botaoLerTermos").focus();
  }

  function continuarEmDemonstracao() {
    gravarDemonstracao(true);
    fechar();
  }

  function telaCheiaAtiva() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement) || document.body.classList.contains("tela-cheia-simulada");
  }

  function atualizarBotaoTelaCheia() {
    const botao = pegar("botaoTelaCheiaAcesso");
    const ativa = telaCheiaAtiva();
    botao.setAttribute("aria-pressed", String(ativa));
    botao.textContent = ativa ? "Sair da tela cheia" : "Tela cheia";
  }

  function alternarTelaCheia() {
    Tela.alternarTelaCheia();
    setTimeout(atualizarBotaoTelaCheia, 150);
  }

  function abrirLicencaManual() {
    gravarDemonstracao(true);
    fechar();
    TelaLicenca.abrir(false, true);
  }

  function aoMudarConta(estado) {
    const temUsuario = Boolean(estado.usuario);
    if (tinhaUsuario && !temUsuario) {
      gravarDemonstracao(false);
      abrir("entrar");
    }
    tinhaUsuario = temUsuario;
  }

  function aoTeclar(evento) {
    if (evento.key !== "Escape") {
      return;
    }
    if (!termos.hidden) {
      evento.stopPropagation();
      fecharTermos();
    }
  }

  function iniciarPortao() {
    if (!Conta.disponivel()) {
      return;
    }
    const guardado = Armazenamento.carregar(CONFIGURACAO.chaveConta);
    tinhaUsuario = Boolean(guardado && typeof guardado.uid === "string");
    if (!tinhaUsuario && !lerDemonstracao()) {
      abrir("entrar");
    }
  }

  function ligar() {
    pegar("formularioEntrar").addEventListener("submit", aoEntrar);
    pegar("formularioCadastro").addEventListener("submit", aoCadastrar);
    pegar("formularioRecuperar").addEventListener("submit", aoRecuperar);
    pegar("botaoIrParaCadastro").addEventListener("click", () => mostrarVista("cadastro"));
    pegar("botaoIrParaEntrar").addEventListener("click", () => mostrarVista("entrar"));
    pegar("botaoIrParaRecuperar").addEventListener("click", () => mostrarVista("recuperar"));
    pegar("botaoVoltarParaEntrar").addEventListener("click", () => mostrarVista("entrar"));
    pegar("botaoDemonstracao").addEventListener("click", continuarEmDemonstracao);
    pegar("botaoContaLicencaEntrar").addEventListener("click", abrirLicencaManual);
    pegar("botaoLerTermos").addEventListener("click", abrirTermos);
    pegar("botaoFecharTermos").addEventListener("click", fecharTermos);
    pegar("campoCadastroSenha").addEventListener("input", atualizarForcaDaSenha);
    Array.prototype.forEach.call(portao.querySelectorAll(".acesso__olho"), (botao) => {
      botao.addEventListener("click", () => alternarSenha(botao));
    });
    const elementoRaiz = document.documentElement;
    if (elementoRaiz.requestFullscreen || elementoRaiz.webkitRequestFullscreen) {
      pegar("botaoTelaCheiaAcesso").addEventListener("click", alternarTelaCheia);
      document.addEventListener("fullscreenchange", atualizarBotaoTelaCheia);
      document.addEventListener("webkitfullscreenchange", atualizarBotaoTelaCheia);
    } else {
      pegar("botaoTelaCheiaAcesso").hidden = true;
    }
    pegar("botaoContaLicencaEntrar").hidden = !Licenca.assinaturaAtiva();
    document.addEventListener("keydown", aoTeclar, true);
    Conta.aoMudar(aoMudarConta);
  }

  ligar();
  iniciarPortao();

  return { abrir, fechar, aberto, iniciarPortao, continuarEmDemonstracao };
})();
