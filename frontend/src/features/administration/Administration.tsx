import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Divider,
  FormControlLabel,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import ArrowForward from '@mui/icons-material/ArrowForward';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ShieldOutlined from '@mui/icons-material/ShieldOutlined';
import { Panel } from '../../components/Shared';
import { Directory } from './Directory';
import {
  Approval,
  Connections,
  History,
  Read,
  roles,
  type Request,
  type LinkHealth,
  type Log,
  type Staff,
} from './shared';

const sections = {
  overview: 'Visão geral',
  users: 'Usuários',
  roles: 'Perfis e permissões',
  banks: 'Integrações bancárias',
  ai: 'Inteligência artificial',
  audit: 'Auditoria',
  policy: 'Configurações gerais',
};
type Section = keyof typeof sections;
const permissions = [
  ['Usar as próprias finanças', 4],
  ['Consultar cadastros e conexões', 3],
  ['Convidar e gerenciar usuários comuns', 2],
  ['Acompanhar IA e auditoria', 2],
  ['Gerenciar perfis administrativos', 1],
  ['Mudar configurações gerais', 1],
  ['Ver finanças de terceiros', 0],
] as const;
type Summary = {
  total: number;
  enabled: number;
  blocked: number;
  recent: number;
  links: number;
  pending: number;
  logged: number;
  queued?: number;
};
type Policy = { allow_signup: boolean; allow_invites: boolean; signupAvailable: boolean; revision: number };
type Intelligence = {
  responses: number;
  models: number;
  retrievals: number;
  failures: number;
  configured: boolean;
  reused: number;
  rag: number;
  llm: number;
  unresolved: number;
  opted: number;
  queued: number;
};
function Matrix() {
  const [role, setRole] = useState(0);
  return (
    <Panel
      title="Quem pode fazer o quê?"
      subtitle="Os perfis controlam a administração. Cada pessoa mantém suas próprias finanças."
    >
      <TextField
        select
        label="Comparar permissões"
        value={role}
        onChange={(e) => setRole(Number(e.target.value))}
        fullWidth
        sx={{ display: { md: 'none' }, mt: 1 }}
      >
        {Object.values(roles).map((s, i) => (
          <MenuItem key={s} value={i}>
            {s}
          </MenuItem>
        ))}
      </TextField>
      {[['Permissão', -1] as const, ...permissions].map(([label, n]) => (
        <Box
          key={label}
          sx={{
            display: 'grid',
            alignItems: 'center',
            gap: 1,
            gridTemplateColumns: { xs: '1fr 44px', md: 'minmax(175px,2fr) repeat(4,1fr)' },
            borderBottom: 1,
            borderColor: 'divider',
            py: 1.6,
          }}
        >
          <Typography variant="body2" fontWeight={n < 0 ? 700 : 500}>
            {label}
          </Typography>
          {Object.values(roles).map((s, i) => (
            <Box
              key={s}
              sx={{
                display: { xs: role === i ? 'flex' : 'none', md: 'flex' },
                justifyContent: 'center',
                fontWeight: 650,
                fontSize: 13,
              }}
            >
              {n < 0 ? (
                <Box sx={{ display: { xs: 'none', md: 'block' } }}>{s}</Box>
              ) : i < n ? (
                <CheckRounded aria-label="Permitido" color="success" />
              ) : (
                <span aria-label="Sem permissão">—</span>
              )}
            </Box>
          ))}
        </Box>
      ))}
      <Typography variant="body2" color="text.secondary" mt={2}>
        Somente o proprietário pode trocar perfis em Usuários. O próprio acesso e o proprietário ficam
        protegidos.
      </Typography>
    </Panel>
  );
}
function Settings({ value, ask }: { value: Policy; ask: (r: Request) => void }) {
  const [signup, setSignup] = useState(value.allow_signup),
    [invites, setInvites] = useState(value.allow_invites);
  return (
    <Panel
      title="Entrada de pessoas"
      subtitle="Regras gerais de cadastro. As preferências individuais de IA continuam com cada titular."
    >
      <Stack alignItems="start" gap={2}>
        <FormControlLabel
          label="Aceitar novos cadastros públicos"
          control={
            <Switch
              checked={value.signupAvailable && signup}
              onChange={(e) => setSignup(e.target.checked)}
              disabled={!value.signupAvailable}
            />
          }
        />
        {!value.signupAvailable && (
          <Typography variant="body2">
            O servidor mantém o cadastro público fechado. O painel não pode abrir esse acesso.
          </Typography>
        )}
        <Divider flexItem />
        <FormControlLabel
          label="Permitir convites individuais"
          control={<Switch checked={invites} onChange={(e) => setInvites(e.target.checked)} />}
        />
        <Typography variant="body2">
          Cada convite vale 24 horas e cria apenas o perfil Usuário. Desativar cancela todos os convites em
          aberto.
        </Typography>
        <Button
          variant="contained"
          disabled={signup === value.allow_signup && invites === value.allow_invites}
          onClick={() =>
            ask({
              title: 'Salvar configurações',
              info:
                'Cadastro público ' +
                (value.signupAvailable && signup ? 'aberto' : 'fechado') +
                '. ' +
                (invites ? 'Convites permitidos.' : 'Convites pendentes serão cancelados.'),
              path: 'policy',
              body: { signup, invites, revision: value.revision },
              success: 'Configurações salvas.',
            })
          }
        >
          Salvar configurações
        </Button>
      </Stack>
    </Panel>
  );
}
function Audit() {
  const [page, set] = useState(0);
  return (
    <Panel title="Histórico administrativo" subtitle="Ações concluídas, em horário de Brasília.">
      <Read<Log[]> path={'audit?page=' + page}>
        {(rows) => (
          <>
            <History rows={rows} />
            <Stack direction="row" gap={1} mt={2}>
              <Button disabled={!page} onClick={() => set(page - 1)}>
                Anterior
              </Button>
              <Button disabled={rows.length < 20} onClick={() => set(page + 1)}>
                Próxima
              </Button>
            </Stack>
          </>
        )}
      </Read>
    </Panel>
  );
}
export function Administration({ profile }: { profile: Staff }) {
  const [params, setParams] = useSearchParams();
  const [request, ask] = useState<Request>(),
    [notice, setNotice] = useState('');
  const allowed = (Object.keys(sections) as Section[]).filter((s) =>
    s === 'policy' ? profile.role === 'OWNER' : ['ai', 'audit'].includes(s) ? profile.role !== 'SUPPORT' : true,
  );
  const section = (params.get('section') ?? 'overview') as Section;
  function go(key: Section) {
    const next = new URLSearchParams(params);
    next.set('section', key);
    setParams(next);
  }
  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto' }}>
      <Stack direction="row" gap={1.5} alignItems="center" mb={2.5}>
        <Box flex={1}>
          <Typography component="h1" variant="h4">
            Administração
          </Typography>
          <Stack direction="row" gap={0.6} alignItems="center" color="text.secondary" mt={0.6}>
            <ShieldOutlined fontSize="small" />
            <Typography variant="body2">{roles[profile.role]}</Typography>
          </Stack>
        </Box>
      </Stack>
      <Tabs
        value={allowed.includes(section) ? section : false}
        onChange={(_, k) => go(k)}
        variant="scrollable"
        scrollButtons="auto"
        aria-label="Seções administrativas"
        sx={{
          display: { xs: 'none', md: 'flex' },
          mb: 3,
          borderBottom: 1,
          borderColor: 'divider',
          '& .MuiTab-root': { px: 1.5, textTransform: 'none' },
        }}
      >
        {allowed.map((k) => (
          <Tab key={k} value={k} label={sections[k]} />
        ))}
      </Tabs>
      <TextField
        select
        fullWidth
        label="Seção"
        value={allowed.includes(section) ? section : ''}
        onChange={(e) => go(e.target.value as Section)}
        sx={{ display: { md: 'none' }, mb: 2 }}
      >
        {allowed.map((k) => (
          <MenuItem key={k} value={k}>
            {sections[k]}
          </MenuItem>
        ))}
      </TextField>
      {!allowed.includes(section) ? (
        <Alert severity="warning">Seção indisponível para este perfil.</Alert>
      ) : section === 'overview' ? (
        <Read<Summary> path="overview">
          {(s) => (
            <Stack gap={2.5}>
              <Paper
                variant="outlined"
                sx={{ p: { xs: 2.5, md: 3.5 }, bgcolor: '#102342', color: '#fff', border: 0 }}
              >
                <Typography fontWeight={600} color="#bcd5ff">
                  Contas de acesso
                </Typography>
                <Typography variant="h4" component="h2" mt={1}>
                  {s.enabled} de {s.total} com acesso ativo
                </Typography>
                <Typography mt={1.2} color="#dbe7ff">
                  {s.recent} {s.recent === 1 ? 'novo cadastro' : 'novos cadastros'} neste mês · {s.blocked}{' '}
                  {s.blocked === 1 ? 'bloqueado' : 'bloqueados'} · {s.logged} com login nos últimos 30 dias
                </Typography>
                <Button
                  endIcon={<ArrowForward />}
                  onClick={() => go('users')}
                  sx={{
                    mt: 2.5,
                    bgcolor: '#fff',
                    color: '#173b80',
                    px: 2.5,
                    '&:hover': { bgcolor: '#e2edff' },
                  }}
                >
                  Gerenciar usuários
                </Button>
              </Paper>
              <Panel
                title="Acompanhamento"
                subtitle="Situação dos serviços, sem consultar o banco do usuário ou chamar a IA."
              >
                {(
                  [
                    [
                      'banks',
                      'Conexões bancárias',
                      s.links + (s.links === 1 ? ' vínculo' : ' vínculos'),
                      s.pending + ' para conferir',
                    ],
                    ['ai', 'Fila de categorização', 'Usuários aguardando processamento', String(s.queued)],
                    ['audit', 'Últimas alterações', 'Acessos e configurações', 'Ver histórico'],
                  ] as const
                )
                  .filter(([key]) => allowed.includes(key))
                  .map(([key, title, sub, value]) => (
                    <ButtonBase
                      key={key}
                      onClick={() => go(key)}
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        textAlign: 'left',
                        width: '100%',
                        gap: 1.5,
                        py: 2,
                        borderTop: 1,
                        borderColor: 'divider',
                        flexWrap: 'wrap',
                        '&:focus-visible': { outline: '2px solid' },
                      }}
                    >
                      <Box>
                        <Typography fontWeight={650}>{title}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {sub}
                        </Typography>
                      </Box>
                      <Stack direction="row" alignItems="center" color="primary.main" gap={1}>
                        <Typography fontWeight={650} variant="body2">
                          {value}
                        </Typography>
                        <ArrowForward fontSize="small" />
                      </Stack>
                    </ButtonBase>
                  ))}
              </Panel>
            </Stack>
          )}
        </Read>
      ) : section === 'users' ? (
        <Directory profile={profile} ask={ask} />
      ) : section === 'roles' ? (
        <Matrix />
      ) : section === 'banks' ? (
        <Panel
          title="Integrações bancárias"
          subtitle="Uma linha por conta vinculada. Leituras com mais de 48 horas merecem conferência."
        >
          <Read<LinkHealth[]> path="integrations">{(rows) => <Connections rows={rows} />}</Read>
        </Panel>
      ) : section === 'ai' ? (
        <Read<Intelligence> path="ai">
          {(s) => (
            <Panel
              title="Categorização automática"
              subtitle={
                s.configured
                  ? 'Processamento na nuvem configurado.'
                  : 'Processamento automático na nuvem desativado neste ambiente.'
              }
            >
              <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 1, my: 2 }}>
                <Typography fontWeight={700}>Respostas do serviço de categorias neste mês</Typography>
                <Typography mt={1}>
                  {s.responses} válidas · {s.models} com uso de LLM · {s.retrievals} pelo RAG · {s.failures}{' '}
                  falhas
                </Typography>
                <Typography variant="body2" color="text.secondary" mt={1}>
                  Contagem agregada desde a ativação do monitoramento. Não inclui cota ou cobrança da Groq.
                </Typography>
              </Box>
              {(
                [
                  ['Perfis com a opção ativada', s.opted],
                  ['Perfis na fila', s.queued],
                  ['Regras, histórico e memória', s.reused],
                  ['Busca por semelhança (RAG)', s.rag],
                  ['Decisões do modelo (LLM)', s.llm],
                  ['Tentativas sem categoria', s.unresolved],
                ] as const
              ).map(([label, n]) => (
                <Stack
                  key={label}
                  justifyContent="space-between"
                  direction="row"
                  py={1.6}
                  gap={2}
                  borderBottom={1}
                  borderColor="divider"
                >
                  <Typography>{label}</Typography>
                  <Typography fontWeight={700}>{n}</Typography>
                </Stack>
              ))}
              <Typography mt={2} variant="body2" color="text.secondary">
                Métodos registrados nos lançamentos bancários e nas compras de cartão atuais. Essas contagens
                não medem chamadas, tokens ou custo do provedor.
              </Typography>
            </Panel>
          )}
        </Read>
      ) : section === 'audit' ? (
        <Audit />
      ) : (
        <Read<Policy> path="policy">{(p) => <Settings key={p.revision} value={p} ask={ask} />}</Read>
      )}
      {request && (
        <Approval
          request={request}
          close={(msg) => {
            ask(undefined);
            if (msg) setNotice(msg);
          }}
        />
      )}
      <Snackbar open={!!notice} message={notice} autoHideDuration={4500} onClose={() => setNotice('')} />
    </Box>
  );
}
