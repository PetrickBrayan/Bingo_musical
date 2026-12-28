const TelaConta = (() => {
  const pegar = (identificador) => document.getElementById(identificador) || document.createElement("div");
  const sobreposicao = pegar("conta");
  const titulo = pegar("tituloConta");
  const mensagem = pegar("mensagemConta");
  const vistas = { entrar: pegar("vistaEntrar"), cadastro: pegar("vistaCadastro"), recuperar: pegar("vistaRecuperar"), painel: pegar("vistaPainel"), pagamento: pegar("vistaPagamento") };
  const titulos = { entrar: "Entrar", cadastro: "Criar conta", recuperar: "Recuperar senha", painel: "Minha conta", pagamento: "Pagar com Pix" };
  const estadoConta = pegar("estadoConta");
  const dadosConta = pegar("dadosConta");
  const avisoPlanos = pegar("avisoPlanos");
  const gradePlanos = pegar("gradePlanos");
  const campoInicio = pegar("campoInicioPlano");
  const listaPedidos = pegar("listaPedidos");
  const campoCodigo = pegar("campoCodigoPromocional");
  const resumoPagamento = pegar("resumoPagamento");
  const dadosPix = pegar("dadosPix");
  const campoPixCopia = pegar("campoPixCopia");
  const telaQr = pegar("qrPix");
  const botaoJaPaguei = pegar("botaoJaPaguei");
  const statusDosPedidos = { aguardando: "Aguardando pagamento", informado: "Pagamento informado, em conferência", pago: "Pago e liberado", recusado: "Recusado", cancelado: "Cancelado" };
  const chaveAvisada = "bingoMusical.contaAvisada";
  let vistaAtual = "entrar";
  let pedidoAberto = null;
  let ocupado = false;

  function criar(etiqueta, classe, texto) {
    const elemento = document.createElement(etiqueta);
    if (classe) {
      elemento.className = classe;
    }
    if (texto !== undefined) {
      elemento.textContent = texto;
    }
    return elemento;
  }

  function limpar(elemento) {
    while (elemento.firstChild) {
      elemento.removeChild(elemento.firstChild);
    }
  }

  function zero(valor) {
    return String(valor).padStart(2, "0");
  }

  function formatarDataHora(milissegundos) {
    const data = new Date(milissegundos);
    return `${zero(data.getDate())}/${zero(data.getMonth() + 1)}/${data.getFullYear()} ${zero(data.getHours())}:${zero(data.getMinutes())}`;
  }

  function formatarDia(texto) {
    const partes = String(texto || "").split("-");
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : "";
  }

  function mostrarMensagem(texto, tipo) {
    mensagem.textContent = texto || "";
    mensagem.setAttribute("data-tipo", tipo || "");
  }

  function mostrarVista(nome) {
    vistaAtual = nome;
    Object.keys(vistas).forEach((chave) => {
      vistas[chave].hidden = chave !== nome;
    });
    titulo.textContent = titulos[nome];
  }

  function definirOcupado(valor) {
    ocupado = valor;
    sobreposicao.setAttribute("aria-busy", valor ? "true" : "false");
    Array.prototype.forEach.call(sobreposicao.querySelectorAll("button[type=submit]"), (botao) => {
      botao.disabled = valor;
    });
  }

  function executar(promessa, sucesso) {
    if (ocupado) {
      return;
    }
    definirOcupado(true);
    mostrarMensagem("Aguarde um instante…", "info");
    promessa().then((resultado) => {
      definirOcupado(false);
      mostrarMensagem("", "");
      if (sucesso) {
        sucesso(resultado);
      }
    }, (erro) => {
      definirOcupado(false);
      mostrarMensagem(erro && erro.amigavel ? erro.message : Conta.traduzirErro(erro), "erro");
    });
  }

  function adicionarLinha(rotulo, valor) {
    if (!valor) {
      return;
    }
    const linha = criar("div");
    linha.appendChild(criar("dt", "", rotulo));
    linha.appendChild(criar("dd", "", valor));
    dadosConta.appendChild(linha);
  }

  function textoDoTempoRestante(situacao) {
    if (situacao.horasRestantes !== null && situacao.horasRestantes < 48) {
      return `${situacao.horasRestantes} ${situacao.horasRestantes === 1 ? "hora" : "horas"} restantes`;
    }
    return situacao.diasRestantes !== null ? `${situacao.diasRestantes} dias restantes` : "";
  }

  function atualizarSituacao() {
    const situacao = Licenca.situacao();
    const estado = Conta.obterEstado();
    limpar(dadosConta);
    adicionarLinha("Conta", estado.perfil && estado.perfil.nome ? `${estado.perfil.nome} (${estado.usuario ? estado.usuario.email : ""})` : estado.usuario ? estado.usuario.email : "");
    if (situacao.modo === "licenciado") {
      estadoConta.textContent = situacao.porConta ? "Acesso completo liberado" : "Licença por código ativa neste aparelho";
      estadoConta.setAttribute("data-situacao", "licenciado");
      if (situacao.porConta && estado.acesso) {
        adicionarLinha("Válido de", formatarDataHora(estado.acesso.validaDe || Date.now()));
        adicionarLinha("Válido até", `${formatarDataHora(estado.acesso.validaAte)} (${textoDoTempoRestante(situacao)})`);
      } else if (situacao.dados) {
        adicionarLinha("Licença", `${situacao.dados.id} - ${situacao.dados.evento}`);
      }
      adicionarLinha("Mesas", `até ${Licenca.limites().mesas}`);
      return;
    }
    estadoConta.setAttribute("data-situacao", "demonstracao");
    estadoConta.textContent = `Modo demonstração: até ${CONFIGURACAO.demonstracao.mesas} mesas e ${CONFIGURACAO.demonstracao.musicas} músicas`;
    if (estado.acesso && Number.isFinite(estado.acesso.validaAte)) {
      if (estado.acesso.validaAte < Date.now()) {
        adicionarLinha("Último acesso", `venceu em ${formatarDataHora(estado.acesso.validaAte)}`);
      } else if (estado.acesso.validaDe && estado.acesso.validaDe > Date.now()) {
        adicionarLinha("Acesso agendado", `começa em ${formatarDataHora(estado.acesso.validaDe)}`);
      }
    }
  }

  function textoDaDuracao(plano) {
    if (plano.horas % 24 === 0) {
      const dias = plano.horas / 24;
      return `Vale por ${dias} ${dias === 1 ? "dia" : "dias"} seguidos`;
    }
    return `Vale por ${plano.horas} horas`;
  }

  function desenharPlanos() {
    limpar(gradePlanos);
    const estado = Conta.obterEstado();
    const planos = Conta.planos();
    if (!planos.length) {
      avisoPlanos.textContent = estado.carregando ? "Carregando os planos…" : "Os planos ainda não foram publicados. Fale com o administrador.";
      return;
    }
    avisoPlanos.textContent = "Pague por Pix. O acesso é liberado depois da confirmação, no dia que você escolher.";
    planos.forEach((plano) => {
      const cartao = criar("div", "cartao-plano");
      cartao.appendChild(criar("strong", "cartao-plano__nome", plano.nome));
      cartao.appendChild(criar("span", "cartao-plano__preco", Pix.formatarValor(plano.preco)));
      cartao.appendChild(criar("span", "cartao-plano__detalhe", textoDaDuracao(plano)));
      if (plano.descricao) {
        cartao.appendChild(criar("span", "cartao-plano__detalhe", plano.descricao));
      }
      const botao = criar("button", "botao-controle botao-controle--destaque", "Pagar com Pix");
      botao.type = "button";
      botao.setAttribute("data-plano", plano.id);
      botao.addEventListener("click", () => escolherPlano(plano.id));
      cartao.appendChild(botao);
      gradePlanos.appendChild(cartao);
    });
  }

  function desenharPedidos() {
    limpar(listaPedidos);
    const pedidos = Conta.obterEstado().pedidos;
    if (!pedidos.length) {
      listaPedidos.appendChild(criar("li", "pedido-vazio", "Você ainda não fez nenhum pedido."));
      return;
    }
    pedidos.slice(0, 8).forEach((pedido) => {
      const item = criar("li", "pedido");
      item.setAttribute("data-status", pedido.status);
      item.appendChild(criar("span", "pedido__titulo", `${pedido.planoNome} • ${Pix.formatarValor(pedido.valor)} • uso em ${formatarDia(pedido.dataInicio)}`));
      item.appendChild(criar("span", "pedido__status", `${statusDosPedidos[pedido.status] || pedido.status} • ${pedido.referencia}`));
      if (pedido.status === "aguardando" || pedido.status === "informado") {
        const botao = criar("button", "botao-controle", "Ver pagamento");
        botao.type = "button";
        botao.addEventListener("click", () => abrirPagamento(pedido));
        item.appendChild(botao);
      }
      listaPedidos.appendChild(item);
    });
  }

  function atualizarPainel() {
    atualizarSituacao();
    desenharPlanos();
    desenharPedidos();
  }

  function atualizarTudo() {
    const estado = Conta.obterEstado();
    if (vistaAtual === "painel" || vistaAtual === "pagamento") {
      if (!estado.usuario) {
        mostrarVista("entrar");
        return;
      }
      if (vistaAtual === "painel") {
        atualizarPainel();
      } else if (pedidoAberto) {
        const atualizado = estado.pedidos.filter((pedido) => pedido.id === pedidoAberto.id)[0];
        if (atualizado && (atualizado.status === "pago" || atualizado.status === "recusado" || atualizado.status === "cancelado")) {
          mostrarVista("painel");
          atualizarPainel();
        }
      }
    }
  }

  function escolherPlano(idDoPlano) {
    executar(() => Conta.criarPedido(idDoPlano, campoInicio.value), (pedido) => abrirPagamento(pedido));
  }

  function abrirPagamento(pedido) {
    pedidoAberto = pedido;
    mostrarVista("pagamento");
    const dados = Conta.dadosDoPix(pedido);
    resumoPagamento.textContent = `${pedido.planoNome} • ${Pix.formatarValor(pedido.valor)} • uso em ${formatarDia(pedido.dataInicio)}`;
    botaoJaPaguei.disabled = pedido.status === "informado";
    botaoJaPaguei.textContent = pedido.status === "informado" ? "Pagamento informado" : "Já paguei";
    if (!dados) {
      campoPixCopia.value = "";
      dadosPix.textContent = "O Pix ainda não foi configurado. Fale com o administrador pelo WhatsApp.";
      telaQr.hidden = true;
      return;
    }
    telaQr.hidden = false;
    campoPixCopia.value = dados.payload;
    Pix.desenharQr(telaQr, dados.payload).then((desenhou) => {
      if (!desenhou) {
        telaQr.hidden = true;
        mostrarMensagem("Não consegui desenhar o QR Code. Use o Pix Copia e Cola abaixo.", "erro");
      }
    });
    const configuracao = Conta.configuracao();
    dadosPix.textContent = `Valor: ${Pix.formatarValor(pedido.valor)} • Favorecido: ${configuracao.pixNome || ""} • Referência: ${pedido.referencia}`;
  }

  function copiarPix() {
    const texto = campoPixCopia.value;
    if (!texto) {
      return;
    }
    const aviso = () => mostrarMensagem("Código Pix copiado. Cole no aplicativo do banco.", "ok");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(aviso, () => copiarSelecionando(aviso));
    } else {
      copiarSelecionando(aviso);
    }
  }

  function copiarSelecionando(aviso) {
    campoPixCopia.focus();
    campoPixCopia.select();
    try {
      if (document.execCommand("copy")) {
        aviso();
        return;
      }
    } catch (erro) {
      mostrarMensagem("Selecione o código e copie manualmente.", "erro");
      return;
    }
    mostrarMensagem("Selecione o código e copie manualmente.", "erro");
  }

  function abrirWhatsApp(texto) {
    const endereco = Conta.enderecoDoWhatsApp(texto);
    if (!endereco) {
      mostrarMensagem("O WhatsApp do administrador ainda não foi configurado.", "erro");
      return;
    }
    window.open(endereco, "_blank", "noopener");
  }

  function aoEntrar(evento) {
    evento.preventDefault();
    executar(() => Conta.entrar(pegar("campoEntrarEmail").value, pegar("campoEntrarSenha").value), () => {
      pegar("campoEntrarSenha").value = "";
      irParaPainel();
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
      irParaPainel();
      mostrarMensagem("Conta criada! Escolha um plano ou use um código promocional.", "ok");
    });
  }

  function aoRecuperar(evento) {
    evento.preventDefault();
    executar(() => Conta.recuperarSenha(pegar("campoRecuperarEmail").value), () => {
      mostrarMensagem("Pronto. Se o e-mail tiver conta, o link chegará em instantes. Olhe também o spam.", "ok");
    });
  }

  function usarCodigo() {
    executar(() => Conta.resgatarCodigo(campoCodigo.value), (resultado) => {
      campoCodigo.value = "";
      atualizarPainel();
      const horas = resultado.horas;
      mostrarMensagem(`Código aceito! Acesso liberado por ${horas % 24 === 0 ? `${horas / 24} ${horas / 24 === 1 ? "dia" : "dias"}` : `${horas} horas`}.`, "ok");
    });
  }

  function irParaPainel() {
    campoInicio.min = Licenca.hojeEmTexto();
    if (!campoInicio.value || campoInicio.value < campoInicio.min) {
      campoInicio.value = campoInicio.min;
    }
    mostrarVista("painel");
    atualizarPainel();
  }

  function abrirLicencaManual() {
    if (typeof TelaLicenca !== "undefined") {
      TelaLicenca.abrir(false, true);
    }
  }

  function abrir() {
    if (!Conta.disponivel()) {
      TelaLicenca.abrir(false, true);
      return;
    }
    try {
      sessionStorage.setItem(chaveAvisada, "1");
    } catch (erro) {
      mostrarMensagem("", "");
    }
    mostrarMensagem("", "");
    const estado = Conta.obterEstado();
    if (estado.usuario) {
      irParaPainel();
      Conta.carregarTudo();
    } else {
      mostrarVista("entrar");
      Nuvem.iniciar().catch(() => null);
    }
    Tela.abrirSobreposicao("conta");
  }

  function jaFoiAvisada() {
    try {
      return sessionStorage.getItem(chaveAvisada) === "1";
    } catch (erro) {
      return true;
    }
  }

  function abrirSeNecessario() {
    if (!Conta.disponivel() || !Licenca.emDemonstracao() || jaFoiAvisada() || document.body.dataset.estado !== "boasvindas") {
      return;
    }
    if (Conta.obterEstado().usuario && Conta.obterEstado().acesso) {
      return;
    }
    abrir();
  }

  function ligar() {
    pegar("formularioEntrar").addEventListener("submit", aoEntrar);
    pegar("formularioCadastro").addEventListener("submit", aoCadastrar);
    pegar("formularioRecuperar").addEventListener("submit", aoRecuperar);
    pegar("botaoIrParaCadastro").addEventListener("click", () => { mostrarMensagem("", ""); mostrarVista("cadastro"); });
    pegar("botaoIrParaEntrar").addEventListener("click", () => { mostrarMensagem("", ""); mostrarVista("entrar"); });
    pegar("botaoIrParaRecuperar").addEventListener("click", () => { mostrarMensagem("", ""); mostrarVista("recuperar"); });
    pegar("botaoVoltarParaEntrar").addEventListener("click", () => { mostrarMensagem("", ""); mostrarVista("entrar"); });
    pegar("botaoContaLicencaEntrar").addEventListener("click", abrirLicencaManual);
    pegar("botaoContaLicencaPainel").addEventListener("click", abrirLicencaManual);
    pegar("botaoUsarCodigo").addEventListener("click", usarCodigo);
    pegar("botaoPedirCodigo").addEventListener("click", () => abrirWhatsApp(Conta.mensagemDePedidoDeCodigo()));
    pegar("botaoSairConta").addEventListener("click", () => executar(() => Conta.sair(), () => { mostrarVista("entrar"); mostrarMensagem("Você saiu da conta.", "ok"); }));
    pegar("botaoCopiarPix").addEventListener("click", copiarPix);
    pegar("botaoJaPaguei").addEventListener("click", () => executar(() => Conta.informarPagamento(pedidoAberto.id), () => {
      pedidoAberto = Object.assign({}, pedidoAberto, { status: "informado" });
      abrirPagamento(pedidoAberto);
      mostrarMensagem("Obrigado! Avisamos o administrador. Assim que ele conferir, o acesso é liberado.", "ok");
    }));
    pegar("botaoCancelarPedido").addEventListener("click", () => executar(() => Conta.cancelarPedido(pedidoAberto.id), () => { irParaPainel(); mostrarMensagem("Pedido cancelado.", "ok"); }));
    pegar("botaoVoltarDoPagamento").addEventListener("click", () => { mostrarMensagem("", ""); irParaPainel(); });
    pegar("botaoWhatsAppPagamento").addEventListener("click", () => abrirWhatsApp(`Olá! Fiz o pedido ${pedidoAberto ? pedidoAberto.referencia : ""} no Bingo Musical e preciso de ajuda.`));
    if (!Licenca.assinaturaAtiva()) {
      pegar("botaoContaLicencaEntrar").hidden = true;
      pegar("botaoContaLicencaPainel").hidden = true;
    }
    Conta.aoMudar(atualizarTudo);
    Licenca.aoMudar(atualizarTudo);
  }

  ligar();

  return { abrir, abrirSeNecessario };
})();
