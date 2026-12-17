# Publicações do Corvo de Winterhold

Atualize o README.md em português antes de cada push ou nova publicação. Inclua a atualização no mesmo envio das mudanças.

- Descreva o que mudou para jogadores, Staff ou manutenção e corrija instruções desatualizadas.
- Confira se a versão documentada corresponde a BUILD_NUMBER em index.js.
- Antes do push, verifique se o diff da entrega inclui README.md.
- A hospedagem ativa é a Railway. Não reative o Render.

## Engenharia e entrega

- Aplique revisão sênior, Clean Code, SOLID, DRY, KISS e YAGNI. Prefira refatorações incrementais, padrões consistentes e regras de domínio centralizadas.
- Preserve regras acadêmicas, dados e contratos. Use segurança por padrão, menor privilégio, validação na ação e permissões por cargo. Nunca exponha credenciais.
- Cubra regressões com testes automatizados isolados. Revise concorrência, desempenho, SQL, logs, falhas e rollback. Execute análise estática, formatação, tipos, cobertura e auditoria conforme CONTRIBUTING.md.
- Atualize a build, o CHANGELOG.md e por último o README.md sem links nem IDs. Revise o diff. Valide o Quality Gate, o commit na Railway e os logs. Não contorne verificações nem publique builds reprovadas.
