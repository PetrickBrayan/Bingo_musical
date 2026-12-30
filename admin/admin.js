const Admin = (() => {
  const pegar = (identificador) => document.getElementById(identificador);
  const dados = { configuracao: null, pedidos: [], clientes: [], acessos: {}, codigos: [] };
  const rotulosDeStatus = { aguardando: "Aguardando pagamento", informado: "Cliente diz que pagou", pago: "Pago", recusado: "Recusado", cancelado: "Cancelado" };
  const rotulosDoTipoDeAcesso = { paga: "Plano pago", promocional: "Código promocional", cortesia: "Cortesia", mestra: "Acesso mestre" };
  const padroes = {
    planos: [
      { id: "diario", nome: "Diário", horas: 30, preco: 19.9, ativo: true, descricao: "Do início do dia escolhido até as 6h da manhã seguinte." },
      { id: "mensal", nome: "Mensal", horas: 720, preco: 79.9, ativo: true, descricao: "30 dias seguidos, eventos ilimitados." }
    ],
    pixTipo: "telefone",
    maxMesas: 45
  };
  let usuario = null;
  let resolverDialogo = null;
  let avisoDeEntrada = "";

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

  function dataHora(milissegundos) {
    if (!Number.isFinite(milissegundos)) {
      return "-";
    }
    const data = new Date(milissegundos);
    return `${zero(data.getDate())}/${zero(data.getMonth() + 1)}/${data.getFullYear()} ${zero(data.getHours())}:${zero(data.getMinutes())}`;
  }

  function diaEmTexto(texto) {
    const partes = String(texto || "").split("-");
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : "-";
  }

  function hojeEmTexto() {
    const agora = new Date();
    return `${agora.getFullYear()}-${zero(agora.getMonth() + 1)}-${zero(agora.getDate())}`;
  }

  function moeda(valor) {
    return `R$ ${Number(valor || 0).toFixed(2).replace(".", ",")}`;
  }

  function mensagem(identificador, texto, tipo) {
    const alvo = pegar(identificador);
    alvo.textContent = texto || "";
    alvo.setAttribute("data-tipo", tipo || "");
  }

  function erroEmTexto(erro) {
    const codigo = erro && erro.code ? String(erro.code) : "";
    if (codigo === "permission-denied") {
      return "Sem permissão. Confira se esta conta é a de administrador e se as regras do Firestore foram publicadas.";
    }
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(codigo)) {
      return "E-mail ou senha incorretos.";
    }
    if (codigo === "auth/too-many-requests") {
      return "Muitas tentativas. Espere alguns minutos.";
    }
    return erro && erro.amigavel ? erro.message : "Algo deu errado. Confira a internet e tente de novo.";
  }

  function banco() {
    return Nuvem.banco();
  }

  function colecao(nome) {
    return banco().collection(nome);
  }

  function ms(valor) {
    return Nuvem.emMilissegundos(valor);
  }

  function pedirDados(titulo, texto, campos, textoDoBotao) {
    return new Promise((resolver) => {
      resolverDialogo = resolver;
      pegar("tituloDialogo").textContent = titulo;
      pegar("textoDialogo").textContent = texto || "";
      pegar("botaoConfirmarDialogo").textContent = textoDoBotao || "Confirmar";
      const area = pegar("camposDialogo");
      limpar(area);
      campos.forEach((campo) => {
        const rotulo = criar("label", "", campo.rotulo);
        let entrada;
        if (campo.tipo === "select") {
          entrada = criar("select");
          campo.opcoes.forEach((opcao) => {
            const item = criar("option", "", opcao.texto);
            item.value = opcao.valor;
            entrada.appendChild(item);
          });
        } else {
          entrada = criar("input");
          entrada.type = campo.tipo || "text";
          if (campo.min !== undefined) {
            entrada.min = campo.min;
          }
          if (campo.max !== undefined) {
            entrada.max = campo.max;
          }
        }
        entrada.id = `dialogo-${campo.nome}`;
        entrada.setAttribute("data-campo", campo.nome);
        entrada.value = campo.valor === undefined ? "" : campo.valor;
        rotulo.appendChild(entrada);
        area.appendChild(rotulo);
      });
      pegar("dialogo").hidden = false;
      const primeiro = area.querySelector("input, select");
      if (primeiro) {
        primeiro.focus();
      }
    });
  }

  function fecharDialogo(resultado) {
    pegar("dialogo").hidden = true;
    const resolver = resolverDialogo;
    resolverDialogo = null;
    if (resolver) {
      resolver(resultado);
    }
  }

  function lerDialogo() {
    const valores = {};
    Array.prototype.forEach.call(pegar("camposDialogo").querySelectorAll("[data-campo]"), (entrada) => {
      valores[entrada.getAttribute("data-campo")] = entrada.value;
    });
    return valores;
  }

  function lerLista(consulta, transformar) {
    return consulta.get().then((resultado) => {
      const lista = [];
      resultado.forEach((documento) => lista.push(transformar(documento.id, documento.data())));
      return lista;
    });
  }

  function carregar() {
    return Promise.all([
      colecao("configuracao").doc("geral").get(),
      lerLista(colecao("pedidos").orderBy("criadoEm", "desc").limit(200), (id, d) => Object.assign({}, d, { id, criadoEmMs: ms(d.criadoEm), validaAteMs: ms(d.validaAte) })),
      lerLista(colecao("usuarios").limit(500), (id, d) => Object.assign({}, d, { uid: id, criadoEmMs: ms(d.criadoEm) })),
      lerLista(colecao("acessos").limit(500), (id, d) => Object.assign({}, d, { uid: id, validaDeMs: ms(d.validaDe), validaAteMs: ms(d.validaAte) })),
      lerLista(colecao("codigos").limit(300), (id, d) => Object.assign({}, d, { id, validoAteMs: ms(d.validoAte), criadoEmMs: ms(d.criadoEm) }))
    ]).then((resultados) => {
      dados.configuracao = resultados[0].exists ? resultados[0].data() : null;
      dados.pedidos = resultados[1];
      dados.clientes = resultados[2].sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
      dados.acessos = {};
      resultados[3].forEach((acesso) => {
        dados.acessos[acesso.uid] = acesso;
      });
      dados.codigos = resultados[4].sort((a, b) => (b.criadoEmMs || 0) - (a.criadoEmMs || 0));
      desenharTudo();
    });
  }

  function configuracaoAtual() {
    const base = dados.configuracao || {};
    return Object.assign({ planos: padroes.planos, pixTipo: padroes.pixTipo, maxMesas: padroes.maxMesas }, base);
  }

  function statusDoAcesso(acesso) {
    if (!acesso) {
      return "sem acesso";
    }
    const agora = Date.now();
    if (acesso.validaAteMs < agora) {
      return `venceu em ${dataHora(acesso.validaAteMs)}`;
    }
    if (acesso.validaDeMs > agora) {
      return `agendado para ${dataHora(acesso.validaDeMs)}`;
    }
    return `ativo até ${dataHora(acesso.validaAteMs)} (${acesso.tipo})`;
  }

  function situacaoDoAcesso(acesso) {
    if (!acesso) {
      return { texto: "Sem acesso", tom: "" };
    }
    const agora = Date.now();
    if (acesso.validaAteMs < agora) {
      return { texto: "Vencido", tom: "erro" };
    }
    if (acesso.validaDeMs > agora) {
      return { texto: "Agendado", tom: "aviso" };
    }
    return { texto: "Ativo", tom: "ok" };
  }

  function indicador(valor, rotulo, tom) {
    const cartao = criar("div", "indicador");
    if (tom) {
      cartao.setAttribute("data-tom", tom);
    }
    cartao.appendChild(criar("strong", "", valor));
    cartao.appendChild(criar("span", "", rotulo));
    return cartao;
  }

  function desenharResumo() {
    const area = pegar("cartoesResumo");
    limpar(area);
    const agora = Date.now();
    const inicioDoMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
    const pagos = dados.pedidos.filter((pedido) => pedido.status === "pago");
    const receita = (lista) => lista.reduce((soma, pedido) => soma + Number(pedido.valorConfirmado || pedido.valor || 0), 0);
    const doMes = pagos.filter((pedido) => (ms(pedido.pagoEm) || pedido.criadoEmMs) >= inicioDoMes);
    const ativos = Object.keys(dados.acessos).filter((uid) => dados.acessos[uid].validaAteMs >= agora && dados.acessos[uid].validaDeMs <= agora).length;
    const abertos = dados.pedidos.filter((pedido) => pedido.status === "aguardando" || pedido.status === "informado");
    const informados = dados.pedidos.filter((pedido) => pedido.status === "informado").length;
    area.appendChild(indicador(String(abertos.length), `pedidos em aberto (${informados} dizem que pagaram)`, abertos.length ? "aviso" : "ok"));
    area.appendChild(indicador(moeda(receita(doMes)), "recebido neste mês", "ok"));
    area.appendChild(indicador(moeda(receita(pagos)), "recebido no total", "ok"));
    area.appendChild(indicador(String(ativos), "acessos ativos agora"));
    area.appendChild(indicador(String(dados.clientes.length), "clientes cadastrados"));
    area.appendChild(indicador(String(dados.codigos.filter((codigo) => codigo.ativo !== false && Number(codigo.usos) < Number(codigo.usosMax)).length), "códigos promocionais disponíveis"));
  }

  function chip(texto, tom) {
    const elemento = criar("span", "chip", texto);
    if (tom) {
      elemento.setAttribute("data-tom", tom);
    }
    return elemento;
  }

  function tomDoStatus(status) {
    return status === "pago" ? "ok" : status === "aguardando" || status === "informado" ? "aviso" : status === "recusado" || status === "cancelado" ? "erro" : "";
  }

  function botao(texto, aoClicar, classe, identificador) {
    const elemento = criar("button", classe || "", texto);
    elemento.type = "button";
    if (identificador) {
      elemento.id = identificador;
    }
    elemento.addEventListener("click", aoClicar);
    return elemento;
  }

  function desenharPedidos() {
    const lista = pegar("listaPedidos");
    limpar(lista);
    const filtro = pegar("filtroPedidos").value;
    const visiveis = dados.pedidos.filter((pedido) => filtro === "todos" || pedido.status === "aguardando" || pedido.status === "informado");
    if (!visiveis.length) {
      lista.appendChild(criar("li", "item", "Nenhum pedido por aqui."));
      return;
    }
    visiveis.forEach((pedido) => {
      const item = criar("li", "item");
      item.setAttribute("data-status", pedido.status);
      item.setAttribute("data-pedido", pedido.referencia);
      const ehCodigo = pedido.planoId === "codigo";
      const rotuloDoStatus = ehCodigo ? (pedido.status === "aguardando" ? "Aguardando você" : pedido.status === "pago" ? "Atendido" : rotulosDeStatus[pedido.status] || pedido.status) : rotulosDeStatus[pedido.status] || pedido.status;
      const cabecalho = criar("div", "item__cabecalho");
      cabecalho.appendChild(criar("span", "titulo", ehCodigo ? "Pedido de código" : `${pedido.planoNome} • ${moeda(pedido.valor)}`));
      cabecalho.appendChild(chip(rotuloDoStatus, tomDoStatus(pedido.status)));
      item.appendChild(cabecalho);
      item.appendChild(criar("span", "detalhe", `${pedido.nome} • ${pedido.email} • ${pedido.telefone || "sem telefone"}`));
      item.appendChild(criar("span", "detalhe", `Referência ${pedido.referencia} • pedido em ${dataHora(pedido.criadoEmMs)} • uso em ${diaEmTexto(pedido.dataInicio)}`));
      if (ehCodigo && pedido.status === "aguardando") {
        const acoesCodigo = criar("div", "acoes");
        acoesCodigo.appendChild(botao("Liberar acesso para esta pessoa", () => liberarAcesso(clienteDoPedido(pedido), pedido), "principal", `atender-${pedido.referencia}`));
        acoesCodigo.appendChild(botao("Dispensar", () => recusarPedido(pedido), "perigo", `recusar-${pedido.referencia}`));
        item.appendChild(acoesCodigo);
      } else if (pedido.status === "aguardando" || pedido.status === "informado") {
        const acoes = criar("div", "acoes");
        acoes.appendChild(botao("Confirmar pagamento", () => confirmarPedido(pedido), "principal", `confirmar-${pedido.referencia}`));
        acoes.appendChild(botao("Recusar", () => recusarPedido(pedido), "perigo", `recusar-${pedido.referencia}`));
        item.appendChild(acoes);
      }
      lista.appendChild(item);
    });
  }

  function desenharClientes() {
    const lista = pegar("listaClientes");
    limpar(lista);
    const busca = pegar("buscaClientes").value.trim().toLowerCase();
    const visiveis = dados.clientes.filter((cliente) => !busca || [cliente.nome, cliente.email, cliente.telefone, cliente.entidade].join(" ").toLowerCase().indexOf(busca) !== -1);
    if (!visiveis.length) {
      lista.appendChild(criar("li", "item", "Nenhum cliente encontrado."));
      return;
    }
    visiveis.forEach((cliente) => {
      const item = criar("li", "item");
      item.setAttribute("data-email", cliente.email);
      const cabecalhoCliente = criar("div", "item__cabecalho");
      cabecalhoCliente.appendChild(criar("span", "titulo", `${cliente.nome}${cliente.entidade ? ` (${cliente.entidade})` : ""}`));
      const situacaoDoCliente = situacaoDoAcesso(dados.acessos[cliente.uid]);
      cabecalhoCliente.appendChild(chip(situacaoDoCliente.texto, situacaoDoCliente.tom));
      item.appendChild(cabecalhoCliente);
      item.appendChild(criar("span", "detalhe", `${cliente.email} • ${cliente.telefone || "sem telefone"} • cadastro em ${dataHora(cliente.criadoEmMs)}`));
      item.appendChild(criar("span", "detalhe", `Acesso: ${statusDoAcesso(dados.acessos[cliente.uid])}`));
      const acoes = criar("div", "acoes");
      acoes.appendChild(botao("Liberar acesso", () => liberarAcesso(cliente), "principal", `liberar-${cliente.email}`));
      if (dados.acessos[cliente.uid]) {
        acoes.appendChild(botao("Remover acesso", () => removerAcesso(cliente), "perigo", `remover-${cliente.email}`));
      }
      acoes.appendChild(botao("Excluir cadastro", () => excluirCliente(cliente), "perigo", `excluir-${cliente.email}`));
      item.appendChild(acoes);
      lista.appendChild(item);
    });
  }

  function duracaoEmTexto(horas) {
    return horas % 24 === 0 ? `${horas / 24} ${horas / 24 === 1 ? "dia" : "dias"}` : `${horas} horas`;
  }

  function mensagemDoCodigo(codigo) {
    return `Olá! Seu código promocional do Bingo Musical é: ${codigo.id}\nEle libera o jogo completo por ${duracaoEmTexto(Number(codigo.horas))}, a partir do momento em que você usar.\nComo usar: abra o jogo, entre na sua conta e digite o código em "Tenho um código promocional".`;
  }

  function desenharCodigos() {
    const lista = pegar("listaCodigos");
    limpar(lista);
    if (!dados.codigos.length) {
      lista.appendChild(criar("li", "item", "Nenhum código criado ainda."));
      return;
    }
    dados.codigos.forEach((codigo) => {
      const item = criar("li", "item");
      item.setAttribute("data-codigo", codigo.id);
      const situacao = codigo.ativo === false ? "desativado" : Number(codigo.usos) >= Number(codigo.usosMax) ? "esgotado" : "disponível";
      const cabecalhoCodigo = criar("div", "item__cabecalho");
      cabecalhoCodigo.appendChild(criar("span", "titulo", `${codigo.id} • ${duracaoEmTexto(Number(codigo.horas))} • ${codigo.usos}/${codigo.usosMax} usos`));
      cabecalhoCodigo.appendChild(chip(situacao, situacao === "disponível" ? "ok" : "erro"));
      item.appendChild(cabecalhoCodigo);
      item.appendChild(criar("span", "detalhe", `${codigo.observacao || "sem observação"}${codigo.validoAteMs ? ` • vale até ${dataHora(codigo.validoAteMs)}` : ""} • até ${codigo.maxMesas} mesas`));
      const acoes = criar("div", "acoes");
      acoes.appendChild(botao("Copiar mensagem", () => copiar(mensagemDoCodigo(codigo)), "", `copiar-${codigo.id}`));
      acoes.appendChild(botao(codigo.ativo === false ? "Reativar" : "Desativar", () => alternarCodigo(codigo), "", `alternar-${codigo.id}`));
      acoes.appendChild(botao("Excluir", () => excluirCodigo(codigo), "perigo", `excluir-${codigo.id}`));
      item.appendChild(acoes);
      lista.appendChild(item);
    });
  }

  function preencherConfiguracao() {
    const configuracao = configuracaoAtual();
    [1, 2].forEach((numero) => {
      const plano = configuracao.planos[numero - 1] || {};
      pegar(`campoPlano${numero}Nome`).value = plano.nome || "";
      pegar(`campoPlano${numero}Horas`).value = plano.horas || "";
      pegar(`campoPlano${numero}Preco`).value = plano.preco === undefined ? "" : plano.preco;
      pegar(`campoPlano${numero}Ativo`).checked = plano.ativo !== false;
      pegar(`campoPlano${numero}Descricao`).value = plano.descricao || "";
    });
    pegar("campoPixTipo").value = configuracao.pixTipo || "telefone";
    pegar("campoPixChave").value = configuracao.pixChave || "";
    pegar("campoPixNome").value = configuracao.pixNome || "";
    pegar("campoPixCidade").value = configuracao.pixCidade || "";
    pegar("campoWhatsapp").value = configuracao.whatsapp || "";
    pegar("campoMaxMesas").value = configuracao.maxMesas || padroes.maxMesas;
  }

  function nomeDoCliente(uid, acesso) {
    const cliente = dados.clientes.filter((item) => item.uid === uid)[0];
    return cliente || { uid, nome: (acesso && acesso.nome) || "Sem cadastro", email: "" };
  }

  function desenharAtencao() {
    const lista = pegar("listaAtencao");
    limpar(lista);
    const abertos = dados.pedidos.filter((pedido) => pedido.status === "aguardando" || pedido.status === "informado");
    if (!abertos.length) {
      lista.appendChild(criar("li", "item", "Tudo em dia. Nenhum pedido esperando por você."));
      return;
    }
    abertos.slice(0, 5).forEach((pedido) => {
      const item = criar("li", "item");
      item.setAttribute("data-status", pedido.status);
      const cabecalho = criar("div", "item__cabecalho");
      cabecalho.appendChild(criar("span", "titulo", pedido.planoId === "codigo" ? `Pedido de código • ${pedido.nome}` : `${pedido.planoNome} • ${pedido.nome}`));
      cabecalho.appendChild(chip(pedido.status === "informado" ? "Diz que pagou" : "Aguardando", "aviso"));
      item.appendChild(cabecalho);
      item.appendChild(criar("span", "detalhe", `${pedido.email} • ${dataHora(pedido.criadoEmMs)}`));
      lista.appendChild(item);
    });
    if (abertos.length > 5) {
      lista.appendChild(criar("li", "detalhe", `E mais ${abertos.length - 5}. Veja na aba Pedidos.`));
    }
  }

  function desenharVencendo() {
    const lista = pegar("listaVencendo");
    limpar(lista);
    const agora = Date.now();
    const limite = agora + 3 * 86400000;
    const vencendo = Object.keys(dados.acessos).map((uid) => dados.acessos[uid]).filter((acesso) => acesso.validaAteMs >= agora && acesso.validaAteMs <= limite && acesso.tipo !== "mestra").sort((a, b) => a.validaAteMs - b.validaAteMs);
    if (!vencendo.length) {
      lista.appendChild(criar("li", "item", "Nenhum acesso vence nos próximos 3 dias."));
      return;
    }
    vencendo.forEach((acesso) => {
      const cliente = nomeDoCliente(acesso.uid, acesso);
      const item = criar("li", "item");
      item.appendChild(criar("span", "titulo", cliente.nome));
      item.appendChild(criar("span", "detalhe", `vence em ${dataHora(acesso.validaAteMs)}`));
      lista.appendChild(item);
    });
  }

  function desenharAcessos() {
    const corpo = pegar("corpoAcessos");
    limpar(corpo);
    const filtro = pegar("filtroAcessos").value;
    const agora = Date.now();
    const todos = Object.keys(dados.acessos).map((uid) => dados.acessos[uid]).sort((a, b) => b.validaAteMs - a.validaAteMs);
    const visiveis = todos.filter((acesso) => filtro === "todos" || (filtro === "vencidos" ? acesso.validaAteMs < agora : acesso.validaAteMs >= agora));
    if (!visiveis.length) {
      const linhaVazia = criar("tr");
      const celula = criar("td", "vazio", "Nenhum acesso por aqui.");
      celula.colSpan = 6;
      linhaVazia.appendChild(celula);
      corpo.appendChild(linhaVazia);
      return;
    }
    visiveis.forEach((acesso) => {
      const cliente = nomeDoCliente(acesso.uid, acesso);
      const situacao = situacaoDoAcesso(acesso);
      const linha = criar("tr");
      linha.setAttribute("data-uid", acesso.uid);
      const celulaCliente = criar("td");
      celulaCliente.appendChild(criar("span", "nome", cliente.nome));
      celulaCliente.appendChild(criar("span", "subtexto", cliente.email || "sem e-mail"));
      linha.appendChild(celulaCliente);
      const celulaTipo = criar("td");
      celulaTipo.appendChild(chip(rotulosDoTipoDeAcesso[acesso.tipo] || acesso.tipo || "Acesso", ""));
      linha.appendChild(celulaTipo);
      linha.appendChild(criar("td", "", `${dataHora(acesso.validaDeMs)} até ${dataHora(acesso.validaAteMs)}`));
      linha.appendChild(criar("td", "", String(acesso.maxMesas || "")));
      const celulaSituacao = criar("td");
      celulaSituacao.appendChild(chip(situacao.texto, situacao.tom));
      linha.appendChild(celulaSituacao);
      const celulaAcoes = criar("td");
      const acoes = criar("div", "acoes");
      acoes.appendChild(botao("Avisar por e-mail", () => {
        Nuvem.notificar("liberado", acesso.uid).then((enviado) => mensagem("mensagemAdmin", enviado ? `E-mail enviado para ${cliente.email || cliente.nome}.` : "Não consegui enviar o e-mail. Confira a configuração do envio no Vercel.", enviado ? "ok" : "erro"));
      }, "", `avisar-${acesso.uid}`));
      acoes.appendChild(botao("Remover", () => removerAcesso(cliente), "perigo", `remover-acesso-${acesso.uid}`));
      celulaAcoes.appendChild(acoes);
      linha.appendChild(celulaAcoes);
      corpo.appendChild(linha);
    });
  }

  function atualizarSelos() {
    const abertos = dados.pedidos.filter((pedido) => pedido.status === "aguardando" || pedido.status === "informado").length;
    const selo = pegar("seloPedidos");
    selo.textContent = String(abertos);
    selo.hidden = abertos === 0;
  }

  function desenharTudo() {
    atualizarSelos();
    desenharAtencao();
    desenharVencendo();
    desenharAcessos();
    desenharResumo();
    desenharPedidos();
    desenharClientes();
    desenharCodigos();
  }

  function copiar(texto) {
    const final = () => mensagem("mensagemAdmin", "Copiado.", "ok");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(final, () => mensagem("mensagemAdmin", "Não consegui copiar.", "erro"));
    } else {
      mensagem("mensagemAdmin", "Não consegui copiar neste navegador.", "erro");
    }
  }

  function executar(acao, textoDeSucesso) {
    mensagem("mensagemAdmin", "Aguarde…", "");
    return acao().then(() => carregar()).then(() => mensagem("mensagemAdmin", textoDeSucesso || "Feito.", "ok"), (erro) => mensagem("mensagemAdmin", erroEmTexto(erro), "erro"));
  }

  function inicioDoDia(texto) {
    return new Date(`${texto}T00:00:00`).getTime();
  }

  function confirmarPedido(pedido) {
    const configuracao = configuracaoAtual();
    const plano = (configuracao.planos || []).filter((item) => item.id === pedido.planoId)[0] || {};
    pedirDados("Confirmar pagamento", `Confirme só depois de ver o Pix de ${moeda(pedido.valor)} (referência ${pedido.referencia}) na sua conta. O acesso será liberado para ${pedido.nome}.`, [
      { nome: "inicio", rotulo: "Começa a valer no dia", tipo: "date", valor: pedido.dataInicio > hojeEmTexto() ? pedido.dataInicio : hojeEmTexto() },
      { nome: "horas", rotulo: "Duração em horas", tipo: "number", valor: plano.horas || 24, min: 1, max: 8760 },
      { nome: "mesas", rotulo: "Mesas liberadas", tipo: "number", valor: configuracao.maxMesas || padroes.maxMesas, min: 1, max: 45 }
    ], "Confirmar e liberar").then((valores) => {
      if (!valores) {
        return;
      }
      const horas = Number(valores.horas);
      const mesas = Number(valores.mesas);
      if (!valores.inicio || !(horas > 0) || !(mesas > 0)) {
        mensagem("mensagemAdmin", "Preencha o dia, a duração e as mesas.", "erro");
        return;
      }
      const existente = dados.acessos[pedido.uid];
      const inicio = inicioDoDia(valores.inicio);
      const empilhar = existente && existente.validaAteMs > inicio;
      const validaDeMs = empilhar ? existente.validaDeMs : inicio;
      const validaAteMs = (empilhar ? existente.validaAteMs : inicio) + horas * 3600000 - 1000;
      executar(() => {
        const lote = banco().batch();
        lote.update(colecao("pedidos").doc(pedido.id), { status: "pago", pagoEm: Nuvem.carimboServidor(), valorConfirmado: pedido.valor, validaDe: Nuvem.carimboDeMilissegundos(validaDeMs), validaAte: Nuvem.carimboDeMilissegundos(validaAteMs) });
        lote.set(colecao("acessos").doc(pedido.uid), { tipo: "paga", plano: pedido.planoId, nome: pedido.nome, codigo: "", pedidoId: pedido.id, maxMesas: mesas, validaDe: Nuvem.carimboDeMilissegundos(validaDeMs), validaAte: Nuvem.carimboDeMilissegundos(validaAteMs), atualizadoEm: Nuvem.carimboServidor() });
        return lote.commit().then(() => avisarPorEmail(pedido.uid));
      }, `Pagamento confirmado. Acesso de ${pedido.nome} liberado até ${dataHora(validaAteMs)}.`);
    });
  }

  function recusarPedido(pedido) {
    pedirDados("Recusar pedido", `O pedido ${pedido.referencia} de ${pedido.nome} será marcado como recusado.`, [{ nome: "motivo", rotulo: "Motivo (opcional)", tipo: "text" }], "Recusar").then((valores) => {
      if (valores) {
        executar(() => colecao("pedidos").doc(pedido.id).update({ status: "recusado", motivo: String(valores.motivo || "").slice(0, 120) }), "Pedido recusado.");
      }
    });
  }

  function avisarPorEmail(uid) {
    Nuvem.notificar("liberado", uid);
  }

  function clienteDoPedido(pedido) {
    return dados.clientes.filter((cliente) => cliente.uid === pedido.uid)[0] || { uid: pedido.uid, nome: pedido.nome, email: pedido.email };
  }

  function liberarAcesso(cliente, pedidoAtendido) {
    pedirDados("Liberar acesso", `Acesso manual para ${cliente.nome}. Use para cortesias, parcerias ou acesso mestre.`, [
      { nome: "tipo", rotulo: "Tipo", tipo: "select", valor: "cortesia", opcoes: [{ valor: "cortesia", texto: "Cortesia (grátis)" }, { valor: "paga", texto: "Paga (combinada fora do app)" }, { valor: "mestra", texto: "Mestra (sem custo, uso interno)" }] },
      { nome: "inicio", rotulo: "Começa no dia", tipo: "date", valor: hojeEmTexto() },
      { nome: "duracao", rotulo: "Duração", tipo: "number", valor: 1, min: 1, max: 9999 },
      { nome: "unidade", rotulo: "Unidade", tipo: "select", valor: "dias", opcoes: [{ valor: "dias", texto: "dias" }, { valor: "horas", texto: "horas" }] },
      { nome: "mesas", rotulo: "Mesas liberadas", tipo: "number", valor: configuracaoAtual().maxMesas || padroes.maxMesas, min: 1, max: 45 }
    ], "Liberar").then((valores) => {
      if (!valores) {
        return;
      }
      const duracao = Number(valores.duracao);
      const horas = valores.unidade === "horas" ? duracao : duracao * 24;
      const mesas = Number(valores.mesas);
      if (!valores.inicio || !(horas > 0) || !(mesas > 0)) {
        mensagem("mensagemAdmin", "Preencha o dia, a duração e as mesas.", "erro");
        return;
      }
      const inicio = inicioDoDia(valores.inicio);
      const acesso = { tipo: valores.tipo, plano: "", nome: cliente.nome, codigo: "", maxMesas: mesas, validaDe: Nuvem.carimboDeMilissegundos(inicio), validaAte: Nuvem.carimboDeMilissegundos(inicio + horas * 3600000 - 1000), atualizadoEm: Nuvem.carimboServidor() };
      executar(() => {
        if (!pedidoAtendido) {
          return colecao("acessos").doc(cliente.uid).set(acesso).then(() => avisarPorEmail(cliente.uid));
        }
        const lote = banco().batch();
        lote.set(colecao("acessos").doc(cliente.uid), acesso);
        lote.update(colecao("pedidos").doc(pedidoAtendido.id), { status: "pago", pagoEm: Nuvem.carimboServidor(), valorConfirmado: 0 });
        return lote.commit().then(() => avisarPorEmail(cliente.uid));
      }, `Acesso liberado para ${cliente.nome}.`);
    });
  }

  function removerAcesso(cliente) {
    pedirDados("Remover acesso", `${cliente.nome} volta para o modo demonstração.`, [], "Remover").then((valores) => {
      if (valores) {
        executar(() => colecao("acessos").doc(cliente.uid).delete(), "Acesso removido.");
      }
    });
  }

  function excluirCliente(cliente) {
    pedirDados("Excluir cadastro", `Apaga o cadastro de ${cliente.nome} e o acesso dele (pedido de exclusão pela LGPD). O login em si você remove em Firebase > Authentication.`, [], "Excluir").then((valores) => {
      if (valores) {
        executar(() => Promise.all([colecao("usuarios").doc(cliente.uid).delete(), colecao("acessos").doc(cliente.uid).delete()]), "Cadastro excluído.");
      }
    });
  }

  function gerarCodigo() {
    const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let texto = "";
    bytes.forEach((byte, indice) => {
      texto += alfabeto.charAt(byte % alfabeto.length);
      if (indice === 3) {
        texto += "-";
      }
    });
    return `BM-${texto}`;
  }

  function criarCodigo(evento) {
    evento.preventDefault();
    const duracao = Number(pegar("campoCodigoDuracao").value);
    const horas = pegar("campoCodigoUnidade").value === "horas" ? duracao : duracao * 24;
    const usos = Number(pegar("campoCodigoUsos").value);
    const mesas = Number(pegar("campoCodigoMesas").value);
    const texto = pegar("campoCodigoNovo").value.toUpperCase().replace(/\s+/g, "");
    const codigo = texto || gerarCodigo();
    if (!/^[A-Z0-9-]{4,40}$/.test(codigo) || !(horas > 0) || !(usos > 0) || !(mesas > 0)) {
      mensagem("mensagemCodigo", "Confira o código (4 a 40 letras, números ou traço), a duração, os usos e as mesas.", "erro");
      return;
    }
    const registro = { horas: Math.round(horas), usosMax: Math.round(usos), usos: 0, ativo: true, maxMesas: Math.round(mesas), observacao: pegar("campoCodigoObservacao").value.trim().slice(0, 80), criadoEm: Nuvem.carimboServidor() };
    const validade = pegar("campoCodigoValidade").value;
    if (validade) {
      registro.validoAte = Nuvem.carimboDeMilissegundos(inicioDoDia(validade) + 86399000);
    }
    colecao("codigos").doc(codigo).get().then((existente) => {
      if (existente.exists) {
        throw { amigavel: true, message: "Já existe um código com esse nome." };
      }
      return colecao("codigos").doc(codigo).set(registro);
    }).then(() => carregar()).then(() => {
      pegar("campoCodigoNovo").value = "";
      pegar("campoCodigoObservacao").value = "";
      mensagem("mensagemCodigo", `Código criado: ${codigo}`, "ok");
    }, (erro) => mensagem("mensagemCodigo", erroEmTexto(erro), "erro"));
  }

  function alternarCodigo(codigo) {
    executar(() => colecao("codigos").doc(codigo.id).update({ ativo: codigo.ativo === false }), codigo.ativo === false ? "Código reativado." : "Código desativado.");
  }

  function excluirCodigo(codigo) {
    pedirDados("Excluir código", `O código ${codigo.id} deixa de existir. Quem já usou continua com o acesso.`, [], "Excluir").then((valores) => {
      if (valores) {
        executar(() => colecao("codigos").doc(codigo.id).delete(), "Código excluído.");
      }
    });
  }

  function salvarConfiguracao(evento) {
    evento.preventDefault();
    const planos = [1, 2].map((numero) => ({
      id: numero === 1 ? "diario" : "mensal",
      nome: pegar(`campoPlano${numero}Nome`).value.trim().slice(0, 30),
      horas: Math.round(Number(pegar(`campoPlano${numero}Horas`).value)),
      preco: Math.round(Number(pegar(`campoPlano${numero}Preco`).value) * 100) / 100,
      ativo: pegar(`campoPlano${numero}Ativo`).checked,
      descricao: pegar(`campoPlano${numero}Descricao`).value.trim().slice(0, 120)
    }));
    if (planos.some((plano) => !plano.nome || !(plano.horas > 0) || !(plano.preco >= 0))) {
      mensagem("mensagemConfiguracao", "Confira o nome, a duração e o preço dos dois planos.", "erro");
      return;
    }
    const chave = pegar("campoPixChave").value.trim();
    const novaConfiguracao = {
      planos,
      pixTipo: pegar("campoPixTipo").value,
      pixChave: chave,
      pixNome: pegar("campoPixNome").value.trim().slice(0, 25),
      pixCidade: pegar("campoPixCidade").value.trim().slice(0, 15),
      whatsapp: pegar("campoWhatsapp").value.replace(/\D/g, "").slice(0, 15),
      maxMesas: Math.round(Number(pegar("campoMaxMesas").value)) || padroes.maxMesas,
      atualizadoEm: Nuvem.carimboServidor()
    };
    if (!chave || !novaConfiguracao.pixNome) {
      mensagem("mensagemConfiguracao", "Preencha a chave Pix e o nome do favorecido.", "erro");
      return;
    }
    colecao("configuracao").doc("geral").set(novaConfiguracao).then(() => carregar()).then(() => mensagem("mensagemConfiguracao", "Configuração salva. Os clientes já veem os novos planos.", "ok"), (erro) => mensagem("mensagemConfiguracao", erroEmTexto(erro), "erro"));
  }

  function liberarMeuAcesso() {
    if (!usuario) {
      return;
    }
    const agora = Date.now();
    executar(() => colecao("acessos").doc(usuario.uid).set({ tipo: "mestra", plano: "", nome: "Administrador", codigo: "", maxMesas: 45, validaDe: Nuvem.carimboDeMilissegundos(agora - 60000), validaAte: Nuvem.carimboDeMilissegundos(agora + 30 * 86400000), atualizadoEm: Nuvem.carimboServidor() }), "Acesso mestre liberado por 30 dias para a sua conta. Entre no jogo com este mesmo e-mail.");
  }

  function mostrarAba(nome) {
    Array.prototype.forEach.call(document.querySelectorAll(".abas button"), (aba) => {
      aba.classList.toggle("ativa", aba.getAttribute("data-aba") === nome);
    });
    ["resumo", "pedidos", "acessos", "clientes", "codigos", "configuracao"].forEach((aba) => {
      pegar(`aba-${aba}`).hidden = aba !== nome;
    });
  }

  function mostrarEntrada(texto) {
    pegar("areaAdmin").hidden = true;
    pegar("areaEntrada").hidden = false;
    mensagem("mensagemEntrada", texto || "", texto ? "erro" : "");
  }

  function aoMudarUsuario(pessoa) {
    usuario = pessoa;
    if (!pessoa) {
      mostrarEntrada(avisoDeEntrada);
      return;
    }
    carregar().then(() => {
      pegar("areaEntrada").hidden = true;
      pegar("areaAdmin").hidden = false;
      pegar("quemEstaLogado").textContent = pessoa.email;
      mensagem("mensagemEntrada", "", "");
      preencherConfiguracao();
    }, (erro) => {
      const negado = erro && erro.code === "permission-denied";
      avisoDeEntrada = negado ? "Esta conta não é de administrador, ou as regras do Firestore ainda não foram publicadas." : erroEmTexto(erro);
      mostrarEntrada(avisoDeEntrada);
      Nuvem.sair().then(() => mostrarEntrada(avisoDeEntrada), () => null);
    });
  }

  function entrar(evento) {
    evento.preventDefault();
    avisoDeEntrada = "";
    mensagem("mensagemEntrada", "Aguarde…", "");
    Nuvem.entrar(pegar("campoAdminEmail").value.trim().toLowerCase(), pegar("campoAdminSenha").value).then(() => {
      pegar("campoAdminSenha").value = "";
    }, (erro) => mensagem("mensagemEntrada", erroEmTexto(erro), "erro"));
  }

  function iniciar() {
    pegar("formularioEntrada").addEventListener("submit", entrar);
    pegar("botaoAdminSair").addEventListener("click", () => Nuvem.sair());
    pegar("botaoAdminSairParaLogin").addEventListener("click", () => {
      Nuvem.sair().then(() => window.location.assign("/"), () => window.location.assign("/"));
    });
    pegar("botaoAtualizar").addEventListener("click", () => carregar().then(() => mensagem("mensagemAdmin", "Atualizado.", "ok"), (erro) => mensagem("mensagemAdmin", erroEmTexto(erro), "erro")));
    pegar("filtroPedidos").addEventListener("change", desenharPedidos);
    pegar("filtroAcessos").addEventListener("change", desenharAcessos);
    pegar("buscaClientes").addEventListener("input", desenharClientes);
    pegar("formularioCodigo").addEventListener("submit", criarCodigo);
    pegar("formularioConfiguracao").addEventListener("submit", salvarConfiguracao);
    pegar("botaoMeuAcesso").addEventListener("click", liberarMeuAcesso);
    pegar("formularioDialogo").addEventListener("submit", (evento) => {
      evento.preventDefault();
      fecharDialogo(lerDialogo());
    });
    pegar("botaoCancelarDialogo").addEventListener("click", () => fecharDialogo(null));
    Array.prototype.forEach.call(document.querySelectorAll(".abas button"), (aba) => {
      aba.addEventListener("click", () => mostrarAba(aba.getAttribute("data-aba")));
    });
    if (!Nuvem.configurado()) {
      mostrarEntrada("Firebase não configurado em js/config-firebase.js.");
      return;
    }
    Nuvem.aoMudarUsuario(aoMudarUsuario);
    mostrarEntrada("");
    Nuvem.iniciar().catch(() => mostrarEntrada("Não consegui carregar o Firebase. Confira a internet."));
  }

  iniciar();

  return { carregar };
})();
