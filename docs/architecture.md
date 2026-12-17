# Arquitetura e operação

O processo CommonJS em index.js conecta o gateway Discord, o servidor HTTP e o pool PostgreSQL. Os módulos instalam seus listeners na mesma instância. Manter o monólito evita coordenação entre réplicas e múltiplas execuções dos agendadores.

- domain/access.js define os cargos, a ordem das graduações e as concessões de /cargo. A camada Discord valida servidor, ator, destino e cargos gerenciados antes da mutação. exclusive-roles.js serializa reconciliações por membro. timeout-role.js e role-hold.js cuidam dos bloqueios temporários.
- registration.js, language.js, admission.js, character-lifecycle.js e permanent-death.js coordenam cadastro, preferência, decisões e encerramento. infra/members.js compartilha apenas paginações em andamento por servidor. Falhas descartam a promessa. A consulta de idioma dispensa a leitura de fichas.
- agenda.js revalida o autor ao gravar. calendar.js apresenta o calendário. i18n mantém as traduções. Os painéis existentes preservam sua apresentação.
- db.js valida TLS com a CA do projeto e limita o pool a cinco conexões. Use parâmetros para valores, transações para operações compostas e nomes SQL controlados pelo código. Não aplique migrações de teste ao Supabase.

## Operação

Verifique a build e o commit em /health, a conexão do gateway, o registro dos comandos e a disponibilidade do banco. Investigue respostas 503 e o estado de cada módulo. Em erros de permissão, confira a hierarquia e o proprietário do servidor antes de alterar privilégios. Os novos eventos estruturados registram nível, horário, operação e código numérico, sem payloads. O encerramento tem limite de dez segundos.

Para reverter, interrompa a publicação problemática, selecione na Railway o último deploy aprovado e confirme a saúde e o commit restaurados. Reverta o código em uma nova branch com git revert, atualize a documentação e repita o CI. Esta entrega não muda o esquema. Nunca restaure um banco automaticamente para reverter código.
