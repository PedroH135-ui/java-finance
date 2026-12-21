import { useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  ButtonBase,
  Divider,
  Drawer,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Close from '@mui/icons-material/Close';
import PersonAddAlt1Outlined from '@mui/icons-material/PersonAddAlt1Outlined';
import {
  Read,
  roles,
  date,
  Connections,
  History,
  type Request,
  type Role,
  type Staff,
  type LinkHealth,
  type Log,
} from './shared';

type Row = {
  id: string;
  name: string;
  email: string;
  role: Role;
  blocked: boolean;
  created_at: string;
  last_login_at: string | null;
};
type Details = { sessions?: number | null; recoverable?: boolean; links: LinkHealth[]; events?: Log[] };
type Invites = { enabled: boolean; pending: { email: string; expires_at: string }[] };
type Ask = (r: Request) => void;
const grid = {
  display: 'grid',
  alignItems: 'center',
  gap: 1.5,
  gridTemplateColumns: { xs: 'minmax(0,1fr) auto 18px', md: 'minmax(0,2fr) 130px 92px 132px 20px' },
};
const wide = { display: { xs: 'none', md: 'block' } };
function InviteForm({ ask }: { ask: Ask }) {
  const [email, setEmail] = useState(''),
    [open, setOpen] = useState(false);
  return (
    <Read<Invites> path="invites">
      {(s) =>
        s.enabled ? (
          <Box>
            <Button
              variant="contained"
              startIcon={<PersonAddAlt1Outlined />}
              onClick={() => setOpen(!open)}
              aria-expanded={open}
            >
              Convidar usuário
            </Button>
            {open && (
              <Paper variant="outlined" sx={{ mt: 1.5, p: 2 }}>
                <Stack
                  component="form"
                  direction={{ xs: 'column', sm: 'row' }}
                  gap={1.5}
                  onSubmit={(e) => {
                    e.preventDefault();
                    ask({
                      title: 'Criar convite',
                      info:
                        email +
                        ' receberá acesso de Usuário. Compartilhe o código pessoalmente. Gerar outro substitui o convite anterior.',
                      path: 'invites',
                      body: { email, revoke: false },
                      success: 'Convite criado.',
                    });
                  }}
                >
                  <TextField
                    fullWidth
                    size="small"
                    label="E-mail do convite"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <Button type="submit" sx={{ flexShrink: 0 }}>
                    Gerar código
                  </Button>
                </Stack>
                {s.pending.map((v) => (
                  <Stack key={v.email} direction="row" alignItems="center" flexWrap="wrap" gap={1} mt={1}>
                    <Typography variant="body2" flex={1} sx={{ overflowWrap: 'anywhere' }}>
                      {v.email} · até {date(v.expires_at)}
                    </Typography>
                    <Button
                      color="error"
                      onClick={() =>
                        ask({
                          title: 'Cancelar convite',
                          info: v.email,
                          path: 'invites',
                          body: { email: v.email, revoke: true },
                          success: 'Convite cancelado.',
                        })
                      }
                    >
                      Revogar
                    </Button>
                  </Stack>
                ))}
              </Paper>
            )}
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Convites desativados em Configurações gerais.
          </Typography>
        )
      }
    </Read>
  );
}
function Person({ row, profile, ask, close }: { row: Row; profile: Staff; ask: Ask; close: () => void }) {
  const [role, setRole] = useState(row.role);
  const changeable =
    profile.id !== row.id &&
    row.role !== 'OWNER' &&
    (profile.role === 'OWNER' || (profile.role === 'ADMIN' && row.role === 'USER'));
  function confirm(action: string, title: string, info: string) {
    ask({
      title,
      info: row.name + ' · ' + row.email + '. ' + info,
      path: 'users/' + row.id,
      body: action === 'ROLE' ? { action, role } : { action },
      success: title + ' · Concluído.',
    });
  }
  return (
    <Drawer
      anchor="right"
      open
      onClose={close}
      slotProps={{
        paper: {
          sx: { width: { xs: '100%', sm: 465 }, p: 3, overflowWrap: 'anywhere' },
          role: 'dialog',
          'aria-label': 'Detalhes do cadastro',
        },
      }}
    >
      <Stack gap={2}>
        <Stack direction="row" gap={1} alignItems="center">
          <Typography flex={1} variant="h6">
            Detalhes do cadastro
          </Typography>
          <IconButton aria-label="Voltar à lista" onClick={close}>
            <Close />
          </IconButton>
        </Stack>
        <Box>
          <Typography variant="h5">{row.name}</Typography>
          <Typography color="text.secondary">{row.email}</Typography>
        </Box>
        <Typography>
          {roles[row.role]} · {row.blocked ? 'Bloqueado' : 'Ativo'}
        </Typography>
        <Typography variant="body2">
          Cadastro · {date(row.created_at)}
          <br />
          Último login · {date(row.last_login_at)}
        </Typography>
        <Read<Details> path={'users/' + row.id}>
          {(d) => (
            <>
              {d.sessions != null && <Typography variant="body2">Sessões ativas · {d.sessions}</Typography>}
              {changeable && (
                <>
                  <Divider />
                  {profile.role === 'OWNER' && !row.blocked && (
                    <Stack gap={1} mt={1}>
                      <TextField
                        select
                        label="Perfil de acesso"
                        value={role}
                        onChange={(e) => setRole(e.target.value as Role)}
                      >
                        {(['USER', 'ADMIN', 'SUPPORT'] as const).map((r) => (
                          <MenuItem key={r} value={r}>
                            {roles[r]}
                          </MenuItem>
                        ))}
                      </TextField>
                      <Button
                        variant="contained"
                        disabled={role === row.role}
                        onClick={() =>
                          confirm(
                            'ROLE',
                            'Alterar perfil',
                            roles[row.role] +
                              ' → ' +
                              roles[role] +
                              '. Encerra sessões e invalida convites emitidos e códigos de recuperação.',
                          )
                        }
                      >
                        Alterar perfil
                      </Button>
                    </Stack>
                  )}
                  {!row.blocked && (
                    <Button
                      variant="outlined"
                      onClick={() =>
                        confirm(
                          'SIGNOUT',
                          'Encerrar sessões',
                          'Exige novo login em todos os aparelhos e cancela convites emitidos.',
                        )
                      }
                    >
                      Encerrar sessões
                    </Button>
                  )}
                  {row.role === 'USER' && !row.blocked && (
                    <Button
                      disabled={!d.recoverable}
                      onClick={() =>
                        confirm(
                          'RECOVER',
                          'Liberar recuperação',
                          'O titular poderá usar o próprio código por 15 minutos.',
                        )
                      }
                    >
                      {d.recoverable ? 'Liberar recuperação' : 'Titular sem código de recuperação'}
                    </Button>
                  )}
                  <Button
                    color={row.blocked ? 'primary' : 'error'}
                    variant="outlined"
                    onClick={() =>
                      row.blocked
                        ? confirm('UNBLOCK', 'Reativar acesso', 'Permite novo login.')
                        : confirm(
                            'BLOCK',
                            'Bloquear acesso',
                            'Encerra sessões, revoga convites e impede o login. Não interrompe a sincronização do banco.',
                          )
                    }
                  >
                    {row.blocked ? 'Reativar acesso' : 'Bloquear acesso'}
                  </Button>
                </>
              )}
              <Divider />
              <Box>
                <Typography variant="h6" mb={1}>
                  Conexões bancárias
                </Typography>
                <Connections individual rows={d.links} />
              </Box>
              {d.events && (
                <Box>
                  <Typography variant="h6" mb={1}>
                    Ações recentes
                  </Typography>
                  <History rows={d.events} />
                </Box>
              )}
            </>
          )}
        </Read>
      </Stack>
    </Drawer>
  );
}
export function Directory({ profile, ask }: { profile: Staff; ask: Ask }) {
  const [term, setTerm] = useState(''),
    [search, setSearch] = useState(''),
    [role, filter] = useState(''),
    [blocked, status] = useState(''),
    [page, setPage] = useState(0),
    [chosen, select] = useState('');
  const params = new URLSearchParams({ page: String(page) });
  if (role) params.set('role', role);
  if (blocked) params.set('blocked', blocked);
  return (
    <Stack gap={2}>
      {profile.role !== 'SUPPORT' && <InviteForm ask={(r) => ask(r)} />}
      <Stack
        component="form"
        direction={{ xs: 'column', sm: 'row' }}
        gap={1.5}
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setSearch(term.trim());
        }}
      >
        <TextField
          type="search"
          label={profile.role === 'SUPPORT' ? 'Nome' : 'Nome ou e-mail'}
          size="small"
          value={term}
          fullWidth
          onChange={(e) => {
            setTerm(e.target.value);
            if (!e.target.value) {
              setPage(0);
              setSearch('');
            }
          }}
        />
        <Stack direction="row" gap={1.5}>
          <TextField
            size="small"
            select
            label="Perfil"
            sx={{ flex: 1, minWidth: { sm: 146 } }}
            value={role || 'all'}
            onChange={(e) => {
              filter(e.target.value === 'all' ? '' : e.target.value);
              setPage(0);
            }}
          >
            <MenuItem value="all">Todos</MenuItem>
            {Object.entries(roles).map(([r, label]) => (
              <MenuItem value={r} key={r}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            select
            label="Situação"
            sx={{ flex: 1, minWidth: { sm: 140 } }}
            value={blocked || 'all'}
            onChange={(e) => {
              status(e.target.value === 'all' ? '' : e.target.value);
              setPage(0);
            }}
          >
            <MenuItem value="all">Todas</MenuItem>
            <MenuItem value="false">Ativos</MenuItem>
            <MenuItem value="true">Bloqueados</MenuItem>
          </TextField>
        </Stack>
        <Button type="submit" variant="outlined">
          Buscar
        </Button>
      </Stack>
      <Read<{ rows: Row[]; total: number }>
        path={(search ? 'users/search?' : 'users?') + params}
        search={search}
      >
        {(data) => {
          const row = data.rows.find((u) => u.id === chosen);
          return (
            <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
              <Box
                sx={{
                  ...grid,
                  display: { xs: 'none', md: 'grid' },
                  px: 2.5,
                  py: 1.7,
                  fontWeight: 650,
                  fontSize: 13,
                  bgcolor: 'action.hover',
                  color: 'text.secondary',
                }}
              >
                <span>Nome e e-mail</span>
                <span>Perfil</span>
                <span>Situação</span>
                <span>Último login</span>
              </Box>
              {data.rows.map((u) => (
                <ButtonBase
                  key={u.id}
                  onClick={() => select(u.id)}
                  sx={{
                    ...grid,
                    width: '100%',
                    px: { xs: 1.5, md: 2.5 },
                    py: 1.8,
                    textAlign: 'left',
                    borderBottom: 1,
                    borderColor: 'divider',
                    '&:hover': { bgcolor: 'action.hover' },
                    '&:focus-visible': { outline: '2px solid', outlineOffset: -2 },
                  }}
                >
                  <Stack direction="row" alignItems="center" gap={1.5} minWidth={0}>
                    <Avatar
                      sx={{
                        ...wide,
                        bgcolor: 'primary.light',
                        color: 'primary.main',
                        fontSize: 16,
                        textAlign: 'center',
                        lineHeight: '40px',
                      }}
                    >
                      {u.name.charAt(0).toUpperCase()}
                    </Avatar>
                    <Box minWidth={0}>
                      <Typography noWrap fontWeight={650}>
                        {u.name}
                      </Typography>
                      <Typography noWrap variant="body2" color="text.secondary">
                        {u.email}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: { md: 'none' } }}>
                        {roles[u.role]}
                      </Typography>
                    </Box>
                  </Stack>
                  <Typography variant="body2" sx={wide}>
                    {roles[u.role]}
                  </Typography>
                  <Typography
                    variant="body2"
                    fontWeight={650}
                    color={u.blocked ? 'error.main' : 'success.main'}
                  >
                    {u.blocked ? 'Bloqueado' : 'Ativo'}
                  </Typography>
                  <Typography variant="body2" sx={wide}>
                    {date(u.last_login_at)}
                  </Typography>
                  <ChevronRight color="action" fontSize="small" />
                </ButtonBase>
              ))}
              {!data.rows.length && (
                <Typography p={3}>Nenhum cadastro encontrado. Confira a busca e os filtros.</Typography>
              )}
              <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1} p={1.5}>
                <Typography variant="body2" flex={1}>
                  {data.total} {data.total === 1 ? 'cadastro' : 'cadastros'}
                </Typography>
                <Button disabled={!page} onClick={() => setPage(page - 1)}>
                  Anterior
                </Button>
                <Button disabled={(page + 1) * 20 >= data.total} onClick={() => setPage(page + 1)}>
                  Próxima
                </Button>
              </Stack>
              {row && (
                <Person
                  key={row.id + row.role}
                  row={row}
                  profile={profile}
                  close={() => select('')}
                  ask={(r) => {
                    select('');
                    ask(r);
                  }}
                />
              )}
            </Paper>
          );
        }}
      </Read>
    </Stack>
  );
}
