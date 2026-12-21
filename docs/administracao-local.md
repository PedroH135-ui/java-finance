# Administração do Java Finance

Etapa local para revisão. A autorização cobre desenvolvimento e teste com dados fictícios. Nenhum perfil real deve ser alterado durante esta etapa.

## Navegação

Abra `/#/administration` com um perfil autorizado. No celular, use o menu do topo e o seletor de seção. O botão Voltar preserva o contexto ao fechar o detalhe. Use a busca da lista para localizar nome ou e-mail, filtre por perfil e situação e selecione um cadastro. O perfil Usuário não tem acesso à área.

| Perfil | Alcance |
| --- | --- |
| Proprietário | Todas as seções, configurações e atribuição de Administrador, Suporte ou Usuário |
| Administrador | Consulta, convites, bloqueio, reativação, liberação de recuperação e encerramento de sessões de usuários comuns, auditoria e IA |
| Suporte | Visão geral, diretório com e-mail mascarado, comparação de perfis e situação das conexões |
| Usuário | Somente seu espaço pessoal |

As consultas administrativas expõem metadados de acesso e estado das conexões. Não retornam saldo, extrato, conta bancária, payload do provedor ou segredos. Alterações administrativas pedem a senha de quem executa. Cada conta continua usando suas próprias finanças. Não existe função de entrar como outra pessoa. O bloqueio de acesso não cancela contratos, consentimentos ou sincronizações do banco.

## Operação

- Cadastro público depende simultaneamente da autorização do servidor e da política do painel. Convites são independentes e nascem desligados. Ativar convites permite gerar um código por e-mail, válido por 24 horas, de uso único. Entrega manual por canal privado, sem disparo de e-mail. O destinatário escolhe **Tenho um convite** no login. Todo convite cria Usuário.
- Em **Configurações** o titular de perfil Usuário pode preparar um código pessoal. Para recuperar o acesso, a administração libera uma janela de 15 minutos. O titular usa **Recuperar com código**. Não compartilhar esse código com o suporte. Após uso, gerar outro. Perfis administrativos não usam esse fluxo.
- Alterar perfil ou bloquear invalida as sessões e os convites emitidos pelo cadastro. A versão da credencial é conferida em cada requisição. As sessões contabilizadas vêm do Spring Session JDBC nos perfis cloud e admin-demo. Último login começa a ser medido após a atualização.
- O painel bancário lê o estado local. Falhas e dados com mais de 48 horas são avisos. A leitura da tela não solicita sincronização. A auditoria reúne ações administrativas concluídas, com histórico paginado.
- A área de IA distingue métodos presentes nos registros e respostas recebidas pelo Java no mês de Brasília. A V24 guarda apenas totais diários agregados, sem identificação. São métricas operacionais de melhor esforço. A medição pode perder eventos se o serviço encerrar antes da gravação. Não equivale à fatura, à cota ou às chamadas cobradas pelo provedor.

## Validação e publicação futura

Usar PostgreSQL descartável de loopback, sem chaves externas. Executar Maven verify com TestDatabase, build, lint e testes do frontend. O teste `frontend/e2e/administration-local.spec.ts` é exclusivo para a demonstração com sete cadastros fictícios na porta 4192. Ele depende de E2E_URL local e ADMIN_DEMO_PASSWORD fornecida fora do repositório. Ele bloqueia e reativa uma conta de teste.

1. Após aprovação, conferir o estado de produção e a numeração de migrações, verificar recuperação e validar V23 e V24 em branch isolada. Não iniciar Java apontado ao banco real para fazer teste.
2. A V23 inicia todo cadastro como Usuário. Nunca escolher o proprietário pelo primeiro login, por nome, por posição no banco ou por um e-mail fixado no código.
3. Confirmar o UUID e o e-mail do titular a partir da identidade autenticada em canal privado. Executar uma única vez `scripts/admin-bootstrap-owner.sql` via psql, fornecendo owner_id e owner_email privadamente. O procedimento recusa identidade divergente, conta bloqueada, perfil privilegiado ou proprietário já definido. Exige novo login. Não versionar valores reais.
4. Conferir os quatro perfis e as restrições da API. Verificar integridade financeira antes e depois. Bloqueio de acesso e permissões dependem desta versão da API. Para rollback, manter o schema e as proteções de acesso. Não retornar ao backend antigo indiscriminadamente, pois ele ignora bloqueios. Em incidente, restringir o acesso até restaurar uma versão que aplique as regras.
