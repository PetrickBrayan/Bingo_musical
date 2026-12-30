# Bingo Musical - Anos Dourados

Site estático (HTML, CSS e JavaScript puros). Sem instalação e sem build. Funciona no notebook com projetor, no celular e na Smart TV (Chrome).

## Como usar
1. Coloque os trechos em `audios/` com os nomes `01.mp3`, `02.mp3`... (cada música aponta para seu arquivo em `js/musicas.js`).
2. Abra `index.html` (ou publique a pasta no Vercel e acesse o link na TV ou no celular).
3. Na abertura escolha quantas mesas e como responder.
4. O jogo abre numa tela de boas-vindas com **Como jogar**, **Comandos** (escolha computador, Smart TV ou celular/tablet) e **Pular já para o jogo**.
5. Na abertura, **Começar** sempre inicia da primeira música. Se houver jogo salvo, aparece também **Continuar de onde parou**.
6. O botão **Tela cheia** fica sempre no canto e entra e sai da tela cheia. Os botões da barra ficam sempre visíveis; para escondê-los quando parados, use o Menu ou a tecla `B`.
7. **Voltar** (tecla `ESC`) existe em todas as telas e sem perder pontos. Para a mesa que desiste ou erra, use `X`.
8. Repetir o trecho várias vezes na mesma música muda a frase a cada vez.

## Rodada
Ouvir → plaquinha → mesa respondendo → resultado com comemoração ou provocação → prepara a próxima.

## Pontos
- Acertou: valor da música (`pontos` em `js/musicas.js`).
- Errou ou desistiu: perde 3 pontos e fica fora da música.
- Ajuda de +5 segundos (`A`): desconta 2 pontos do valor da música, uma vez por música. O cabeçalho mostra o valor atualizado.
- Desafio do microfone (`5` ou `C` na vez da mesa): cantam o refrão. "Mandou bem" dá 9 pontos fixos. "Não rolou" não tira pontos, mas a mesa fica fora da música.
- Para mudar a parte a cantar de uma música, acrescente `parteParaCantar: "o começo"` nela em `js/musicas.js`.

## Celular
Toque nas mesas e nas respostas. Os botões grandes embaixo (Voltar, principal e Menu) fazem o resto.

## Smart TV (controle remoto)
OK avança, ← volta, ↑ ou ↓ abre o menu, números escolhem a mesa e a resposta. Teclas coloridas: vermelho para parar, verde dica, amarelo ajuda, azul placar. Voltar do controle fecha telas.

## Onde mudar
- `js/musicas.js`: ordem, títulos, `duracaoSegundos`, `pontos`, `dica`, `alternativasErradas`, `parteParaCantar`.
- `js/configuracao.js`: penalidades, segundos da ajuda, fração do microfone, tempo do microfone.
- `js/narrador.js`: todas as frases e provocações.
- `css/estilo.css`: cores e tamanhos (a unidade `--u` escala tudo conforme a tela).

## Ordem de leitura
`index.html` → `css/estilo.css` → `configuracao` → `musicas` → `armazenamento` → `ajustes` → `placar` → `reprodutor` → `narrador` → `efeitos` → `confete` → `tela` → `jogo` → `principal`.

## Novidades desta versão

**Competição**
- Nome e cor de cada mesa: Preparar evento → Nomes das mesas (ou "Sugerir nomes divertidos").
- Coringa (tecla K ou botão na tela de resposta): 1 por mesa por jogo. Dobra o ganho e também a perda.
- Músicas especiais ("Vale o dobro" e "Relâmpago", trecho curto de 7 s) marcadas na lista, com aviso animado. Hoje são a 8 (relâmpago) e a 13 (dobro): troque no editor.
- Bônus do cantor: após acertar o título, uma segunda pergunta de múltipla escolha vale +3 (ESC pula).
- Troféus no final: Ouvido de Ouro, Coragem, Virada do Jogo e Azarão.
- Desempate de morte súbita: botão "Desempate!" quando há empate na ponta. Usa as músicas `audios/desempate1.mp3`, `desempate2.mp3` e `desempate3.mp3` (títulos de exemplo em `js/musicas.js`, em `MUSICAS_DESEMPATE`; troque pelos seus).

