const Dicas = (() => {
  const artigos = ["o", "a", "os", "as", "um", "uma"];

  function semAcento(texto) {
    return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  }

  function palavrasDoTitulo(titulo) {
    return String(titulo || "").split(/\s+/).filter((palavra) => /[A-Za-zÀ-ÿ]/.test(palavra));
  }

  function contarLetras(titulo) {
    return (String(titulo || "").match(/[A-Za-zÀ-ÿ]/g) || []).length;
  }

  function primeiraInicial(palavras) {
    const indice = palavras.findIndex((palavra) => artigos.indexOf(semAcento(palavra).replace(/[^a-z]/g, "")) === -1);
    const escolhida = palavras[indice === -1 ? 0 : indice] || "";
    const letra = (escolhida.match(/[A-Za-zÀ-ÿ]/) || [""])[0].toUpperCase();
    return { letra, pulouArtigo: indice > 0 };
  }

  function textoDoTamanho(musica) {
    const palavras = palavrasDoTitulo(musica.titulo);
    const rotulo = palavras.length === 1 ? "palavra" : "palavras";
    return `O título tem ${palavras.length} ${rotulo} e ${contarLetras(musica.titulo)} letras`;
  }

  function textoDasIniciais(musica) {
    const titulo = primeiraInicial(palavrasDoTitulo(musica.titulo));
    const cantor = primeiraInicial(palavrasDoTitulo(musica.interprete));
    const complemento = titulo.pulouArtigo ? " (sem contar o artigo)" : "";
    return `O título começa com “${titulo.letra}”${complemento} • o cantor começa com “${cantor.letra}”`;
  }

  function niveis(musica) {
    const personalizadas = Array.isArray(musica.dicas) ? musica.dicas.filter((texto) => String(texto || "").trim()) : [];
    if (personalizadas.length) {
      return personalizadas.map((texto) => String(texto).trim());
    }
    const primeiro = `${musica.decada} • ${musica.categoria}`;
    if (musica.dica) {
      return [primeiro, musica.dica, textoDasIniciais(musica)];
    }
    return [primeiro, textoDoTamanho(musica), textoDasIniciais(musica)];
  }

  function textoAte(musica, nivel) {
    return niveis(musica).slice(0, nivel).join("\n");
  }

  function entregaResposta(musica) {
    const textos = [musica.dica].concat(Array.isArray(musica.dicas) ? musica.dicas : []).filter(Boolean).map(semAcento);
    const titulo = semAcento(musica.titulo).replace(/[^a-z0-9 ]/g, "").trim();
    const cantor = semAcento(musica.interprete).replace(/[^a-z0-9 ]/g, "").trim();
    return textos.some((texto) => {
      const limpo = texto.replace(/[^a-z0-9 ]/g, " ");
      return (titulo.length >= 4 && limpo.indexOf(titulo) !== -1) || (cantor.length >= 4 && limpo.indexOf(cantor) !== -1);
    });
  }

  return { niveis, textoAte, entregaResposta };
})();
