const Conta = (() => {
  const mensagensDeErro = {
    "auth/email-already-in-use": "Já existe uma conta com esse e-mail. Toque em Entrar.",
    "auth/invalid-email": "O e-mail parece estar errado. Confira e tente de novo.",
    "auth/weak-password": "Senha muito fraca. Use pelo menos 8 caracteres.",
    "auth/user-not-found": "E-mail ou senha incorretos.",
    "auth/wrong-password": "E-mail ou senha incorretos.",
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/invalid-login-credentials": "E-mail ou senha incorretos.",
    "auth/too-many-requests": "Muitas tentativas. Espere alguns minutos e tente de novo.",
    "auth/network-request-failed": "Sem internet. Conecte-se e tente de novo.",
    "auth/user-disabled": "Essa conta foi desativada. Fale com o administrador.",
    "permission-denied": "Sem permissão para essa ação. Entre de novo e tente outra vez.",
    unavailable: "Sem conexão com o servidor. Confira a internet.",
    sdk: "Não consegui carregar o sistema de contas. Confira a internet e tente de novo.",
    semConfiguracao: "O sistema de contas ainda não foi configurado neste jogo."
  };
  const estado = { usuario: null, perfil: null, acesso: null, configuracao: null, pedidos: [], administrador: false, carregando: false };
  const ouvintes = [];
  let promessaDeCarga = null;
  let cadastrando = false;
  let perfilPendente = null;

  function disponivel() {
    return Nuvem.disponivel();
  }

  function avisar() {
    ouvintes.forEach((ouvinte) => ouvinte(estado));
  }

  function aoMudar(ouvinte) {
    ouvintes.push(ouvinte);
  }

  function traduzirErro(erro) {
    const codigo = erro && (erro.code || erro.message) ? String(erro.code || erro.message) : "";
    return mensagensDeErro[codigo] || mensagensDeErro[codigo.replace(/^firestore\//, "")] || "Algo deu errado. Tente de novo em instantes.";
  }

  function guardarNoAparelho() {
    if (!estado.usuario) {
      Armazenamento.limpar(CONFIGURACAO.chaveConta);
      return;
    }
    Armazenamento.salvar(CONFIGURACAO.chaveConta, {
      uid: estado.usuario.uid,
      email: estado.usuario.email,
      nome: estado.perfil ? estado.perfil.nome : "",
      acesso: estado.acesso
    });
  }

  function aplicarAcesso() {
    const acesso = estado.acesso
      ? Object.assign({}, estado.acesso, { nome: estado.perfil && estado.perfil.nome ? estado.perfil.nome : estado.usuario ? estado.usuario.email : "" })
      : null;
    Licenca.definirAcessoDaConta(acesso);
  }

  function limparLocal() {
    estado.usuario = null;
    estado.perfil = null;
    estado.acesso = null;
    estado.administrador = false;
    estado.pedidos = [];
    guardarNoAparelho();
    aplicarAcesso();
    avisar();
  }

  function tolerar(promessa) {
    return promessa.then((valor) => ({ ok: true, valor }), (erro) => ({ ok: false, erro, valor: null }));
  }

  function carregarTudo() {
    if (promessaDeCarga) {
      return promessaDeCarga;
    }
    const usuario = Nuvem.usuarioAtual();
    if (!usuario) {
      return Promise.resolve();
    }
    estado.usuario = usuario;
    estado.carregando = true;
    avisar();
    promessaDeCarga = Promise.all([
      tolerar(Nuvem.lerPerfil(usuario.uid)),
      tolerar(Nuvem.lerAcesso(usuario.uid)),
      tolerar(Nuvem.lerConfiguracao()),
      tolerar(Nuvem.listarPedidos(usuario.uid)),
      tolerar(Nuvem.souAdministrador())
    ]).then((resultados) => {
      const perfil = resultados[0];
      const acesso = resultados[1];
      const configuracao = resultados[2];
      const pedidos = resultados[3];
      const administrador = resultados[4];
      if (perfil.ok) {
        estado.perfil = perfil.valor;
      }
      if (acesso.ok) {
        estado.acesso = acesso.valor;
      }
      if (configuracao.ok) {
        estado.configuracao = configuracao.valor;
      }
      if (pedidos.ok) {
        estado.pedidos = pedidos.valor;
      }
      if (administrador.ok && administrador.valor === true) {
        const agora = Date.now();
        estado.administrador = true;
        estado.acesso = { tipo: "mestra", plano: "", nome: "Administrador", codigo: "", maxMesas: 45, validaDe: agora - 60000, validaAte: agora + 30 * 86400000 };
      }
      estado.carregando = false;
      promessaDeCarga = null;
      guardarNoAparelho();
      aplicarAcesso();
      avisar();
      if (perfil.ok && !perfil.valor && perfilPendente) {
        const pendente = perfilPendente;
        perfilPendente = null;
        return Nuvem.salvarPerfil(usuario.uid, perfilParaGravar(pendente), true).then(() => {
          estado.perfil = pendente;
          guardarNoAparelho();
          avisar();
        }, () => null);
      }
      return null;
    });
    return promessaDeCarga;
  }

  function aoMudarUsuarioDaNuvem(usuario) {
    if (cadastrando) {
      return;
    }
    if (usuario) {
      carregarTudo();
    } else if (estado.usuario) {
      limparLocal();
    }
  }

  function iniciar() {
    if (!disponivel()) {
      return;
    }
    Nuvem.aoMudarUsuario(aoMudarUsuarioDaNuvem);
    const guardado = Armazenamento.carregar(CONFIGURACAO.chaveConta);
    if (guardado && typeof guardado.uid === "string") {
      estado.usuario = { uid: guardado.uid, email: guardado.email || "" };
      estado.perfil = guardado.nome ? { nome: guardado.nome } : null;
      estado.acesso = guardado.acesso && typeof guardado.acesso === "object" ? guardado.acesso : null;
      aplicarAcesso();
      if (typeof navigator === "undefined" || navigator.onLine !== false) {
        setTimeout(() => Nuvem.iniciar().catch(() => null), 1200);
      }
    }
  }

  function somenteDigitos(texto) {
    return String(texto || "").replace(/\D/g, "");
  }

  function validarCadastro(dados) {
    if (String(dados.nome || "").trim().length < 3) {
      return "Escreva o seu nome completo.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(dados.email || "").trim())) {
      return "Escreva um e-mail válido.";
    }
    const telefone = somenteDigitos(dados.telefone);
    if (telefone.length < 10 || telefone.length > 13) {
      return "Escreva o telefone com DDD, de preferência o WhatsApp.";
    }
    if (String(dados.senha || "").length < 8) {
      return "A senha precisa ter pelo menos 8 caracteres.";
    }
    if (dados.senha !== dados.confirmacao) {
      return "A confirmação da senha não confere.";
    }
    if (!dados.termos) {
      return "Marque a caixa dizendo que leu e aceita os termos de uso e a política de privacidade.";
    }
    return "";
  }

  function cadastrar(dados) {
    const problema = validarCadastro(dados);
    if (problema) {
      return Promise.reject({ message: problema, amigavel: true });
    }
    const email = String(dados.email).trim().toLowerCase();
    const perfil = {
      nome: String(dados.nome).trim().slice(0, 80),
      email,
      telefone: somenteDigitos(dados.telefone).slice(0, 15),
      entidade: String(dados.entidade || "").trim().slice(0, 80),
      termosVersao: CONFIGURACAO.versaoDosTermos
    };
    cadastrando = true;
    return Nuvem.cadastrar(email, dados.senha)
      .then((usuario) => {
        estado.usuario = usuario;
        estado.perfil = perfil;
        perfilPendente = perfil;
        return Nuvem.salvarPerfil(usuario.uid, perfilParaGravar(perfil), true).then(() => {
          perfilPendente = null;
        }, () => null);
      })
      .then(() => {
        Licenca.aceitarTermos();
        cadastrando = false;
        return carregarTudo();
      })
      .catch((erro) => {
        cadastrando = false;
        throw erro;
      });
  }

  function perfilParaGravar(perfil) {
    return {
      nome: perfil.nome,
      email: perfil.email,
      telefone: perfil.telefone,
      entidade: perfil.entidade,
      termosVersao: perfil.termosVersao,
      termosAceitoEm: Nuvem.carimboServidor()
    };
  }

  function entrar(email, senha) {
    const limpo = String(email || "").trim().toLowerCase();
    if (!limpo || !senha) {
      return Promise.reject({ message: "Escreva o e-mail e a senha.", amigavel: true });
    }
    cadastrando = true;
    return Nuvem.entrar(limpo, senha)
      .then(() => {
        cadastrando = false;
        return carregarTudo();
      })
      .catch((erro) => {
        cadastrando = false;
        throw erro;
      });
  }

  function sair() {
    return Nuvem.sair().then(limparLocal, () => limparLocal());
  }

  function recuperarSenha(email) {
    const limpo = String(email || "").trim().toLowerCase();
    if (!limpo) {
      return Promise.reject({ message: "Escreva o seu e-mail.", amigavel: true });
    }
    return Nuvem.redefinirSenha(limpo);
  }

  function configuracao() {
    return estado.configuracao || {};
  }

  function planos() {
    const lista = Array.isArray(configuracao().planos) ? configuracao().planos : [];
    return lista
      .filter((plano) => plano && typeof plano.id === "string" && plano.ativo !== false && Number(plano.preco) >= 0)
      .map((plano) => ({ id: plano.id, nome: String(plano.nome || plano.id), horas: Number(plano.horas) || 24, preco: Number(plano.preco), descricao: String(plano.descricao || "") }));
  }

  function acessoValido() {
    const agora = Date.now();
    return Boolean(estado.acesso) && Number.isFinite(estado.acesso.validaAte) && estado.acesso.validaAte >= agora && (!Number.isFinite(estado.acesso.validaDe) || estado.acesso.validaDe <= agora);
  }

  function gerarReferencia() {
    const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(6);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    let referencia = "BM";
    bytes.forEach((byte) => {
      referencia += alfabeto.charAt(byte % alfabeto.length);
    });
    return referencia;
  }

  function validarDataDeInicio(texto) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
      return "Escolha o dia em que vai usar o jogo.";
    }
    const hoje = Licenca.hojeEmTexto();
    if (texto < hoje) {
      return "O dia de uso não pode estar no passado.";
    }
    const limite = Licenca.hojeEmTexto(new Date(Date.now() + 400 * 86400000));
    if (texto > limite) {
      return "Escolha uma data dentro dos próximos 12 meses.";
    }
    return "";
  }

  function criarPedido(idDoPlano, dataDeInicio) {
    const plano = planos().filter((item) => item.id === idDoPlano)[0];
    if (!plano || !estado.usuario) {
      return Promise.reject({ message: "Plano indisponível. Atualize a tela e tente de novo.", amigavel: true });
    }
    const problema = validarDataDeInicio(dataDeInicio);
    if (problema) {
      return Promise.reject({ message: problema, amigavel: true });
    }
    const existente = estado.pedidos.filter((pedido) => pedido.status !== "pago" && pedido.status !== "recusado" && pedido.status !== "cancelado" && pedido.planoId === plano.id && pedido.dataInicio === dataDeInicio && pedido.valor === plano.preco)[0];
    if (existente) {
      return Promise.resolve(existente);
    }
    const dados = {
      uid: estado.usuario.uid,
      email: estado.usuario.email,
      nome: estado.perfil && estado.perfil.nome ? estado.perfil.nome : estado.usuario.email,
      telefone: estado.perfil && estado.perfil.telefone ? estado.perfil.telefone : "",
      planoId: plano.id,
      planoNome: plano.nome,
      valor: plano.preco,
      dataInicio: dataDeInicio,
      referencia: gerarReferencia()
    };
    return Nuvem.criarPedido(dados).then((id) => {
      Nuvem.notificar("pedido", id);
      const pedido = Object.assign({}, dados, { id, status: "aguardando", criadoEm: Date.now() });
      estado.pedidos = [pedido].concat(estado.pedidos);
      avisar();
      return pedido;
    });
  }

  function pedirCodigo() {
    if (!estado.usuario) {
      return Promise.reject({ message: "Entre na sua conta para pedir um código.", amigavel: true });
    }
    const existente = estado.pedidos.filter((pedido) => pedido.planoId === "codigo" && pedido.status === "aguardando")[0];
    if (existente) {
      return Promise.resolve(existente);
    }
    const dados = {
      uid: estado.usuario.uid,
      email: estado.usuario.email,
      nome: estado.perfil && estado.perfil.nome ? estado.perfil.nome : estado.usuario.email,
      telefone: estado.perfil && estado.perfil.telefone ? estado.perfil.telefone : "",
      planoId: "codigo",
      planoNome: "Pedido de código",
      valor: 0,
      dataInicio: Licenca.hojeEmTexto(),
      referencia: gerarReferencia()
    };
    return Nuvem.criarPedido(dados).then((id) => {
      Nuvem.notificar("pedido", id);
      const pedido = Object.assign({}, dados, { id, status: "aguardando", criadoEm: Date.now() });
      estado.pedidos = [pedido].concat(estado.pedidos);
      avisar();
      return pedido;
    });
  }

  function mudarStatusDoPedido(id, status) {
    const campos = status === "informado" ? { status, informadoEm: Nuvem.carimboServidor() } : { status };
    return Nuvem.atualizarPedido(id, campos).then(() => {
      estado.pedidos = estado.pedidos.map((pedido) => (pedido.id === id ? Object.assign({}, pedido, { status }) : pedido));
      avisar();
    });
  }

  function informarPagamento(id) {
    return mudarStatusDoPedido(id, "informado");
  }

  function cancelarPedido(id) {
    return mudarStatusDoPedido(id, "cancelado");
  }

  function dadosDoPix(pedido) {
    const dados = configuracao();
    if (!dados.pixChave) {
      return null;
    }
    return {
      chave: dados.pixChave,
      tipo: dados.pixTipo || "telefone",
      nome: dados.pixNome,
      cidade: dados.pixCidade,
      valor: pedido.valor,
      referencia: pedido.referencia,
      payload: Pix.gerarPayload({ chave: dados.pixChave, tipo: dados.pixTipo || "telefone", nome: dados.pixNome, cidade: dados.pixCidade, valor: pedido.valor, referencia: pedido.referencia })
    };
  }

  function enderecoDoWhatsApp(texto) {
    let numero = somenteDigitos(configuracao().whatsapp);
    if (!numero) {
      return "";
    }
    if (numero.length <= 11) {
      numero = `55${numero}`;
    }
    return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  }

  function mensagemDePedidoDeCodigo() {
    const nome = estado.perfil && estado.perfil.nome ? estado.perfil.nome : "";
    return `Olá! Sou ${nome} (${estado.usuario ? estado.usuario.email : ""}). Gostaria de um código promocional para usar o Bingo Musical.`;
  }

  function normalizarCodigo(texto) {
    return String(texto || "").toUpperCase().replace(/\s+/g, "");
  }

  function resgatarCodigo(texto) {
    const codigo = normalizarCodigo(texto);
    if (!/^[A-Z0-9-]{4,40}$/.test(codigo)) {
      return Promise.reject({ message: "Esse código não parece válido. Use só letras, números e traço.", amigavel: true });
    }
    if (!estado.usuario) {
      return Promise.reject({ message: "Entre na sua conta para usar o código.", amigavel: true });
    }
    if (acessoValido()) {
      return Promise.reject({ message: "Você já tem um acesso ativo. Use o código quando ele terminar.", amigavel: true });
    }
    return Nuvem.lerCodigo(codigo)
      .then((dados) => {
        if (!dados) {
          throw { message: "Código não encontrado. Confira como foi escrito.", amigavel: true };
        }
        if (dados.ativo === false) {
          throw { message: "Esse código foi desativado pelo administrador.", amigavel: true };
        }
        if (Number(dados.usos) >= Number(dados.usosMax)) {
          throw { message: "Esse código já foi usado o máximo de vezes.", amigavel: true };
        }
        if (dados.validoAte && dados.validoAte < Date.now()) {
          throw { message: "Esse código venceu.", amigavel: true };
        }
        const horas = Number(dados.horas);
        if (!Number.isFinite(horas) || horas <= 0) {
          throw { message: "Esse código está incompleto. Fale com o administrador.", amigavel: true };
        }
        const agora = Date.now();
        const nome = estado.perfil && estado.perfil.nome ? estado.perfil.nome : estado.usuario.email;
        return Nuvem.resgatarCodigo(codigo, estado.usuario.uid, { nome, maxMesas: Number(dados.maxMesas) || 0, validaDe: agora, validaAte: agora + horas * 3600000 }).then(() => ({ horas }));
      })
      .then((resultado) => carregarTudo().then(() => resultado))
      .catch((erro) => {
        if (erro && erro.amigavel) {
          throw erro;
        }
        if (erro && erro.code === "permission-denied") {
          throw { message: "Não foi possível usar o código. Ele pode já ter sido usado, ter vencido, ou a data e hora do aparelho estão erradas.", amigavel: true };
        }
        throw erro;
      });
  }

  function obterEstado() {
    return estado;
  }

  return { disponivel, iniciar, aoMudar, obterEstado, traduzirErro, cadastrar, entrar, sair, recuperarSenha, carregarTudo, planos, configuracao, acessoValido, criarPedido, pedirCodigo, informarPagamento, cancelarPedido, dadosDoPix, enderecoDoWhatsApp, mensagemDePedidoDeCodigo, resgatarCodigo, validarCadastro, validarDataDeInicio, normalizarCodigo };
})();