**Usabilidade**
- Offline: abra o jogo uma vez pelo endereço da internet (Vercel), vá em Preparar evento → Usar sem internet para guardar os áudios. No Chrome também dá para instalar como aplicativo. Não funciona abrindo o arquivo direto do computador (file://), mas lá ele já funciona sem internet.
- Preparar evento (tecla T ou botão na abertura): nomes, editor de músicas e checklist. O checklist testa som, tela cheia e cada MP3, com aviso vermelho se faltar algum.
- Editor de músicas: ordem, pontos, trecho, dica, parte a cantar, especial e arquivo. Salvar apaga um jogo salvo.
- A− / A+ e alto contraste no canto superior direito.

**Visual**
- Pódio animado, certificado imprimível (botão "Certificado" no final), placar discreto com as 3 primeiras mesas (desligável no menu), temas por década, contagem dramática nos últimos 5 s e animação de entrada por música.
- Intervalo com classificação e "voltamos já": tecla I ou menu.
- A tela cheia agora fica junto às ferramentas no topo e não cobre mais o "Música X de Y".

## Novidades da rodada 5

- Lista com **26 músicas** (arquivos `01.mp3` a `26.mp3`, o número é a posição na lista). A música 7 agora é "Whisky a Go-Go" (Roberto Carlos). Entraram: Estúpido Cupido, Gita, Banho de Lua, Borbulhas de Amor, O Que É, O Que É? e Espumas ao Vento. Confira anos, cantores e categorias no editor de músicas.
- Microfone: ao escolher cantar, o trecho **toca de novo** e, quando termina, começam os 15 segundos para a mesa cantar. ENTER pula o trecho.
- Visual por época, com ícone no canto do disco: 🎶 jukebox (anos 50), 📻 rádio de madeira com ponteiro de sintonia (anos 60), 💿 vinil com braço de toca-discos (anos 70) e 📺 TV com barras de cor (anos 80). Cada época tem sua animação de entrada.
- Guia refeito com 13 páginas e painéis de comandos completos (teclado, TV e celular).

## Novidades da rodada 6
- 50 músicas (`01.mp3` a `50.mp3`) mais `desempate1.mp3` a `desempate3.mp3` na pasta `audios/`. Mais músicas dançantes e mais especiais: relâmpago, valor em dobro e "desafio do nada" (sorteia triplo, sem castigo, dança ou silêncio).
- Planos de fundo detalhados de cada década (50, 60, 70, 80), diferentes nos temas escuro e claro, também durante a música. Tecla `O` troca o tema.
- Aparelhos de cada época mais realistas (rádio, vitrola, toca-discos, TV colorida).
- Errar o cantor no bônus tira 2 pontos e mostra só o nome do cantor certo.
- Certificado do campeão detalhado, com data e hora, selo e marca d'água: imprimir, baixar em PDF ou baixar como imagem.
- Atenção: se você já salvou uma lista pelo editor de músicas, ela substitui a lista padrão. Use "Restaurar padrão" no editor para carregar as 50 novas.
- Anos, cantores e categorias das músicas novas devem ser conferidos no editor.

## Ajuste: só músicas em português
- As 9 músicas em outra língua foram trocadas por músicas brasileiras dos anos 50 a 80 (mesmas posições e mesmos especiais). Se você tem uma lista salva no editor, use "Restaurar padrão".

## Organização e testes (rodada 7)
- Arquivos antigos e não usados foram para `legado/` (nada foi apagado).
- `vercel.json` adiciona cabeçalhos de segurança; `.vercelignore` impede publicar `testes/` e `legado/`.
- Pasta `testes/` com testes automáticos. Veja `TESTES.md` e `ROTEIRO-UAT.md`.

## Novidades da rodada 8
- **Fonte corrigida:** os botões A+ e A− agora aumentam e diminuem as letras de verdade.
- **Karaokê:** 6 músicas valem 15 pontos fixos. Depois de acertar, todo mundo canta junto.
- **Relatório final:** botão "Relatório" na tela final. Mostra classificação, acertos, erros, troféus e destaques; dá para imprimir, baixar PDF ou imagens.
- **Tela cheia com extensão de volume:** se o Chrome bloquear, o jogo avisa para apertar F11.
- **Volume extra:** botão 🔊 (tecla W) com 150%, 200% e 300%. Só funciona com o jogo aberto pelo endereço da internet.
- **Guia e comandos** reescritos em linguagem simples; primeira tela e rodapé reorganizados.
- Lista salva no editor de músicas vence a padrão: use "Restaurar padrão" para receber os karaokês.

## Novidades da rodada 9
- **Anos 90:** aparelho próprio (CD player com disco prateado), fundo escuro e claro com CD gigante, prédios e formas coloridas, cores e animação de entrada. As outras décadas não mudaram.
- **"Não sei o nome… vou cantar!"** agora vale 9 pontos fixos (o botão mostra "vale 9"). Coringa e músicas especiais continuam multiplicando.
- **Preparar evento:** passos numerados 1 a 4 com resumo de cada etapa.
  - **Mesas:** colar uma lista de nomes (um por linha), contador de mesas com nome e Enter pula para a próxima mesa.
  - **Músicas:** avisos automáticos (arquivo repetido, música repetida, arquivo sem .mp3, pontos inválidos), busca, duplicar linha, embaralhar, ordenar por década e botão **Baixar musicas.js**, que gera o arquivo pronto para colocar em `js/musicas.js`.
  - Tabela mais compacta (linhas de 58 px, antes 206 px).
- **Década digitada errada** (ex.: "sAnos 60") agora é reconhecida sozinha como Anos 60.
- Testes: 12-rodada9 (13 testes) e uma lista padrão própria para os testes.

## Aviso ao abrir a lista de músicas
- Ao tocar em **Músicas** (ou na tecla L, ou no item do menu), o jogo pergunta "Ver a lista de músicas?" e explica que isso mostra as respostas. Quem quiser ver mesmo assim toca em "Sim, mostrar a lista".
- A caixa **Não me avise outra vez** só vale se a pessoa escolher "Sim". Ela fica guardada no aparelho, mesmo se a página for recarregada.
- O aviso **volta** sempre que o jogo recomeça do zero: ao tocar em Começar sem partida salva, ou em Novo jogo. Continuar uma partida salva não mexe nisso.
- Teclado: Enter confirma, Esc volta, setas para cima e para baixo marcam a caixa.
- A tela Preparar evento → Editar músicas não tem esse aviso, porque é usada antes do jogo.


## Limite de 100 MB do Vercel e como cortar os áudios
O plano gratuito do Vercel aceita no máximo 100 MB de arquivos no site. Músicas inteiras (3 a 11 MB cada) estouram esse limite por volta da faixa 20. O jogo só usa o começo de cada arquivo (trecho de 5 a 20 segundos, mais a ajuda de +5 s), então basta cortar cada MP3 nos primeiros 45 segundos.
1. Instale o ffmpeg (https://ffmpeg.org).
2. Na pasta do projeto, rode `ferramentas/cortar-audios.bat` (Windows) ou `bash ferramentas/cortar-audios.sh` (Mac/Linux). Os arquivos cortados saem em `audios-cortados` (cerca de 0,7 MB cada).
3. Confira se tocam, apague a pasta `audios` antiga e renomeie `audios-cortados` para `audios`. Depois faça o commit e o push.

## Lista de músicas: arquivo x navegador
- A lista que você edita no **Preparar evento** fica guardada no navegador daquele aparelho. Antes, essa cópia vencia o arquivo `js/musicas.js`, e uma lista nova publicada no GitHub não aparecia.
- Agora o jogo compara a cópia do navegador com o arquivo. Se o `js/musicas.js` mudou, ele usa a lista nova, avisa na tela e guarda a lista antiga como backup no próprio navegador.
- Se o arquivo não mudou, a lista editada no navegador continua valendo.

## Músicas sem áudio: o jogo se ajeita sozinho
- Ao abrir, o jogo confere quais MP3 existem na pasta `audios`. As músicas sem arquivo ficam de fora da partida automaticamente. Exemplo: com 17 MP3 prontos, o jogo roda com 17 músicas ("Música 1 de 17").
- A lista completa continua no editor de músicas. Quando você colocar os MP3 que faltam e publicar, as músicas entram sozinhas.
- Se nenhum MP3 existir, o jogo mantém todas as músicas e usa só o cronômetro, como antes.
- A conferência só acontece com a partida parada (tela inicial ou de boas-vindas). Durante uma partida a lista não muda.
- A conferência agora pergunta ao servidor se o arquivo existe (pedido leve do tipo HEAD) e testa 4 arquivos por vez. Antes, no celular, testes simultâneos davam tempo esgotado e marcavam MP3 que existiam como faltando.
- O aviso "MP3 faltando" continua no Preparar evento, só que agora explica que o jogo já pula sozinho essas músicas.



## Rodada 13 - Limpeza automática de versões antigas

O jogo agora se atualiza sozinho em qualquer aparelho, sem o usuário limpar nada:

- Cada versão do app tem um número (`versaoDoApp` em `js/configuracao.js`, igual a `VERSAO` em `sw.js`). Ao abrir, se o número guardado no navegador for diferente, os caches antigos do app são apagados.
- O service worker busca os arquivos sempre revalidando no servidor e, quando há versão nova, assume na hora; o jogo recarrega sozinho na tela inicial (nunca no meio da partida).
- Ao testar os áudios, se um MP3 mudou no servidor (ETag, data ou tamanho), a cópia antiga guardada no aparelho é descartada.
- Botão **Atualizar o jogo (limpar versão antiga)** no Preparar evento: apaga caches, service worker e lista salva no navegador e recarrega.

**A cada publicação**, troque o número da versão nos dois arquivos (`js/configuracao.js` e `sw.js`).


## Rodada 14 - Dicas em níveis

A tecla D (ou o botão Dica) agora revela a pista em até 3 níveis, do mais vago ao mais forte. Cada toque mostra mais uma; depois do último, o toque seguinte esconde tudo. A dica volta ao zero a cada música e continua sem custar pontos.

Níveis automáticos: 1) década e estilo; 2) quantidade de palavras e de letras do título; 3) letra inicial do título e do cantor.

