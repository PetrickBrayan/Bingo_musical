# Guia: Firebase, cadastro de clientes, planos com Pix e painel do admin

## Como funciona
- O cliente cria a conta no próprio jogo (nome, e-mail, telefone, senha, aceite dos termos).
- Sem plano ativo o jogo roda em **demonstração** (4 mesas, 8 músicas, marca d'água).
- O cliente escolhe o plano (**Diário** ou **Mensal**) e o dia de uso, vê o **QR Code e o Pix Copia e Cola** com o valor certo e paga no banco. Depois toca em **Já paguei**.
- Você abre `https://SEU-SITE.vercel.app/admin/`, entra com a sua conta, vê o pedido, confere o Pix na sua conta do banco e toca em **Confirmar pagamento**. O acesso é liberado sozinho no dia escolhido.
- **Código promocional:** o cliente pede um código (botão no jogo abre o seu WhatsApp), você cria o código no painel (quanto tempo vale, quantos usos) e manda. Quando ele usa, o acesso começa na hora e dura o que você definiu.
- Cortesias, parcerias e o seu acesso mestre saem pela aba Clientes (Liberar acesso).
- O jogo guarda o acesso no aparelho e continua valendo **sem internet** durante o evento. A cada abertura com internet ele confere de novo (se você remover o acesso, vale na próxima conexão).
- As licenças por código assinado (`painel-licencas`, `.lic`) continuam funcionando junto, para vendas presenciais ou sem conta.

## O que fazer no Firebase (nesta ordem)
1. **Firestore Database**: criado em modo produção, região São Paulo (southamerica-east1).
2. **Authentication → Sign-in method → E-mail/senha**: ativado.
3. **Authentication → Users**: o seu usuário administrador (já criado). Esse e-mail é o único que o painel aceita.
4. **Firestore → Regras**: abra `firebase/firestore.rules`, troque `SEU_EMAIL_DE_ADMINISTRADOR` pelo seu e-mail de administrador, cole tudo no editor de regras e toque em **Publicar**. Não commite o arquivo com o seu e-mail.
5. **Authentication → Settings → Authorized domains**: adicione o domínio do Vercel (e o domínio próprio, se tiver).
6. **Google Cloud Console → APIs e serviços → Credenciais → Chave de API (Browser key)**: em *Restrições de aplicativo* escolha **Sites (referenciadores HTTP)** e adicione `https://SEU-SITE.vercel.app/*`. Em *Restrições de API* deixe só Identity Toolkit API, Token Service API e Cloud Firestore API. Isso impede o uso da chave em outros sites.
7. **Authentication → Settings → Proteção contra enumeração de e-mail**: ligue, se aparecer.
8. (Recomendado) **App Check** com reCAPTCHA v3 ou Enterprise, para barrar robôs criando contas e pedidos.
9. **Orçamento**: em Faturamento → Orçamentos e alertas, crie um alerta (mesmo no plano gratuito). O plano Spark basta para este uso.

## Primeiro acesso ao painel
1. Abra `/admin/`, entre com o e-mail de administrador.
2. Aba **Configuração**: confira os planos (valores sugeridos: Diário R$ 19,90 e Mensal R$ 79,90) e preencha **tipo e chave do Pix, nome do favorecido (como aparece no banco), cidade, WhatsApp**. Toque em Salvar. Esses dados ficam só no banco de dados, nunca no GitHub.
3. Aba **Resumo → Liberar acesso mestre**: libera o jogo completo para a sua conta por 30 dias (use o mesmo e-mail para entrar no jogo, ou crie uma conta de cliente sua e libere por Clientes).
4. Teste como cliente em **outra janela anônima ou outro navegador**: o login do painel e o do jogo usam o mesmo site e se desconectam um ao outro no mesmo navegador.

## Preços (referência de mercado)
- Diário: R$ 19,90 (vale do início do dia escolhido até as 6h da manhã seguinte).
- Mensal: R$ 79,90 (30 dias, eventos ilimitados).
Ajuste na aba Configuração. Grupos pequenos e grandes pagam igual.

## Segurança: o que protege os dados
- A configuração do Firebase no GitHub (`js/config-firebase.js`) é pública por natureza. Quem protege os dados são as **regras do Firestore** e a restrição da chave de API.
- Cada cliente só lê o próprio perfil, o próprio acesso e os próprios pedidos. Só o administrador lê tudo, confirma pagamentos e cria códigos.
- O cliente não consegue liberar o próprio acesso: só o administrador grava acessos pagos. A única exceção é o resgate de código promocional, que as regras validam (código existente, ativo, com usos sobrando, duração máxima definida no código, uma vez por conta).
- O número do Pix e o seu e-mail não estão no repositório.
- `.gitignore` impede subir chaves privadas, `serviceAccount*.json`, `.env`, o painel `painel-licencas/` e `.lic`.
- Nunca gere nem baixe chave de "Service account" para este projeto: não é necessária.

## Limites honestos
- As regras foram escritas e revisadas, mas **não foram executadas contra o emulador oficial do Firebase** (o ambiente de desenvolvimento não conseguiu baixá-lo). Teste no **Simulador de regras** (Firestore → Regras → Simulador): (1) usuário comum lendo `pedidos` de outro uid deve ser negado; (2) usuário comum gravando em `acessos/{uid}` com `tipo: 'paga'` deve ser negado; (3) administrador lendo `usuarios` deve ser permitido.
- A confirmação do Pix é manual: o painel não enxerga o seu banco. Confira sempre o valor e a referência (começa com BM) antes de confirmar.
- O acesso fica guardado no aparelho para funcionar offline. Alguém técnico pode forjar isso no próprio navegador. Serve para uso comum; controle absoluto exigiria um servidor.
- O relógio do aparelho vale para vencimento. Um código promocional exige relógio do aparelho aproximadamente certo (margem de 10 minutos).
- Excluir um cliente no painel apaga o cadastro e o acesso. O login em si é removido em Authentication → Users.
- Direitos autorais: cobrar por eventos com trechos de músicas protegidas pode exigir autorização (ECAD, editoras, gravadoras). Os termos e a política são modelos: revise com advogado.

## Antes de publicar (ordem)
1. Faça os passos 1 a 6 acima.
2. Suba o código ao GitHub e espere o Vercel publicar.
3. Abra `/admin/`, salve a configuração e libere o seu acesso mestre.
4. Teste um pedido completo com uma conta de cliente de teste e o código promocional.
