# Política de Privacidade – Bingo Musical Anos Dourados

> Modelo a revisar com advogado (LGPD – Lei 13.709/2018).

**No jogo (aparelho do cliente):** o Aplicativo não tem servidor nem conta. Nomes das mesas, pontos, textos e logotipo do certificado, código da licença e aceite dos termos ficam no armazenamento do navegador, no próprio aparelho. Nada é enviado ao Licenciante. A única consulta de rede da licença é a leitura do arquivo público de licenças revogadas (`licencas-revogadas.json`), que contém apenas códigos como BM-2026-0001.

**No painel do Licenciante:** o cadastro de clientes (nome, contato, telefone, documento opcional, observações) e de licenças fica somente no navegador do computador do Licenciante, usado para gerir e cobrar. Finalidade: emitir licenças, controlar pagamentos e dar suporte. Base legal: execução de contrato. Retenção: enquanto durar a relação e as obrigações fiscais; o cliente pode pedir correção ou exclusão dos dados.

**Compartilhamento:** os dados do painel não são compartilhados com terceiros. O código da licença contém nome do cliente, evento, tipo, validade e limite de mesas.

**Segurança:** faça backup do painel pelo botão "Exportar", guarde a chave privada fora da pasta publicada do jogo e nunca a envie ao GitHub.

**Contato do responsável pelos dados:** [NOME] – [E-MAIL].


## Atualização: contas de clientes (Firebase)
- **Dados da conta:** nome, e-mail, telefone, entidade (opcional), pedidos, período de acesso e o aceite dos termos (versão e data). Base legal: execução de contrato e consentimento.
- **Onde ficam:** Google Firebase (Authentication e Firestore), com acesso restrito por regras: o cliente vê só os próprios dados e o administrador vê todos.
- **Pagamento:** por Pix, no aplicativo do banco do cliente. O jogo não recebe nem guarda dados bancários.
- **Direitos do titular (LGPD, art. 18):** acesso, correção, exclusão e portabilidade, solicitados ao administrador. A exclusão apaga o cadastro e o acesso; o login é removido em seguida.
- **Operador:** Google LLC (Firebase). Informe a região escolhida: São Paulo (southamerica-east1).
