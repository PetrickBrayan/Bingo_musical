const TelaLicenca = (() => {
  const pegar = (identificador) => document.getElementById(identificador) || document.createElement("div");
  const sobreposicao = pegar("licenca");
  const estado = pegar("estadoLicenca");
  const dados = pegar("dadosLicenca");
  const campoCodigo = pegar("campoCodigoLicenca");
  const campoArquivo = pegar("campoArquivoLicenca");
  const caixaTermos = pegar("caixaTermosLicenca");
  const botaoAtivar = pegar("botaoAtivarLicenca");
  const botaoRemover = pegar("botaoRemoverLicenca");
  const mensagem = pegar("mensagemLicenca");
  const seloRodape = pegar("botaoSeloLicenca");
  const statusNoHub = pegar("statusLicenca");

  function formatarData(texto) {
    const partes = String(texto || "").split("-");
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : "";
  }

  function adicionarLinha(rotulo, valor) {
    if (!valor) {
      return;
    }
    const linha = document.createElement("div");
    const titulo = document.createElement("dt");
    titulo.textContent = rotulo;
    const conteudo = document.createElement("dd");
    conteudo.textContent = valor;
    linha.appendChild(titulo);
    linha.appendChild(conteudo);
    dados.appendChild(linha);
  }

  function textoDaValidade(situacao) {
    const licenca = situacao.dados;
    if (!licenca.validaAte) {
      return "Sem data de vencimento";
    }
    const data = formatarData(licenca.validaAte);
    if (situacao.diasRestantes === null || situacao.diasRestantes < 0) {
      return `Venceu em ${data}`;
    }
    if (situacao.diasRestantes === 0) {
      return `Até ${data} (vence hoje)`;
    }
    return `Até ${data} (${situacao.diasRestantes} ${situacao.diasRestantes === 1 ? "dia" : "dias"})`;
  }

  function atualizar() {
    const situacao = Licenca.situacao();
    while (dados.firstChild) {
      dados.removeChild(dados.firstChild);
    }
    if (!situacao.ativo) {
      estado.textContent = "O controle de licenças está desligado neste jogo.";
      estado.setAttribute("data-situacao", "desativado");
      seloRodape.hidden = true;
      statusNoHub.textContent = "Controle desligado";
      botaoRemover.hidden = true;
      return;
    }
    seloRodape.hidden = false;
    botaoRemover.hidden = !Boolean(Armazenamento.carregar(CONFIGURACAO.chaveLicenca));
    if (!Licenca.assinaturaAtiva()) {
      sobreposicao.setAttribute("data-sem-codigo", "true");
    } else {
      sobreposicao.removeAttribute("data-sem-codigo");
    }
    estado.setAttribute("data-situacao", situacao.modo);
    if (situacao.modo === "licenciado") {
      estado.textContent = `Licença ${situacao.rotuloDoTipo.toLowerCase()} ativa`;
      adicionarLinha("Licenciado a", situacao.dados.cliente);
      adicionarLinha("Evento", situacao.dados.evento);
      adicionarLinha("Validade", textoDaValidade(situacao));
      adicionarLinha("Mesas", `até ${Licenca.limites().mesas}`);
      adicionarLinha("Código", situacao.dados.id);
      seloRodape.textContent = situacao.porConta ? "Acesso liberado • minha conta" : `Licenciado: ${situacao.dados.cliente}`;
      statusNoHub.textContent = situacao.diasRestantes !== null && situacao.diasRestantes <= 7 ? `Ativa • vence em ${Math.max(situacao.diasRestantes, 0)} dia(s)` : "Ativa";
    } else {
      estado.textContent = `Modo demonstração: até ${CONFIGURACAO.demonstracao.mesas} mesas e ${CONFIGURACAO.demonstracao.musicas} músicas`;
      adicionarLinha("Motivo", Licenca.textoDoMotivo(situacao.motivo));
      if (situacao.dados) {
        adicionarLinha("Licença", situacao.dados.id);
      }
      seloRodape.textContent = Licenca.contaAtiva() ? "Demonstração • entrar ou assinar" : "Demonstração • ativar licença";
      statusNoHub.textContent = "Demonstração";
    }
    seloRodape.setAttribute("data-situacao", situacao.modo);
    caixaTermos.checked = situacao.termosAceitos;
  }

  function mostrarMensagem(texto) {
    mensagem.textContent = texto;
  }

  function ativar(codigo) {
    if (!caixaTermos.checked) {
      mostrarMensagem("Marque a caixa dizendo que leu e aceita os termos de licença.");
      return;
    }
    const resultado = Licenca.instalar(codigo);
    if (!resultado.valida) {
      mostrarMensagem(Licenca.textoDoMotivo(resultado.motivo));
      return;
    }
    Licenca.aceitarTermos();
    campoCodigo.value = "";
    mostrarMensagem("Licença ativada. Bom evento!");
    atualizar();
    Tela.mostrarAviso("Licença ativada");
  }

  function ativarPelaCaixa() {
    if (!campoCodigo.value.trim()) {
      mostrarMensagem("Cole o código da licença ou escolha o arquivo.");
      return;
    }
    ativar(campoCodigo.value);
  }

  function lerArquivo() {
    const arquivo = campoArquivo.files && campoArquivo.files[0];
    if (!arquivo) {
      return;
    }
    const leitor = new FileReader();
    leitor.onload = () => {
      campoCodigo.value = String(leitor.result || "").trim().slice(0, 4000);
      mostrarMensagem("Arquivo lido. Confira os termos e toque em Ativar licença.");
    };
    leitor.onerror = () => mostrarMensagem("Não consegui ler esse arquivo.");
    leitor.readAsText(arquivo);
    campoArquivo.value = "";
  }

  function remover() {
    Licenca.remover();
    mostrarMensagem("Licença removida deste aparelho.");
    atualizar();
  }

  function abrir(origemDoPreparo, direto) {
    if (!direto && typeof TelaConta !== "undefined" && Conta.disponivel()) {
      TelaConta.abrir();
      return;
    }
    if (origemDoPreparo) {
      sobreposicao.dataset.pai = "preparacao";
    } else {
      delete sobreposicao.dataset.pai;
    }
    mostrarMensagem("");
    atualizar();
    Tela.abrirSobreposicao("licenca");
  }

  function ligar() {
    botaoAtivar.addEventListener("click", ativarPelaCaixa);
    botaoRemover.addEventListener("click", remover);
    campoArquivo.addEventListener("change", lerArquivo);
    seloRodape.addEventListener("click", () => abrir(false));
    pegar("botaoCartaoLicenca").addEventListener("click", () => abrir(true));
    Licenca.aoMudar(atualizar);
    atualizar();
  }

  ligar();

  return { abrir, atualizar };
})();
