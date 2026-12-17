# Segurança

Relate vulnerabilidades em privado ao mantenedor, pelo recurso de relato privado do GitHub quando disponível. Inclua a versão, o impacto e uma reprodução mínima em ambiente isolado. Não publique fichas, identificadores pessoais, tokens ou URLs de conexão.

A versão suportada é a última build aprovada em produção. Use apenas os intents necessários e permissões por cargo. Credenciais ficam nas variáveis privadas da Railway. Use um banco descartável nos testes. Nunca compartilhe os segredos de produção com jobs de pull request.

Em caso de vazamento, suspenda a publicação, revogue e substitua a credencial na origem, atualize o ambiente, confira os logs de uso e repita a varredura. Remover uma linha do histórico não revoga uma credencial. Qualquer reescrita exige autorização.

O Gitleaks ignora uma única ocorrência histórica em .env.example. O campo de token estava vazio e a linha seguinte continha um ID público. Reavalie cada novo alerta. Não ignore arquivos inteiros.

Antes de liberar a main, confirme no GitHub as proteções de branch, secret scanning, push protection e alertas de dependências. O arquivo do Dependabot configura atualizações periódicas. As opções administrativas são independentes.