No `js/musicas.js` você pode escrever as suas:
- `dica: "texto"` vira o nível 2 (os níveis 1 e 3 continuam automáticos).
- `dicas: ["pista 1", "pista 2", "pista 3"]` substitui tudo (até 4 pistas), da mais vaga para a mais forte.

O editor de músicas avisa quando a dica cita o título ou o cantor.


## Rodada 15 - Certificado personalizado

No certificado (botão Certificado do jogo ou Preparar evento, passo 5) abra "Personalizar o texto, o nome e as assinaturas":
- **Título do certificado** e **linha abaixo do título** (ex.: nome do evento).
- **Nome de quem recebe**: escreva "CAMPEÃO" em vez do nome da mesa, ou marque "deixar em branco" para escrever à mão.
- **Mensagem** livre (use {posicao}, {pontos}, {mesas} e {mesa}), **data do evento** e frase de abertura.
- **Assinaturas**: cargo e nome dos dois lados (Responsável pela festa, Organizador(a), Diretoria...).
- **Gerar também 2º e 3º lugar** (faixa e selo mostram a colocação).
- **Voltar ao texto original** restaura tudo.

O que você escreve fica guardado no navegador e vale para os próximos certificados. Pelo Preparar evento dá para gerar o modelo antes do jogo, em PDF ou imagem, sem precisar jogar.


