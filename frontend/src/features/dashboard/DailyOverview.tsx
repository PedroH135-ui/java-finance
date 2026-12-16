import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Box, Stack, Typography } from '@mui/material';
import { Failure, Loading } from '../../components/Shared';
import { api } from '../../lib/api';
import { bankDateTime, civilDate, money } from '../../lib/format';
import type { Account } from '../../lib/types';
import type { Upcoming } from '../budgets/UpcomingCommitments';
import type { BudgetMonth } from '../budgets/Budgets';

export function DailyOverview({ day }: { day: string }) {
  const month = day.slice(0, 7);
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: () => api<Account[]>('/accounts') });
  const commitments = useQuery({
    queryKey: ['upcomingCommitments'],
    queryFn: () => api<Upcoming>('/budgets/commitments'),
    refetchInterval: 60000,
  });
  const budget = useQuery({
    queryKey: ['budgets', month],
    queryFn: () => api<BudgetMonth>('/budgets?month=' + month),
  });
  const end = new Date(day + 'T12:00:00Z');
  end.setUTCDate(end.getUTCDate() + 6);
  const due = commitments.data?.items.filter(
    (i) => i.dueDate <= end.toISOString().slice(0, 10) && i.status !== 'IDENTIFIED',
  );
  const categories = budget.data?.categories.filter((c) => !c.archived) ?? [];
  return (
    <Box component="section" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
      <Stack
        direction="row"
        flexWrap="wrap"
        gap={1}
        alignItems="center"
        justifyContent="space-between"
        mb={2}
      >
        <Typography variant="h6" component="h2">
          Próximos 7 dias
        </Typography>
        <Typography variant="body2" component={Link} to={'/budgets?month=' + month}>
          Ver orçamento
        </Typography>
      </Stack>
      <Stack gap={1.5}>
        {commitments.isPending ? (
          <Loading />
        ) : commitments.error ? (
          <Failure error={commitments.error} />
        ) : due?.length ? (
          due.map((i) => (
            <Typography variant="body2" key={i.id + i.dueDate}>
              {i.description} · {money(i.amount)} · {civilDate(i.dueDate)} ·{' '}
              {i.status === 'REVIEW' ? 'Conferir no extrato' : i.dueDate < day ? 'Vencido' : 'Previsto'}
            </Typography>
          ))
        ) : (
          <Typography>Sem vencimentos pendentes.</Typography>
        )}

        <Box component="details" sx={{ borderTop: 1, borderColor: 'divider', pt: 1.5 }}>
          <Typography component="summary" sx={{ cursor: 'pointer', mb: 1 }} variant="body2" fontWeight={650}>
            Saldos e limites de hoje · {civilDate(day)}
          </Typography>
          <Stack gap={1.5}>
            {accounts.error && <Failure error={accounts.error} />}
            {accounts.data
              ?.filter((a) => !a.archived && a.balanceSource === 'BANK')
              .map((a) => (
                <Typography key={a.id}>
                  <Link to="/accounts">{a.name}</Link> ·{' '}
                  {a.balance === null ? 'Saldo indisponível' : money(a.balance)} · Banco atualizado em{' '}
                  {bankDateTime(a.bankUpdatedAt ?? null)}
                </Typography>
              ))}
            <Typography fontWeight={600}>
              <Link to={'/budgets?month=' + month}>Limites disponíveis neste mês</Link>
            </Typography>
            {budget.error && <Failure error={budget.error} />}
            {categories
              .filter((c) => c.remaining !== null)
              .map((c) => (
                <Typography key={c.categoryId}>
                  {c.name} · {money(c.remaining!)}
                </Typography>
              ))}
            {budget.data && !categories.some((c) => c.remaining !== null) && (
              <Typography>Nenhum limite ativo configurado para este mês.</Typography>
            )}
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
}
