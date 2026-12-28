# Testes do Bingo Musical – Anos Dourados

## Como rodar
1. Instale o Node.js 20 ou mais novo.
2. Na pasta `testes/`: `npm install` (instala o Playwright e o axe-core) e depois `npx playwright install chromium`.
3. Rode tudo com `npm test`, ou um grupo só: `node executar.js 05` (acessibilidade), `node executar.js 07` (segurança) etc.

Os testes sobem um servidor local que aplica os mesmos cabeçalhos do `vercel.json`, então o jogo é testado com a política de segurança (CSP) ligada.

## Mapa: tipo de teste → arquivo
| Tipo | Arquivo | O que verifica |
|---|---|---|
| Unitário | `01-unitarios.test.js` | Placar, mesas, catálogo (50 músicas, só em português), regras de pontos, troféus, narrador, armazenamento |
| Integração e E2E | `02-integracao-e2e.test.js` | Partida real no navegador: acerto, erro −3, dica, ajuda +5 s (−2), bônus do cantor (+3 / −2 mostrando só o cantor certo), parar por aqui, recarregar e continuar, tema, certificado PDF |
| API / contratos | `03-api.test.js` | Respostas HTTP, tipos de arquivo, Range de áudio (206/416), pastas privadas não publicadas, cache offline completo, manifest, `vercel.json`, API pública dos módulos |
| Regressão | `04-regressao.test.js` | Bugs que já aconteceram: título da mesa cortado (7 tamanhos de tela), botões sobre o texto, bônus sem alternativas, guia estourando, cenas por época e tema, desfazer pontos |
| Aceitação (UAT) | `09-aceitacao.test.js` + `ROTEIRO-UAT.md` | Pedidos do dono do jogo, um por um (UAT-01 a UAT-13), mais roteiro para testar com pessoas |
| Carga | `08-desempenho.test.js` | 100 aparelhos abrindo o jogo ao mesmo tempo |
| Estresse | `08-desempenho.test.js` | Rampa de 100 a 400 clientes; 5 rodadas seguidas sem vazar memória |
| Escalabilidade | `08-desempenho.test.js` | 45 mesas, 20 mil lançamentos, peso da página (76 KB com gzip) |
| Segurança | `07-seguranca.test.js` | SAST (eval, innerHTML, segredos, links), DAST (CSP, XSS em nomes de mesa e músicas, dados corrompidos), PenTest (nenhuma requisição externa, CSP sem curingas) |
| Usabilidade | `06-usabilidade.test.js` | Área de toque de 44 px no celular, tamanho de letra no projetor, poucos botões por tela, caminho curto até a 1ª música, Voltar e Tela cheia |
| Aparelhos e navegadores | `10-dispositivos.test.js` | 12 aparelhos simulados (iPhone, Pixel, iPad, tablets, TVs de 720p e 1080p, projetor, monitor 4K): abre, joga uma rodada, sem rolagem lateral, nome da mesa visível. Firefox e Safari (WebKit) entram se estiverem instalados |
| Novidades da rodada 8 | `11-novidades.test.js` | A+/A−, tela cheia bloqueada, volume extra, teclas repetidas, karaokê, relatório final, guia, primeira tela |
| Rodada 9 | `12-rodada9.test.js` | Anos 90 (aparelho CD, fundos escuro e claro), "vou cantar" com 9 pontos, avisos da lista de músicas, busca, duplicar, embaralhar, baixar `musicas.js`, colar nomes das mesas e leitura da lista real `js/musicas.js` |
| Aviso da lista | `13-aviso-lista.test.js` | Aviso ao abrir a lista de músicas, caixa "Não me avise outra vez", volta ao recomeçar do zero, teclado, menu e celular |
| Áudios ausentes | `14-audios.test.js` | O jogo pula sozinho as músicas sem MP3, mantém a lista completa no editor e não encolhe no meio da partida |
| Acessibilidade | `05-acessibilidade.test.js` | Idioma, nomes dos botões, SVG decorativo, diálogos, foco por teclado, movimento reduzido, contraste WCAG AA nos temas escuro, claro e alto contraste |

## Observação sobre a lista de músicas
Os testes usam uma lista padrão própria (`testes/auxiliares/musicas-padrao.js`), assim eles não quebram quando você edita `js/musicas.js`. Só o teste "Lista real" lê o seu `js/musicas.js` e avisa se houver erro de digitação.

## Limites honestos
- **Carga e estresse** medem o servidor de teste local, não a Vercel. Na Vercel os arquivos saem de CDN, então o gargalo real é o Wi-Fi do salão; por isso a página pesa só 76 KB.
- **SAST/DAST/PenTest** são verificações próprias e leves. Elas não substituem ferramentas como Semgrep ou OWASP ZAP, mas o jogo não tem servidor, banco nem dependências, então a superfície de ataque é pequena.
- **Acessibilidade** usa checagens próprias. O ideal é somar o `axe-core` (já listado no `package.json`) e uma conferência humana.
- Nenhum teste automático substitui testar numa **Smart TV real**, numa **impressora real** e com **áudios reais**.
- Os MP3 não entram nos testes. A música em si (trecho certo, volume) só se confere ouvindo, no checklist "Preparar evento".

## Estrutura do projeto
```
index.html  sw.js  manifest.webmanifest  vercel.json  .vercelignore
css/     estilo.css  epocas.css
js/      configuracao, musicas, armazenamento, catalogo, ajustes, mesas, placar,
         reprodutor, narrador, trofeus, efeitos, confete, certificado, offline,
         tela, preparacao, jogo, principal
audios/  01.mp3 … 50.mp3 e desempate1–3.mp3 (você coloca)
icones/  testes/  legado/ (arquivos antigos, não usados)
```

| 15-limpeza.test.js | Versão do app, limpeza de caches antigos, botão Atualizar o jogo (5 testes) |
| 16-dicas.test.js | Dicas em níveis: automáticas, do autor, aviso de dica que entrega a resposta (8 testes) |
| 17-certificado.test.js | Certificado personalizado: padrões, salvar/restaurar, modelo, pódio (8 testes) |
| 18-certificado-modelos.test.js | Modelos, logo, troféus e pódio do certificado (9 testes) |
- Rodada 17: licenças (19-licenca, 20-painel-licencas).
- Rodada 18: conta Firebase, Pix, código promocional e /admin (testes/21-conta-nuvem).