## Rodada 16 - Modelos de certificado, logo, troféus e 2º/3º lugar

- **Modelos:** Clássico Anos Dourados (o de sempre, sem nenhuma mudança), Azul Real, Verde Festa e Moderno Limpo (layout mais enxuto). Escolha em "Modelo do certificado".
- **Logo ou brasão:** envie uma imagem (PNG ou JPG); ela é reduzida e guardada neste aparelho. Escolha onde fica: canto esquerdo, canto direito, os dois cantos ou no centro (no lugar do emblema). Há botão para remover.
- **Troféus:** marque ou desmarque quais troféus aparecem no certificado da mesa.
- **2º e 3º lugar:** a caixa "Gerar também o 2º e o 3º lugar" agora funciona também pelo Preparar evento (gera 3 modelos em branco: 1º, 2º e 3º). No jogo, a linha acima das imagens diz quantos certificados saíram, e avisa se só uma mesa pontuou.


## Rodada 17 - Controle de licenças (aluguel para eventos)

- **Licença assinada:** cada cliente recebe um código (ou arquivo .lic) com cliente, evento, tipo, validade e limite de mesas. O jogo valida sozinho, sem internet. Sem licença: demonstração (4 mesas, 8 músicas, marca d'água).
- **Painel do dono** (pasta `painel-licencas`, só no seu computador): cadastro de clientes, emissão, pagamento, revogação, resumo financeiro, CSV, backup e mensagem pronta para WhatsApp.
- **Tipos:** paga, gratuita, teste, parceria, mestra.
- **Termos e privacidade** em `documentos/` (modelos em português; revisar com advogado). Guia completo em `documentos/GUIA-DO-DONO.md`.
- Controle desligado até você colar a chave pública em `js/chave-publica.js`.


## Rodada 18 - Cadastro, login, planos com Pix, código promocional e painel do admin (Firebase)

- **Conta do cliente:** tela de cadastro e entrada dentro do jogo (nome, e-mail, telefone, entidade, senha e aceite dos termos e da política de privacidade). Sem plano ativo, o jogo fica em demonstração.
- **Planos:** Diário e Mensal. O cliente escolhe o dia de uso, paga por **Pix (QR Code e copia e cola)** e toca em "Já paguei". O administrador confirma e o acesso é liberado.
- **Código promocional:** o administrador cria (tempo de uso, quantidade de usos, validade) e o cliente usa; o acesso começa na hora do uso.
- **Painel do admin** em `/admin/`: pedidos, clientes, códigos, configuração de planos, Pix e WhatsApp, resumo financeiro, cortesias e acesso mestre.
- **Funciona sem internet** depois que o acesso é carregado (fica guardado no aparelho). Celular, TV e computador.
- **Segurança:** regras do Firestore em `firebase/firestore.rules`; chave Pix e WhatsApp ficam no banco, não no GitHub; `.gitignore` e `.vercelignore` novos.
- Guia completo e lista do que configurar no Firebase: `documentos/GUIA-FIREBASE-E-ADMIN.md`.
- As licenças por código assinado (`painel-licencas`) continuam funcionando.

## Tela de acesso (rodada 19)

Ao abrir o jogo com o controle de contas ligado, a primeira coisa que aparece é a tela de **Entrar**. Quem não tem conta vai em **Criar uma conta**; há também **Esqueci minha senha**. O link discreto "Experimentar em modo demonstração" libera o jogo limitado (4 mesas e 8 músicas). Para remover esse atalho, apague o botão `botaoDemonstracao` em `index.html`.

Arquivos da tela: `css/acesso.css`, `js/tela-acesso.js` e o bloco `<main id="acesso">` em `index.html`.
