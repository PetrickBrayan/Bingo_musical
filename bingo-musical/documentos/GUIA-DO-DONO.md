# Guia do dono – controle de licenças

## Como funciona
Cada cliente recebe um **código de licença** assinado por você (cadeado digital). O jogo confere a assinatura sozinho, sem internet. Sem licença, roda em **demonstração** (4 mesas, 8 músicas, marca d'água). Enquanto `js/chave-publica.js` estiver vazio, o jogo fica totalmente liberado (controle desligado).

## Primeira vez (uma só vez)
1. Abra `painel-licencas/index.html` no seu computador (duplo clique). **Esta pasta não vai para o GitHub nem para o Vercel.**
2. Aba **Chaves e backup** → "Gerar chaves". Baixe a **chave privada** e guarde em local seguro (pen drive, cofre de senhas). Quem a tiver emite licenças.
3. Copie o conteúdo de "Baixar arquivo da chave pública" para `js/chave-publica.js` do jogo (substitui o arquivo), suba ao GitHub. A partir daí o controle fica ligado.
4. Atenção: trocar a chave depois invalida todas as licenças já emitidas.

## Cadastrar e liberar
1. **Clientes** → cadastre nome, contato e telefone.
2. **Nova licença** → escolha cliente, evento, data, tipo (paga, gratuita, teste, parceria, mestra), valor, forma de pagamento e mesas. A validade sugerida é data do evento + 3 dias.
3. Emitir → copie o código, baixe o arquivo `.lic` ou copie a mensagem pronta para WhatsApp.
4. O cliente abre o jogo → ícone da licença no rodapé (ou Preparar evento → Licença), cola o código, marca os termos e ativa.

## Pago x grátis
- Paga com pagamento pendente pede confirmação ao emitir; registre o recebimento depois em "Pagamento".
- Gratuita, parceria e mestra ficam como isentas. O Resumo mostra recebido, a receber, cortesias, ativas e a vencer. Há exportação CSV.

## Revogar
Na lista, "Revogar" → aba Chaves → "Baixar licencas-revogadas.json" → coloque o arquivo na raiz do jogo (substituindo) e publique. Vale nos aparelhos do cliente quando tiverem internet.

## Limites honestos
- O controle é no navegador: alguém técnico consegue burlar editando o código. Serve para clientes comuns, não para pirataria deliberada. Controle forte exige servidor.
- Revogação só funciona com internet; evento totalmente offline continua válido até o vencimento.
- Vencimento usa o relógio do aparelho.
- Faça backup do painel (Exportar) com frequência: os dados ficam só no navegador.
- Direitos autorais/ECAD: cobrar por eventos com trechos de músicas protegidas pode exigir autorização. Consulte advogado.
