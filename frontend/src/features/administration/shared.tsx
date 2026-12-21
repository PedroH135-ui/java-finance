import { useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Stack,
  Typography,
  TextField,
} from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, json } from '../../lib/api';
import { Loading, Failure } from '../../components/Shared';
import type { Profile } from '../../lib/types';

export const roles = { OWNER: 'Proprietário', ADMIN: 'Administrador', SUPPORT: 'Suporte', USER: 'Usuário' };
export type Role = keyof typeof roles;
export type Staff = Profile & { role: Exclude<Role, 'USER'> };
export const date = (v?: string | null) =>
  v
    ? new Date(v).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      })
    : 'Sem registro';
export function Read<T>({
  path,
  children,
  search,
}: {
  path: string;
  search?: string;
  children: (value: T) => ReactNode;
}) {
  const q = useQuery({
    queryKey: ['admin', path, search],
    queryFn: () => api<T>('/admin/' + path, search ? { method: 'POST', body: json({ text: search }) } : {}),
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });
  if (q.isError) return <Failure error={q.error} retry={() => void q.refetch()} />;
  if (q.isPending) return <Loading />;
  return <>{children(q.data)}</>;
}
export type Request = {
  title: string;
  info: string;
  path: string;
  body: Record<string, unknown>;
  success: string;
};
export function Approval({ request, close }: { request: Request; close: (message?: string) => void }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [code, setCode] = useState('');
  const client = useQueryClient();
  function done() {
    if (!busy) close(code ? request.success : undefined);
  }
  return (
    <Dialog open onClose={done} fullWidth maxWidth="xs" aria-labelledby="approval-title">
      <Box
        component="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || code) return;
          const password = new FormData(e.currentTarget).get('password');
          e.currentTarget.reset();
          setBusy(true);
          setError('');
          try {
            const answer = await api<{ code?: string } | undefined>('/admin/' + request.path, {
              method: 'POST',
              body: json({ ...request.body, password }),
            });
            await client.invalidateQueries({ queryKey: ['admin'] });
            if (answer?.code) setCode(answer.code);
            else close(request.success);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <DialogTitle id="approval-title">{code ? 'Convite criado' : request.title}</DialogTitle>
        <DialogContent>
          {code ? (
            <Stack gap={2}>
              <Typography>
                Envie este código apenas à pessoa convidada, por um canal privado. Ele só aparece agora e vale
                por 24 horas.
              </Typography>
              <TextField
                label="Código de convite"
                value={code}
                slotProps={{ input: { readOnly: true } }}
                onFocus={(e) => e.target.select()}
              />
            </Stack>
          ) : (
            <Stack gap={2}>
              <Typography sx={{ overflowWrap: 'anywhere' }}>{request.info}</Typography>
              <TextField
                label="Sua senha"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                disabled={busy}
              />
              {error && <Alert severity="error">{error}</Alert>}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {!code && (
            <Button onClick={done} disabled={busy}>
              Cancelar
            </Button>
          )}
          {code ? (
            <Button key="end" variant="contained" onClick={done}>
              Concluir
            </Button>
          ) : (
            <Button variant="contained" type="submit" disabled={busy}>
              Confirmar
            </Button>
          )}
        </DialogActions>
      </Box>
    </Dialog>
  );
}
export type Log = { id: number; actor: string; subject: string | null; detail: string; occurred_at: string };
export function History({ rows }: { rows: Log[] }) {
  return rows.length ? (
    <>
      {rows.map((r) => (
        <Box key={r.id} py={1.6} sx={{ borderBottom: 1, borderColor: 'divider', overflowWrap: 'anywhere' }}>
          <Typography fontWeight={650}>
            {r.detail
              .split(' → ')
              .map((t) => (Object.hasOwn(roles, t) ? roles[t as Role] : t))
              .join(' → ')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {r.actor}
            {r.subject ? ' · ' + r.subject : ''} · {date(r.occurred_at)}
          </Typography>
        </Box>
      ))}
    </>
  ) : (
    <Typography color="text.secondary">Nenhuma ação registrada.</Typography>
  );
}
export type LinkHealth = {
  name: string;
  status: 'ERROR' | 'OK' | 'PAUSED' | 'WAITING' | 'STALE';
  last_checked_at: string | null;
};
const statusText = {
  ERROR: 'Falha na leitura',
  OK: 'Atualizada',
  PAUSED: 'Pausada',
  WAITING: 'Sem leitura',
  STALE: 'Há mais de 48 h',
};
export function Connections({ rows, individual = false }: { rows: LinkHealth[]; individual?: boolean }) {
  return rows.length ? (
    <>
      {rows.map((r, i) => (
        <Stack
          direction="row"
          flexWrap="wrap"
          justifyContent="space-between"
          alignItems="center"
          gap={1}
          key={i}
          py={1.6}
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Box sx={{ overflowWrap: 'anywhere' }}>
            <Typography fontWeight={650}>{individual ? 'Conexão ' + (i + 1) : r.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              Última leitura · {date(r.last_checked_at)}
            </Typography>
          </Box>
          <Typography
            fontWeight={650}
            variant="body2"
            color={r.status === 'OK' ? 'success.main' : r.status === 'ERROR' ? 'error.main' : 'text.secondary'}
          >
            {statusText[r.status]}
          </Typography>
        </Stack>
      ))}
    </>
  ) : (
    <Typography color="text.secondary">Nenhuma conexão encontrada.</Typography>
  );
}
