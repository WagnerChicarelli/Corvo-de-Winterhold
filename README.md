# 🐦‍⬛ Corvo de Winterhold

**Versão do Corvo** `20261216.2` · **Hospedagem** Railway

Bot do Discord do **Colégio de Winterhold** para registro de personagens, gestão de cargos, escolha de escolas e organização de aulas. Atende em português brasileiro e espanhol.

[Selecionar idioma](https://discord.com/channels/1581867137860108483/1581897827653787789/1582195531986509997) · [Registrar personagem](https://discord.com/channels/1581867137860108483/1581897827653787789/1582205320506122423) · [Escolher escola](https://discord.com/channels/1581867137860108483/1581932194308563085/1581932237568606260) · [Ver calendário](https://discord.com/channels/1581867137860108483/1582171501237374976/1582171505201254471)

> Os links exigem acesso ao servidor e aos respectivos canais. O projeto usa IDs específicos do Colégio de Winterhold (`1581867137860108483`).

Consulte o [histórico de versões](CHANGELOG.md).

## Primeiros passos no Discord

1. **Escolha seu idioma.** Em 📜・registro-de-personagem, selecione Português (Brasil) ou Español. Todos os membros humanos, inclusive a Staff, precisam escolher um idioma para interagir com o Corvo. Você pode trocar a preferência no mesmo painel sem refazer a ficha.
2. **Registre seu personagem.** Clique em **Registrar personagem**. Na primeira etapa, informe nome e idade em anos e escolha uma das dez raças no menu obrigatório. O nome da raça é igual em português e espanhol. Trocar o idioma preserva o apelido. Na segunda, preencha cidadania, facção/clã/corte e profissão. Todos os campos são obrigatórios. Use dados fictícios. Nome e raça juntos podem ter até 29 caracteres.
3. **Confira a ficha.** Use **Minha ficha** para continuar um rascunho, retomar uma finalização interrompida ou consultar o cadastro concluído. O Corvo define o apelido no formato `Nome | Raça` e publica a ficha nos arquivos da [Staff](https://discord.com/channels/1581867137860108483/1582195527976751106) e do [Conselho Arcano](https://discord.com/channels/1581867137860108483/1582195529356415167). Conselheiros e Arquimago têm acesso de leitura ao segundo arquivo.
4. **Solicite admissão** em [📩・solicitações](https://discord.com/channels/1581867137860108483/1581897829939679342) com a ficha concluída. Clique em **Solicitar admissão** e acompanhe o pedido em **Consultar solicitação**. O Corvo responde no idioma salvo.
5. **Escolha uma escola** quando tiver um cargo elegível. As opções são Destruição, Conjuração, Restauração, Ilusão e Alteração. A escolha substitui a escola anterior. Membros suspensos não podem usar o menu.

O registro é obrigatório para membros humanos, exceto a Staff. O Corvo ignora bots e verifica o cadastro no Supabase, que é a fonte oficial das fichas. O apelido sozinho não comprova registro. O cargo **📋・Registro Pendente** identifica quem ainda precisa concluir a ficha. A administração define manualmente quais canais esse cargo pode acessar. Enquanto houver pendência, suspensão manual ou castigo, o Corvo guarda os cargos acadêmicos no Supabase e os retira temporariamente. Idioma, cargos de controle e integrações permanecem. A Staff é isenta da retenção. O proprietário e os administradores ignoram restrições de canal do Discord.

A pré-entrada usa o painel do Corvo. O Onboarding nativo é configurado separadamente no Discord. Quando há um único cargo de idioma e nenhuma preferência salva, o Corvo sincroniza a escolha com o Supabase. O painel continua disponível para alterações.

O Corvo não envia mensagens privadas. Formulários e respostas individuais usam a preferência salva. Painéis e avisos públicos são bilíngues. Os nomes dos comandos podem variar conforme o idioma do cliente Discord. Os dados escritos pelo jogador permanecem como foram enviados.

### Admissão acadêmica

Visitantes podem solicitar ingresso. Ouvintes podem solicitar a passagem para Estudante. Cada jogador pode ter uma solicitação pendente. A equipe recebe a ficha automaticamente, sem outro formulário. Membros suspensos, Estudantes e cargos superiores não podem solicitar.

No [canal de Admissão](https://discord.com/channels/1581867137860108483/1581897831373865063), o Corvo usa `@here` apenas ao publicar uma solicitação. Todos os membros online com acesso podem receber a menção, inclusive Professores. Só Staff, Arquimago e Conselheiros podem decidir.

- **Aprovar Ouvinte** substitui Visitante por Ouvinte.
- **Aprovar Aluno** atribui Estudante sem conceder graduação ou escola. A primeira graduação fica a cargo da equipe.
- **Recusar** exige um motivo visível no histórico administrativo. Os cargos são preservados e o jogador pode solicitar novamente.

No painel fixado, **🔎 Consultar solicitação** exibe o pedido mais recente em uma resposta efêmera, visível apenas para quem clicou, no idioma salvo. Confirmações de envio, avisos de pendência, erros e confirmações individuais da equipe também usam respostas efêmeras nativas do Discord. O Corvo não publica resultados no canal nem envia DMs. Motivos e dados da avaliação ficam restritos à equipe. A saída do servidor ou a morte permanente cancela pedidos pendentes. Após uma falha, o Corvo confere o cargo antes de concluir a decisão e retoma atualizações administrativas pendentes. A equipe pode consultar a mensagem original para verificar o estado do pedido.

### Saída e retorno

Ao sair, ser expulso ou banido, o jogador perde a ficha ativa, o rascunho, a preferência de idioma e as duas cópias administrativas do cadastro. Ao retornar, deve selecionar o idioma e começar um novo registro. Aulas, avisos, históricos acadêmicos e auditorias de PD ficam preservados.

O Corvo compara a entrada atual com o vínculo salvo. Quando alguém falta na listagem, faz uma consulta individual ao Discord antes de excluir. Erros de rede, falta de permissão e listas incompletas não comprovam saída.

## Aulas e calendário

Ao agendar, alterar ou cancelar uma aula pelo painel, o Corvo envia um único `@here` acima do aviso bilíngue em 📅・calendário-acadêmico. Os avisos no calendário são temporários. A partir do horário de início, o Corvo apaga somente os próprios avisos vinculados à aula. Se houver remarcação, vale o novo horário. Em cancelamentos, vale o último horário agendado. O painel semanal e os avisos nas escolas continuam no lugar. Lembretes, consultas, reinicializações, deploys e salvamentos sem mudanças não acionam essa menção.

O bot precisa de permissão para mencionar todos no calendário. O campo `versao_notificada` reserva cada alteração antes do envio. Se o Discord falhar após a reserva, confira o canal e os logs. O Corvo evita repetir a menção automaticamente.

- **Equipe acadêmica** — no [painel de planejamento](https://discord.com/channels/1581867137860108483/1581897848654536804/1582159756368412765), use **Agendar aula** ou **Consultar agenda**. Informe tema, escola, data (`DD/MM/AAAA`) e hora (`HH:MM`, Brasília). O professor é identificado automaticamente.
- **Edição e cancelamento** — professores gerenciam as próprias aulas. Conselheiros, Arquimago e Staff podem gerenciar todas. O sistema impede conflitos de horário para a mesma escola ou professor.
- **Avisos** — o Corvo publica mudanças no canal da escola e programa um lembrete para 30 minutos antes, quando esse horário ainda está no futuro. A fila é persistente e depende do serviço em execução para enviar os avisos.
- **Calendário** — a mensagem pública mostra a semana de segunda a sexta, em ordem de horário. Os botões permitem consultar outras semanas em uma resposta individual sem mudar a visão dos demais.

## Comandos e permissões

| Comando em português | Quem pode usar | Resultado |
|---|---|---|
| `/corvo` | Membros | Confirma se o bot responde. |
| `/registro pendentes` | Staff | Exibe totais e lista paginada. O percentual considera apenas humanos obrigados a se registrar. |
| `/cargo adicionar membro cargo` | Equipe autorizada | Atribui o cargo escolhido. |
| `/cargo remover membro cargo` | Equipe autorizada | Retira o cargo escolhido. |
| `/pd jogador motivo` | Staff | Exibe uma confirmação privada para encerrar a identidade atual. |
| `/aviso` | Staff, Arquimago ou Conselheiro | Abre o formulário e a prévia de um comunicado em dois idiomas. |
| `/clear horas` | Staff | Apaga mensagens das últimas 1 a 336 horas no canal atual. Confira o período antes de confirmar. |

### Morte permanente e avisos

Apenas o cargo Staff (`1581897774822068396`) autoriza `/pd`. Staff, Arquimago e Conselheiro podem usar `/aviso`. O Corvo verifica o cargo ao iniciar e ao confirmar. Apenas o autor pode confirmar ou cancelar. A confirmação expira em três minutos e deixa de valer se o bot reiniciar.

- **PD** — selecione o jogador, informe o motivo e confira nome, raça e conta antes de confirmar. A operação é irreversível. Encerra a ficha atual, remove as cópias administrativas, limpa o apelido e libera outro registro. O idioma, as escolas e os cargos acadêmicos permanecem. A pendência volta para quem não é Staff. A auditoria bilíngue fica no arquivo do Conselho.
- **Avisos** — escreva título e mensagem em português e em espanhol. Confira as duas versões na prévia. O Corvo publica cada texto no canal correspondente, sem tradução automática. Se uma entrega falhar, aguarde a nova tentativa automática antes de abrir outra publicação.
- **Acesso** — todos podem ler os dois canais de avisos. Staff, Arquimago, Conselheiro e Corvo podem publicar. Administradores ignoram as restrições de canal, mas os comandos exigem os cargos indicados.
- **Boas-vindas** — o Corvo fixa um painel por idioma e salva os IDs em `public.corvo_canais_avisos`. Na inicialização, atualiza os textos alterados e recria mensagens ausentes.

### Alterar cargos

Pelo comando, selecione **membro** e **cargo** nos campos do Discord. A confirmação é individual. As alterações de cargos acadêmicos são registradas na auditoria. Para editar pelo perfil, clique com o botão direito no membro, abra **Cargos** e marque ou desmarque o cargo. A edição manual segue as permissões e a hierarquia do Discord.

| Função | Alcance de `/cargo` |
|---|---|
| Professor | Visitante, Ouvinte, Estudante, graus e escolas. |
| Conselheiro | Os anteriores, mais Professor e Pesquisador. |
| Arquimago | Os anteriores, mais Conselheiro. |
| Staff | Cargos não gerenciados por integrações, respeitando a hierarquia do bot. O gerenciamento de idiomas pelo comando também exige Administrador. |

A indicação de Candidato a Arquimago é exclusiva da Staff. Pesquisador e Estudante, por si sós, não dão acesso ao comando.

### Regras automáticas

- Sem outra posição acadêmica, o membro recebe **Visitante**, inclusive após a remoção manual de Ouvinte ou do próprio Visitante. O Corvo também verifica essa regra na inicialização. Staff, membros pendentes ou suspensos e bots ficam de fora.
- **Ouvinte** substitui Visitante. O idioma, a pendência de registro e os cargos auxiliares são preservados.
- Ao matricular um membro manualmente, atribua **Estudante**. O Corvo retira Visitante ou Ouvinte e atribui **Novato** se faltar graduação.
- Cada membro mantém apenas o maior grau entre **Mestre > Especialista > Adepto > Aprendiz > Novato**. Basta atribuir o grau superior pelo perfil ou por `/cargo`. Para rebaixar, remova o grau atual antes de atribuir o inferior. O Corvo confere duplicações na inicialização, na revisão periódica e na devolução dos cargos retidos.
- **Pesquisador** é uma função adicional. Professor, Conselheiro e Arquimago recebem **Mestre**. O código mantém Professor para Conselheiro e Arquimago, que se substituem entre si.
- A retirada de um cargo principal pode ativar o retorno ao nível anterior. Confira o perfil antes de fazer outra alteração.
- Use **Castigo** no Discord para suspender, ajustar a duração ou liberar alguém. Para uma suspensão manual sem prazo, adicione **⛓️・Suspenso** no perfil do membro e retire o cargo para encerrar. Isso restringe o acesso pelos cargos e não inicia um castigo nativo. Se o castigo começar depois de uma suspensão manual, o cargo continuará após o prazo. Se você retirar o cargo durante um castigo ativo, o Corvo o recoloca até o fim do castigo. A devolução exige ficha concluída, fim do castigo e ausência de suspensão manual. Se houver PD, conclua a nova ficha. Quem sai e retorna começa uma nova sessão, sem herdar cargos da anterior. As permissões dos canais continuam sob controle da administração.
- Cada pessoa mantém uma preferência de idioma. O Corvo consulta a auditoria para distinguir mudanças administrativas de alterações indevidas. Se um administrador retirar o idioma sem substituí-lo, o membro deve escolher novamente.
- Na entrada, o Corvo aguarda o registro para liberar Visitante quando não houver outra posição e registra o resultado em 📥・entradas. Na saída, registra os cargos disponíveis e a permanência em 📤・saídas antes da limpeza do cadastro.

## Instalação e operação

### Requisitos

Use Node.js 24.x, npm, discord.js 14 e PostgreSQL. No [Discord Developer Portal](https://discord.com/developers/applications), habilite **Server Members Intent**. O cliente usa `Guilds` e `GuildMembers`.

O bot precisa visualizar canais, ler histórico e auditoria, enviar mensagens, incorporar links, gerenciar canais, mensagens, cargos e apelidos, além de fixar os painéis. Posicione seu cargo acima dos cargos que precisa gerenciar. O Discord pode impedir a alteração do apelido do proprietário ou de membros acima do bot.

### Configuração local

Na raiz do projeto, instale as versões do arquivo de dependências. Exemplo em PowerShell para a primeira configuração, preservando um arquivo local existente.

```powershell
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Preencha o arquivo local. Acrescente `DATABASE_URL`, que não consta no modelo atual.

| Variável | Uso |
|---|---|
| `DISCORD_TOKEN` | Token privado do bot. |
| `APPLICATION_ID` | ID da aplicação usado por scripts auxiliares. |
| `GUILD_ID` | ID do servidor do Colégio. |
| `DATABASE_URL` | Conexão PostgreSQL do Supabase. |
| `PORT` | Porta HTTP, com padrão 10000. |
| `RAILWAY_GIT_COMMIT_SHA` | Preenchida pela Railway para identificar o commit publicado. |

Nunca versione credenciais ou o arquivo `.env`. [db.js](db.js) usa [supabase-ca.crt](supabase-ca.crt) para validar TLS. Antes de usar outro banco, revise o certificado e os papéis PostgreSQL `anon` e `authenticated` referenciados nas migrações.

### Banco de dados e inicialização

Para preparar o esquema inicial e gravar a configuração do servidor, execute `node migrate.js`. Na inicialização, os módulos também aplicam as respectivas migrações. A conexão deve permitir criar os objetos necessários.

| Módulo | Responsabilidade e persistência |
|---|---|
| [index.js](index.js) | Cliente Discord, comandos de cargos e limpeza, menu de escolas e saúde HTTP. |
| [exclusive-roles.js](exclusive-roles.js) | Compatibilidade acadêmica e fila de alterações por membro. |
| [role-hold.js](role-hold.js) | Guarda os cargos em `corvo.character_sessions.held_roles` antes da retirada e confirma a devolução no Discord antes de limpar a lista. Ative `holds_enabled` na configuração do servidor após retirar versões antigas. Evite alterar cargos acadêmicos durante a retenção, pois vale a lista original. |
| [timeout-role.js](timeout-role.js) | Registra a atribuição automática em `corvo.character_sessions.timeout_role` e sincroniza Suspenso com o Discord na inicialização, nos eventos e a cada hora. Confere novamente o prazo antes da remoção. Requer Gerenciar Cargos e posição acima de Suspenso. |
| [admission.js](admission.js) e [admission.sql](admission.sql) | Histórico, ficha no momento do pedido e decisões em `public.corvo_admissoes`. O painel fica em `corvo.registration_config.admission_panel`. |
| [races.js](races.js) | Lista oficial e correspondências antigas. Execute `node normalize-races.js` para revisar e acrescente `--apply` para normalizar somente a raça das fichas reconhecidas em uma transação. |
| [pre-entry.js](pre-entry.js) | Atribuição e remoção do cargo Registro Pendente, sem editar permissões de membros. |
| [channel-roles.js](channel-roles.js) | Atualizações pontuais dos cargos gerenciados nos avisos e no calendário. As regras individuais existentes e as regras manuais do cargo Registro Pendente ficam fora da sincronização. |
| [member-audit.js](member-audit.js) | Auditoria de entradas e saídas e atribuição de Visitante. |
| [language.js](language.js) e [language.sql](language.sql) | Preferências em `public.corvo_idiomas`, IDs dos cargos e painel em `public.corvo_idiomas_config`. |
| [i18n](i18n/index.js) | Catálogos [pt-BR](i18n/locales/pt-BR.json) e [es](i18n/locales/es.json). Chaves ausentes geram aviso e usam português como alternativa. |
| [registration.js](registration.js) e [registration.sql](registration.sql) | Fichas e etapas em `corvo.characters`, canais e painel em `corvo.registration_config`. |
| [agenda.js](agenda.js) e [agenda.sql](agenda.sql) | Aulas, fila de avisos e painéis em `corvo_aulas`, `corvo_avisos` e `corvo_painel`. |
| [calendar.js](calendar.js) | Calendário semanal calculado com os mesmos registros da agenda. |
| [character-lifecycle.js](character-lifecycle.js) e [SQL](character-lifecycle.sql) | Vínculos e limpeza recuperável em `corvo.character_sessions` e `corvo.character_cleanup`. |
| [permanent-death.js](permanent-death.js) e [staff-actions.js](staff-actions.js) | Confirmação, autorização e histórico independente em `public.corvo_pd`. |
| [announcements.js](announcements.js) e [SQL](announcements.sql) | Canais e entregas em `public.corvo_canais_avisos` e `public.corvo_comunicados`. |

Execute `npm start` para iniciar o bot. **Evite uma segunda instância com o token de produção enquanto a Railway estiver ativo.** A inicialização pode registrar comandos, publicar painéis e sincronizar cargos reais. Para usar outro servidor, revise os IDs e as verificações de servidor em todos os módulos antes de iniciar. Trocar apenas `GUILD_ID` é insuficiente.

## Testes

```powershell
npm.cmd test
```

A suíte verifica sintaxe, compatibilidade de cargos, agenda, calendário, registro, pré-entrada, admissão, idiomas, entradas, saídas, PD e avisos. Sem `AGENDA_TEST_DB`, os testes de integração com PostgreSQL são ignorados. Para executar a suíte completa, use um banco de testes com permissão para criar esquemas e com os papéis `anon` e `authenticated`. Exemplo em uma sessão PowerShell com a conexão de teste já definida em `TEST_DATABASE_URL`.

```powershell
$env:AGENDA_TEST_DB = $env:TEST_DATABASE_URL
npm.cmd test
```

As integrações usam esquemas isolados e desfazem as transações. Confira o total de testes ignorados. Mudanças nos fluxos do Discord também exigem validação com uma conta de teste.

## GitHub Actions e Railway

Antes de cada push, atualize este README com as mudanças da entrega e confira a versão em `index.js`. Inclua a documentação no mesmo envio. A integração contínua verifica a alteração do README e a versão a cada push na main.

1. [Corvo CI](.github/workflows/ci.yml) executa os testes em Node.js 24 e PostgreSQL 16 em pull requests, envios para `main` e execuções manuais.
2. A Railway publica a partir de `main`. Confira o commit e o estado do deploy no serviço Corvo-de-Winterhold em produção.
3. Verifique nos logs a conexão com o Discord e o banco, o registro dos comandos e a reconciliação de cargos.

O endpoint interno `/health` informa o estado do bot. HTTP 200 indica conexão com Discord, registro dos comandos principais e resposta do banco. HTTP 503 indica serviço degradado. Para validar a publicação, confira também `agenda`, `calendar`, `registration`, `languages` e `announcements`. Todos devem estar ativos. O campo `build` identifica a versão do código e `commit` mostra os sete primeiros caracteres da revisão em execução.

## Licença

O [package.json](package.json) declara a licença ISC.
