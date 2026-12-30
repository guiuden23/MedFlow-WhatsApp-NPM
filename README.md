# MedFlow — demonstração de gestão administrativa de clínicas
Aplicativo web original em HTML/CSS/JavaScript e armazenamento local do navegador; não é um sistema de prontuário nem de diagnóstico. Dados inteiramente fictícios. Não use nomes, documentos, telefones, e-mails, condições de saúde ou informações reais de pacientes. Perfis, permissões, pagamentos, mensagens e integrações são simulados. Contas e clínicas de teste são separadas na interface, não por controle de segurança no servidor. A assistência administrativa é baseada em regras, sem serviço de IA conectado.
Login: demo@medflow.com / demo1234.

## Escopo
Agenda com disponibilidade, bloqueios, remarcações, status, cadastro de pacientes de teste e retornos, financeiro e indicadores locais, automações e mensagens simuladas, assistente administrativo com encaminhamento, unidades, equipe, planos e relatórios. Nenhum envio externo ou cobrança real.

## Produção
A pilha sugerida Next.js/Tailwind, Node.js, PostgreSQL/Prisma precisa ser implementada com autenticação segura e MFA, isolamento multi-tenant no servidor, RBAC, auditoria, criptografia, retenção, consentimento, backups, testes e integrações autorizadas de WhatsApp, cobrança, e-mail e IA. Não usar o protótipo com dados reais.

## Executar localmente
Com Node.js instalado, execute `npm start` na raiz do projeto. Abra http://127.0.0.1:3000. O servidor apenas entrega dist; não há banco compartilhado. Execute `npm test` para verificar sintaxe.

## Conectar WhatsApp Cloud API (teste local)
Esta edição acrescenta uma API Node.js, um painel de validação e um envio real de template de teste sob autorização explícita. Não é Embedded Signup, autenticação de produção ou automação real de pacientes. Os eventos da API ficam na memória e são descartados ao reiniciar. A fila administrativa original permanece simulada.

1. Instale Node.js 18 ou superior. Abra a pasta extraída no VS Code.
2. Execute `npm install` e `npm run setup:whatsapp`. Isso cria o arquivo local privado `whatsapp.config.json` com chaves aleatórias. O arquivo já está no .gitignore; nunca o envie nem inclua em ZIP. Se adicionar outra clínica de teste, use `npm run setup:whatsapp -- <identificador-da-clinica>` (copie o identificador exibido no painel). Chaves, número e token precisam ser exclusivos por clínica.
3. Em https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/ siga o cadastro de teste da Cloud API. No painel de desenvolvimento Meta, obtenha o Phone Number ID do número de teste, o Access Token e App Secret. Adicione seu próprio telefone (ou autorizado) como destinatário de teste na Meta.
4. Edite `whatsapp.config.json` apenas no computador. Preencha appSecret, phoneNumberId, accessToken e testRecipient (código do país + DDD + número, somente dígitos). A versão Graph API pode ser ajustada à versão aceita pelo painel da Meta. Não use dados de pacientes.
5. Execute `npm start` e abra http://localhost:3000. Entre com demo@medflow.com / demo1234, selecione WhatsApp e automações e desbloqueie a integração com o adminKey correspondente no arquivo privado.
6. Clique em Validar conexão. Uma vez validada, o botão Enviar mensagem de teste utiliza o template hello_world em inglês, padrão do ambiente de teste da Meta, apenas para testRecipient, mediante confirmação. A Meta pode recusar se não houver autorização, o modelo não estiver disponível ou o token tiver expirado. A aceitação da requisição não comprova entrega.
7. O endpoint /api/whatsapp/webhook implementa o desafio GET do Meta (verifyToken) e valida a assinatura HMAC-SHA256 do POST (appSecret). Ele aceita apenas status de mensagens de teste conhecidas e não guarda conversas. Testes locais podem simular os eventos: `npm test`. A Meta precisa de HTTPS alcançável para entregar webhooks reais; este servidor é intencionalmente restrito ao loopback e não deve ser exposto publicamente. Configure um backend de produção separado antes de ativar webhooks online.

### Antes de vender
O conector local apenas oferece separação das credenciais por clinicId e chaves independentes, não prova multi-tenancy de produção. A conta demo e os dados de pacientes continuam no navegador. Para oferecer onboarding de clientes pela Meta, obtenha verificação e aprovações de Tech Provider/App Review, implemente Embedded Signup, criptografia de segredos, autenticação real e RBAC, PostgreSQL e isolamento multi-tenant, sessões seguras HTTPS, fila persistente, validação de consentimento e opt-out, políticas de privacidade, templates aprovados e auditoria. Não utilize dados reais neste protótipo.
