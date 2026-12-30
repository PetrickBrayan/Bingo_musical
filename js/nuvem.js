const Nuvem = (() => {
  const arquivosDoSdk = ["firebase-app-compat.js", "firebase-auth-compat.js", "firebase-firestore-compat.js"];
  const base = document.currentScript && document.currentScript.src ? document.currentScript.src.replace(/nuvem\.js[^/]*$/, "") : "js/";
  const ouvintes = [];
  let promessaSdk = null;
  let promessaInicio = null;
  let banco = null;
  let autenticacao = null;
  let usuario = null;

  function configurado() {
    return typeof CONFIG_FIREBASE === "object" && CONFIG_FIREBASE !== null && typeof CONFIG_FIREBASE.apiKey === "string" && CONFIG_FIREBASE.apiKey.length > 0 && typeof CONFIG_FIREBASE.projectId === "string" && CONFIG_FIREBASE.projectId.length > 0;
  }

  function disponivel() {
    return configurado() && CONFIG_FIREBASE.controle === true;
  }

  function carregarScript(arquivo) {
    return new Promise((resolver, rejeitar) => {
      const elemento = document.createElement("script");
      elemento.src = `${base}vendor/${arquivo}`;
      elemento.onload = resolver;
      elemento.onerror = () => rejeitar(new Error("sdk"));
      document.head.appendChild(elemento);
    });
  }

  function carregarSdk() {
    if (!promessaSdk) {
      promessaSdk = arquivosDoSdk.reduce((anterior, arquivo) => anterior.then(() => carregarScript(arquivo)), Promise.resolve());
      promessaSdk.catch(() => {
        promessaSdk = null;
      });
    }
    return promessaSdk;
  }

  function iniciar() {
    if (!configurado()) {
      return Promise.reject(new Error("semConfiguracao"));
    }
    if (!promessaInicio) {
      promessaInicio = carregarSdk().then(() => {
        const aplicativo = firebase.apps.length ? firebase.app() : firebase.initializeApp({
          apiKey: CONFIG_FIREBASE.apiKey,
          authDomain: CONFIG_FIREBASE.authDomain,
          projectId: CONFIG_FIREBASE.projectId,
          appId: CONFIG_FIREBASE.appId
        });
        autenticacao = firebase.auth(aplicativo);
        banco = firebase.firestore(aplicativo);
        try {
          banco.settings({ experimentalAutoDetectLongPolling: true, ignoreUndefinedProperties: true });
        } catch (erro) {
          banco = firebase.firestore(aplicativo);
        }
        return new Promise((resolver) => {
          let primeira = true;
          autenticacao.onAuthStateChanged((pessoa) => {
            usuario = pessoa ? { uid: pessoa.uid, email: pessoa.email || "" } : null;
            if (primeira) {
              primeira = false;
              resolver();
            }
            ouvintes.forEach((ouvinte) => ouvinte(usuario));
          });
        });
      });
      promessaInicio.catch(() => {
        promessaInicio = null;
      });
    }
    return promessaInicio;
  }

  function aoMudarUsuario(ouvinte) {
    ouvintes.push(ouvinte);
  }

  function usuarioAtual() {
    return usuario;
  }

  function banco_() {
    return banco;
  }

  function carimboServidor() {
    return firebase.firestore.FieldValue.serverTimestamp();
  }

  function carimboDeMilissegundos(valor) {
    return firebase.firestore.Timestamp.fromMillis(valor);
  }

  function emMilissegundos(valor) {
    if (valor && typeof valor.toMillis === "function") {
      return valor.toMillis();
    }
    return typeof valor === "number" ? valor : null;
  }

  function cadastrar(email, senha) {
    return iniciar().then(() => autenticacao.createUserWithEmailAndPassword(email, senha)).then((credencial) => ({ uid: credencial.user.uid, email: credencial.user.email || email }));
  }

  function entrar(email, senha) {
    return iniciar().then(() => autenticacao.signInWithEmailAndPassword(email, senha)).then((credencial) => ({ uid: credencial.user.uid, email: credencial.user.email || email }));
  }

  function sair() {
    return iniciar().then(() => autenticacao.signOut());
  }

  function redefinirSenha(email) {
    return iniciar().then(() => autenticacao.sendPasswordResetEmail(email));
  }

  function colecao(nome) {
    return banco.collection(nome);
  }

  function dadosDoDocumento(documento) {
    return documento.exists ? documento.data() : null;
  }

  function lerPerfil(uid) {
    return iniciar().then(() => colecao("usuarios").doc(uid).get()).then(dadosDoDocumento);
  }

  function salvarPerfil(uid, dados, novo) {
    const campos = Object.assign({}, dados);
    if (novo) {
      campos.criadoEm = carimboServidor();
    }
    return iniciar().then(() => (novo ? colecao("usuarios").doc(uid).set(campos) : colecao("usuarios").doc(uid).update(campos)));
  }

  function lerAcesso(uid) {
    return iniciar().then(() => colecao("acessos").doc(uid).get()).then((documento) => {
      const dados = dadosDoDocumento(documento);
      if (!dados) {
        return null;
      }
      return {
        tipo: dados.tipo || "",
        plano: dados.plano || "",
        nome: dados.nome || "",
        codigo: dados.codigo || "",
        maxMesas: Number(dados.maxMesas) || 0,
        validaDe: emMilissegundos(dados.validaDe),
        validaAte: emMilissegundos(dados.validaAte)
      };
    });
  }

  function lerConfiguracao() {
    return iniciar().then(() => colecao("configuracao").doc("geral").get()).then(dadosDoDocumento);
  }

  function criarPedido(dados) {
    return iniciar().then(() => colecao("pedidos").add(Object.assign({}, dados, { status: "aguardando", criadoEm: carimboServidor() }))).then((referencia) => referencia.id);
  }

  function listarPedidos(uid) {
    return iniciar().then(() => colecao("pedidos").where("uid", "==", uid).limit(30).get()).then((resultado) => {
      const lista = [];
      resultado.forEach((documento) => {
        const dados = documento.data();
        lista.push(Object.assign({}, dados, { id: documento.id, criadoEm: emMilissegundos(dados.criadoEm) || 0, validaAte: emMilissegundos(dados.validaAte) }));
      });
      return lista.sort((a, b) => b.criadoEm - a.criadoEm);
    });
  }

  function souAdministrador() {
    return iniciar().then(() => colecao("pedidos").limit(1).get()).then(() => true, () => false);
  }

  function notificar(tipo, id) {
    return iniciar().then(() => (autenticacao.currentUser ? autenticacao.currentUser.getIdToken() : null)).then((token) => {
      if (!token || typeof fetch !== "function") {
        return false;
      }
      return fetch("/api/notificar", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ tipo, id })
      }).then((resposta) => resposta.ok);
    }).catch(() => false);
  }

  function atualizarPedido(id, campos) {
    return iniciar().then(() => colecao("pedidos").doc(id).update(campos));
  }

  function lerCodigo(codigo) {
    return iniciar().then(() => colecao("codigos").doc(codigo).get()).then((documento) => {
      const dados = dadosDoDocumento(documento);
      return dados ? Object.assign({}, dados, { validoAte: emMilissegundos(dados.validoAte) }) : null;
    });
  }

  function resgatarCodigo(codigo, uid, acesso) {
    return iniciar().then(() => {
      const lote = banco.batch();
      lote.update(colecao("codigos").doc(codigo), { usos: firebase.firestore.FieldValue.increment(1), ultimoUsoEm: carimboServidor() });
      lote.set(colecao("acessos").doc(uid), {
        tipo: "promocional",
        plano: "",
        nome: acesso.nome,
        codigo,
        maxMesas: acesso.maxMesas,
        validaDe: carimboDeMilissegundos(acesso.validaDe),
        validaAte: carimboDeMilissegundos(acesso.validaAte),
        atualizadoEm: carimboServidor()
      });
      lote.set(colecao("resgates").doc(`${uid}_${codigo}`), { uid, codigo, criadoEm: carimboServidor() });
      return lote.commit();
    });
  }

  return { configurado, disponivel, iniciar, aoMudarUsuario, usuarioAtual, banco: banco_, carimboServidor, carimboDeMilissegundos, emMilissegundos, cadastrar, entrar, sair, redefinirSenha, lerPerfil, salvarPerfil, lerAcesso, lerConfiguracao, criarPedido, listarPedidos, souAdministrador, notificar, atualizarPedido, lerCodigo, resgatarCodigo };
})();
