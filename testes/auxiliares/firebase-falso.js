(function () {
  var CHAVE = "__bancoFalso";
  var ouvintesDeAuth = [];

  function ler() {
    try {
      return JSON.parse(localStorage.getItem(CHAVE)) || { docs: {}, contas: {}, sessao: null, contador: 0, recuperacoes: [], admin: "", emails: [] };
    } catch (erro) {
      return { docs: {}, contas: {}, sessao: null, contador: 0, recuperacoes: [], admin: "", emails: [] };
    }
  }

  function gravar(banco) {
    localStorage.setItem(CHAVE, JSON.stringify(banco));
  }

  function Timestamp(ms) {
    this._ms = ms;
  }
  Timestamp.prototype.toMillis = function () { return this._ms; };
  Timestamp.fromMillis = function (ms) { return new Timestamp(ms); };
  Timestamp.now = function () { return new Timestamp(Date.now()); };

  function serializar(valor) {
    if (valor instanceof Timestamp) { return { __ts: valor._ms }; }
    if (Array.isArray(valor)) { return valor.map(serializar); }
    if (valor && typeof valor === "object" && !valor.__sv) {
      var saida = {};
      Object.keys(valor).forEach(function (chave) { if (valor[chave] !== undefined) { saida[chave] = serializar(valor[chave]); } });
      return saida;
    }
    return valor;
  }

  function reviver(valor) {
    if (Array.isArray(valor)) { return valor.map(reviver); }
    if (valor && typeof valor === "object") {
      if (valor.__ts !== undefined) { return new Timestamp(valor.__ts); }
      var saida = {};
      Object.keys(valor).forEach(function (chave) { saida[chave] = reviver(valor[chave]); });
      return saida;
    }
    return valor;
  }

  function resolver(novo, antigo) {
    var saida = {};
    Object.keys(novo).forEach(function (chave) {
      var valor = novo[chave];
      if (valor && valor.__sv === "serverTimestamp") { saida[chave] = { __ts: Date.now() }; }
      else if (valor && valor.__sv === "increment") { saida[chave] = ((antigo && antigo[chave]) || 0) + valor.n; }
      else { saida[chave] = valor; }
    });
    return saida;
  }

  function negar() {
    var erro = new Error("permission-denied");
    erro.code = "permission-denied";
    return erro;
  }

  function usuarioAtual(banco) {
    if (!banco.sessao) { return null; }
    var email = Object.keys(banco.contas).filter(function (chave) { return banco.contas[chave].uid === banco.sessao; })[0];
    return { uid: banco.sessao, email: email };
  }

  function ehAdmin(banco) {
    var pessoa = usuarioAtual(banco);
    return Boolean(pessoa) && Boolean(banco.admin) && pessoa.email === banco.admin;
  }

  function podeEscrever(banco, colecao, id, dados) {
    if (ehAdmin(banco)) { return true; }
    var pessoa = usuarioAtual(banco);
    if (!pessoa) { return false; }
    if (colecao === "usuarios") { return id === pessoa.uid; }
    if (colecao === "pedidos") { return true; }
    if (colecao === "resgates") { return true; }
    if (colecao === "codigos") { return true; }
    if (colecao === "acessos") { return id === pessoa.uid && dados && dados.tipo === "promocional"; }
    return false;
  }

  function podeLerLista(banco, colecao, filtros) {
    if (ehAdmin(banco)) { return true; }
    if (colecao === "pedidos") { return filtros.some(function (f) { return f.campo === "uid"; }); }
    return false;
  }

  function podeLerDoc(banco, colecao, id) {
    if (ehAdmin(banco)) { return true; }
    var pessoa = usuarioAtual(banco);
    if (!pessoa) { return false; }
    if (colecao === "usuarios" || colecao === "acessos") { return id === pessoa.uid; }
    if (colecao === "resgates") { return false; }
    return true;
  }

  function instantaneo(id, dados) {
    return { id: id, exists: dados !== undefined, data: function () { return dados === undefined ? undefined : reviver(JSON.parse(JSON.stringify(dados))); } };
  }

  function Documento(colecao, id) {
    this.id = id;
    this._colecao = colecao;
  }
  Documento.prototype._chave = function () { return this._colecao + "/" + this.id; };
  Documento.prototype.get = function () {
    var banco = ler();
    var meu = this;
    if (!podeLerDoc(banco, this._colecao, this.id)) { return Promise.reject(negar()); }
    return Promise.resolve(instantaneo(this.id, banco.docs[meu._chave()]));
  };
  Documento.prototype.set = function (dados) {
    var banco = ler();
    if (!podeEscrever(banco, this._colecao, this.id, dados)) { return Promise.reject(negar()); }
    banco.docs[this._chave()] = serializar(resolver(serializar(dados), null));
    gravar(banco);
    return Promise.resolve();
  };
  Documento.prototype.update = function (campos) {
    var banco = ler();
    if (!podeEscrever(banco, this._colecao, this.id, campos)) { return Promise.reject(negar()); }
    var existente = banco.docs[this._chave()];
    if (!existente) { var erro = new Error("not-found"); erro.code = "not-found"; return Promise.reject(erro); }
    banco.docs[this._chave()] = Object.assign({}, existente, resolver(serializar(campos), existente));
    gravar(banco);
    return Promise.resolve();
  };
  Documento.prototype.delete = function () {
    var banco = ler();
    if (!ehAdmin(banco)) { return Promise.reject(negar()); }
    delete banco.docs[this._chave()];
    gravar(banco);
    return Promise.resolve();
  };

  function Consulta(colecao) {
    this._colecao = colecao;
    this._filtros = [];
    this._ordem = null;
    this._limite = 1000;
  }
  Consulta.prototype.where = function (campo, operador, valor) {
    var nova = Object.assign(new Consulta(this._colecao), this);
    nova._filtros = this._filtros.concat([{ campo: campo, valor: valor }]);
    return nova;
  };
  Consulta.prototype.orderBy = function (campo, direcao) {
    var nova = Object.assign(new Consulta(this._colecao), this);
    nova._ordem = { campo: campo, direcao: direcao || "asc" };
    return nova;
  };
  Consulta.prototype.limit = function (n) {
    var nova = Object.assign(new Consulta(this._colecao), this);
    nova._limite = n;
    return nova;
  };
  Consulta.prototype.get = function () {
    var banco = ler();
    var colecao = this._colecao;
    if (!podeLerLista(banco, colecao, this._filtros)) { return Promise.reject(negar()); }
    var filtros = this._filtros;
    var ordem = this._ordem;
    var lista = Object.keys(banco.docs).filter(function (chave) { return chave.indexOf(colecao + "/") === 0; }).map(function (chave) {
      return { id: chave.slice(colecao.length + 1), dados: banco.docs[chave] };
    }).filter(function (item) {
      return filtros.every(function (f) { return item.dados[f.campo] === f.valor; });
    });
    if (ordem) {
      lista.sort(function (a, b) {
        var x = a.dados[ordem.campo]; var y = b.dados[ordem.campo];
        x = x && x.__ts !== undefined ? x.__ts : x; y = y && y.__ts !== undefined ? y.__ts : y;
        return (x > y ? 1 : x < y ? -1 : 0) * (ordem.direcao === "desc" ? -1 : 1);
      });
    }
    lista = lista.slice(0, this._limite);
    var docs = lista.map(function (item) { return instantaneo(item.id, item.dados); });
    return Promise.resolve({ docs: docs, size: docs.length, empty: docs.length === 0, forEach: function (f) { docs.forEach(f); } });
  };

  function Colecao(nome) {
    Consulta.call(this, nome);
  }
  Colecao.prototype = Object.create(Consulta.prototype);
  Colecao.prototype.doc = function (id) { return new Documento(this._colecao, id); };
  Colecao.prototype.add = function (dados) {
    var banco = ler();
    banco.contador += 1;
    var id = "doc" + banco.contador;
    gravar(banco);
    var documento = new Documento(this._colecao, id);
    return documento.set(dados).then(function () { return documento; });
  };

  function Lote() {
    this._acoes = [];
  }
  Lote.prototype.set = function (doc, dados) { this._acoes.push(function () { return doc.set(dados); }); return this; };
  Lote.prototype.update = function (doc, dados) { this._acoes.push(function () { return doc.update(dados); }); return this; };
  Lote.prototype.delete = function (doc) { this._acoes.push(function () { return doc.delete(); }); return this; };
  Lote.prototype.commit = function () {
    return this._acoes.reduce(function (anterior, acao) { return anterior.then(acao); }, Promise.resolve());
  };

  var autenticacao = {
    get currentUser() {
      var pessoa = usuarioAtual(ler());
      return pessoa ? Object.assign({}, pessoa, { getIdToken: function () { return Promise.resolve("token-falso-" + pessoa.uid); } }) : null;
    },
    onAuthStateChanged: function (ouvinte) {
      ouvintesDeAuth.push(ouvinte);
      setTimeout(function () { ouvinte(usuarioAtual(ler())); }, 20);
    },
    createUserWithEmailAndPassword: function (email, senha) {
      var banco = ler();
      email = String(email).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { return Promise.reject({ code: "auth/invalid-email" }); }
      if (senha.length < 6) { return Promise.reject({ code: "auth/weak-password" }); }
      if (banco.contas[email]) { return Promise.reject({ code: "auth/email-already-in-use" }); }
      banco.contador += 1;
      banco.contas[email] = { uid: "u" + banco.contador, senha: senha };
      banco.sessao = banco.contas[email].uid;
      gravar(banco);
      avisar();
      return Promise.resolve({ user: { uid: banco.sessao, email: email } });
    },
    signInWithEmailAndPassword: function (email, senha) {
      var banco = ler();
      email = String(email).toLowerCase();
      if (!banco.contas[email] || banco.contas[email].senha !== senha) { return Promise.reject({ code: "auth/invalid-credential" }); }
      banco.sessao = banco.contas[email].uid;
      gravar(banco);
      avisar();
      return Promise.resolve({ user: { uid: banco.sessao, email: email } });
    },
    signOut: function () {
      var banco = ler();
      banco.sessao = null;
      gravar(banco);
      avisar();
      return Promise.resolve();
    },
    sendPasswordResetEmail: function (email) {
      var banco = ler();
      banco.recuperacoes.push(email);
      gravar(banco);
      return Promise.resolve();
    }
  };

  function avisar() {
    var pessoa = usuarioAtual(ler());
    ouvintesDeAuth.forEach(function (ouvinte) { setTimeout(function () { ouvinte(pessoa); }, 0); });
  }

  var instanciaBanco = {
    settings: function () {},
    collection: function (nome) { return new Colecao(nome); },
    batch: function () { return new Lote(); }
  };

  var firebase = {
    apps: [],
    initializeApp: function () { firebase.apps.push({}); return {}; },
    app: function () { return {}; },
    auth: function () { return autenticacao; },
    firestore: function () { return instanciaBanco; }
  };
  firebase.firestore.FieldValue = {
    serverTimestamp: function () { return { __sv: "serverTimestamp" }; },
    increment: function (n) { return { __sv: "increment", n: n }; }
  };
  firebase.firestore.Timestamp = Timestamp;
  window.firebase = firebase;
})();
