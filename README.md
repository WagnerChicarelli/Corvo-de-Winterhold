# 🐦‍⬛ Corvo de Winterhold

Bot de administração e apoio acadêmico do servidor Discord do **Colégio de Winterhold**. O Corvo automatiza a gestão de cargos, a progressão acadêmica, a escolha de escolas de magia, os registros de auditoria e tarefas de moderação.

> Projeto privado/comunitário. Os IDs de servidor, canais e cargos são configurados para a estrutura atual do Colégio; adapte-os antes de reutilizar o bot em outro servidor.

## ✨ Funcionalidades

### Gestão de cargos — `/cargo`

O comando possui duas operações:

- `/cargo adicionar membro:<membro> cargo:<cargo>` — atribui um cargo.
- `/cargo remover membro:<membro> cargo:<cargo>` — remove um cargo.

Permissões implementadas no comando:

| Cargo de quem executa | Permissão |
|---|---|
| Staff | Pode atribuir e remover cargos não gerenciados do servidor. |
| Arquimago | Pode gerenciar os cargos permitidos na lista de permissões do comando. |
| Conselheiro | Pode gerenciar os cargos permitidos na lista de permissões do comando. |
| Professor | Pode gerenciar os cargos permitidos na lista de permissões do comando. |
| Pesquisador e demais cargos | Sem acesso ao comando. |

As alterações são anunciadas no canal em que o comando é utilizado e enviadas ao canal de auditoria de cargos. O bot também monitora alterações de cargos feitas no servidor.

### Progressão e compatibilidade de cargos

O módulo `exclusive-roles.js` aplica regras automáticas, entre elas:

- Visitante e Ouvinte são cargos exclusivos: não devem coexistir com outros cargos.
- Ao receber um cargo superior, Visitante ou Ouvinte deve ser removido.
- Ao entrar no servidor, o membro recebe Visitante.
- Ao perder a posição acadêmica superior, o membro pode retornar a Ouvinte.
- Ao ficar sem cargos, o membro recebe Visitante.
- Suspenso é tratado como estado disciplinar separado. Ao suspender, os cargos anteriores são salvos no PostgreSQL; ao retirar a suspensão, o bot tenta restaurá-los.
- Estudante sem grau recebe Novato.
- Pesquisador sem grau recebe Novato; se já possuir um grau, o grau existente é preservado.
- Professor, Conselheiro ou Arquimago recebe Grau: Mestre; graus inferiores são removidos.

As regras automáticas são executadas em resposta a atualizações de membros. A limpeza de cargos já existentes depende de uma nova alteração que acione o módulo.

### Escolha da escola de magia

No canal `🧙・escolha-sua-escola`, estudantes ativos podem selecionar uma escola pelo menu suspenso:

- 🔥 Destruição
- 🌀 Conjuração
- ✨ Restauração
- 👁️ Ilusão
- 🌿 Alteração

A seleção exige o cargo Estudante e bloqueia membros Suspensos. Cada estudante pode manter uma escola: selecionar outra substitui a afiliação anterior. A escolha é registrada no canal de auditoria.

### Limpeza de mensagens — `/clear`

`/clear horas:<quantidade>` apaga mensagens do canal atual dentro do período informado.

- Disponível somente para Staff.
- Aceita de 1 a 336 horas (até 14 dias).
- Exige que o bot tenha a permissão **Gerenciar mensagens** no canal.
- A confirmação é enviada de forma privada.
- Não apaga mensagens de outros canais.

### Outros recursos

- `/corvo` — verifica se o bot responde no servidor.
- Registros de entrada e saída de membros.
- Endpoint HTTP `/health` para monitoramento do serviço e da conexão com o banco.
- Registro de alterações de cargos no canal de auditoria.

## 🧱 Tecnologias

- Node.js 24.x
- Discord.js 14
- PostgreSQL (`pg`)
- dotenv
- Hospedagem compatível com processos Node.js (o projeto inclui configuração para Render/Blueprint).

## ⚙️ Configuração local

### Pré-requisitos

