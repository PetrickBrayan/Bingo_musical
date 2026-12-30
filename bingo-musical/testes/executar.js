const { spawnSync } = require("child_process");
const path = require("path");

const grupos = [
  ["Unitários", "01-unitarios.test.js"],
  ["Integração e Ponta a Ponta (E2E)", "02-integracao-e2e.test.js"],
  ["API e contratos", "03-api.test.js"],
  ["Regressão", "04-regressao.test.js"],
  ["Acessibilidade", "05-acessibilidade.test.js"],
  ["Usabilidade", "06-usabilidade.test.js"],
  ["Segurança (SAST/DAST/PenTest)", "07-seguranca.test.js"],
  ["Carga, Estresse e Escalabilidade", "08-desempenho.test.js"],
  ["Aceitação do Usuário (UAT)", "09-aceitacao.test.js"],
  ["Aparelhos e navegadores", "10-dispositivos.test.js"],
  ["Novidades (rodada 8)", "11-novidades.test.js"],
  ["Rodada 9 (Anos 90, preparação, cantar)", "12-rodada9.test.js"],
  ["Aviso da lista de músicas", "13-aviso-lista.test.js"],
  ["Áudios ausentes (pula sozinho)", "14-audios.test.js"],
  ["Limpeza de versões antigas", "15-limpeza.test.js"],
  ["Dicas em níveis", "16-dicas.test.js"],
  ["Certificado personalizado", "17-certificado.test.js"],
  ["Certificado: modelos, logo, troféus e pódio", "18-certificado-modelos.test.js"],
  ["Licença do jogo", "19-licenca.test.js"],
  ["Painel de licenças", "20-painel-licencas.test.js"],
  ["Conta, Pix, admin e código promocional", "21-conta-nuvem.test.js"]
];

const filtro = process.argv[2];
let falhas = 0;
const resumo = [];

grupos.filter(([, arquivo]) => !filtro || arquivo.startsWith(filtro)).forEach(([nome, arquivo]) => {
  const inicio = Date.now();
  const resultado = spawnSync(process.execPath, ["--test", "--test-timeout=90000", "--test-reporter=tap", path.join(__dirname, arquivo)], { encoding: "utf8" });
  const saida = resultado.stdout + resultado.stderr;
  const passou = (/^# pass (\d+)/m.exec(saida) || [0, 0])[1];
  const falhou = (/^# fail (\d+)/m.exec(saida) || [0, 0])[1];
  falhas += Number(falhou) + (resultado.status !== 0 && Number(falhou) === 0 ? 1 : 0);
  resumo.push(`${Number(falhou) === 0 && resultado.status === 0 ? "OK   " : "FALHA"}  ${nome.padEnd(36)} ${passou} passaram, ${falhou} falharam (${((Date.now() - inicio) / 1000).toFixed(1)} s)`);
  if (resultado.status !== 0) {
    console.log(saida.split("\n").filter((l) => /^not ok|^\s+(error|message|expected|actual)/.test(l)).join("\n"));
  }
});

console.log("\n" + resumo.join("\n"));
process.exit(falhas ? 1 : 0);