- Node.js 24.x e npm.
- Uma aplicação e um bot criados no [Discord Developer Portal](https://discord.com/developers/applications).
- Um servidor Discord onde o bot possa ser instalado.
- PostgreSQL acessível pelo processo do bot.

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar variáveis de ambiente

Crie um arquivo `.env` na raiz do projeto. Use `.env.example` como referência:

```env
DISCORD_TOKEN=token_do_bot
APPLICATION_ID=id_da_aplicacao
GUILD_ID=id_do_servidor
DATABASE_URL=postgresql://usuario:senha@host:5432/banco
PORT=10000
```

`DATABASE_URL` é necessário para a conexão com PostgreSQL e para salvar os cargos durante suspensões. O arquivo `db.js` utiliza o certificado `supabase-ca.crt` para validar a conexão TLS; se usar outro provedor PostgreSQL, ajuste essa configuração de certificado de acordo com o provedor.

**Nunca publique o `.env`, tokens, senhas ou credenciais.** O `.gitignore` já exclui arquivos `.env`.

### 3. Preparar o banco de dados

O esquema principal está em `schema.sql`. Para aplicá-lo e registrar a configuração inicial do servidor:

```bash
node migrate.js
```

O bot também cria a tabela `corvo_suspended_roles` durante a inicialização, usada para guardar e restaurar os cargos de membros suspensos.

### 4. Iniciar o bot

```bash
npm start
```

O bot registra os comandos de servidor ao conectar-se ao Discord. O endpoint de saúde fica disponível em:

```text
http://localhost:10000/health
```

A porta pode ser alterada pela variável `PORT`.

## ☁️ Deploy

O repositório contém `blueprint.json` para configuração de serviço gerenciado. Configure no ambiente de hospedagem as mesmas variáveis do `.env` (`DISCORD_TOKEN`, `APPLICATION_ID`, `GUILD_ID` e `DATABASE_URL`; `PORT` normalmente é fornecida pela plataforma).

Comando de inicialização:

```bash
npm start
```

O serviço deve manter o processo Node.js ativo e permitir conexões de saída para Discord e PostgreSQL. Configure o monitoramento HTTP para `/health`. A resposta `200` indica que o cliente Discord está pronto, os comandos foram registrados e o banco respondeu; `503` indica estado degradado.

## 🔐 Intents e permissões do bot

O código utiliza os intents `Guilds` e `GuildMembers`. Habilite o **Server Members Intent** nas configurações da aplicação do Discord.

Conceda ao bot apenas as permissões necessárias para as funções habilitadas, incluindo:

- Ver canais e ler histórico de mensagens.
- Enviar mensagens e incorporar links.
- Gerenciar cargos (e mantenha o cargo do bot acima dos cargos que ele precisa atribuir/remover).
- Gerenciar mensagens nos canais em que `/clear` será utilizado.

As permissões de acesso aos canais também dependem das configurações de overwrites do servidor.

## 🧪 Testes e validação

```bash
npm test
node exclusive-roles.test.js
```

O script `npm test` atualmente valida a sintaxe de `index.js`. O teste `exclusive-roles.test.js` verifica cenários selecionados de compatibilidade de Visitante/Ouvinte. Esses testes não substituem testes funcionais no servidor Discord.

## 📁 Estrutura principal

```text
.
├── index.js                 # Cliente Discord, comandos e eventos
├── exclusive-roles.js       # Regras automáticas de cargos e suspensão
├── exclusive-roles.test.js  # Testes das regras de compatibilidade
├── db.js                    # Pool PostgreSQL e conexão TLS
├── schema.sql               # Esquema do banco de dados
├── migrate.js               # Aplicação do esquema inicial
├── blueprint.json           # Configuração de deploy
├── .env.example             # Exemplo de variáveis de ambiente
└── supabase-ca.crt          # Certificado CA usado na conexão PostgreSQL
```

## ⚠️ Observações de manutenção

- Os IDs de cargos e canais estão definidos diretamente no código. Ao mudar a estrutura do Discord, revise `index.js` e `exclusive-roles.js`.
- O menu de escolas está associado ao ID de canal configurado no código.
- A tabela de permissões de `/cargo` é definida no próprio `index.js`; atualize-a quando a política hierárquica mudar.
- A hierarquia acadêmica de referência é: **Estudante → Pesquisador → Professor → Conselheiro → Arquimago**. Staff possui autoridade administrativa separada.
- O projeto não deve ser considerado um sistema de autorização multi-servidor sem antes remover ou parametrizar os IDs específicos do Colégio.

## 📄 Licença

O `package.json` declara atualmente a licença `ISC`. Consulte e mantenha os termos de distribuição desejados antes de publicar ou redistribuir o projeto.
