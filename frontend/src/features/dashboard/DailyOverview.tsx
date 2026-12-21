import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Box, Button, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { Failure, Loading } from '../../components/Shared';
import { api } from '../../lib/api';
import { bankDateTime, civilDate, money } from '../../lib/format';
import type { Account } from '../../lib/types';
import { patternLabel, type Upcoming } from '../budgets/UpcomingCommitments';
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
  const [expanded, setExpanded] = useState(false);
  const [payday, setPayday] = useState('');
  const data = commitments.data;
  const week = data?.week;
  const start = data?.from ?? day;
  const end = new Date(start + 'T12:00:00Z');
  end.setUTCDate(end.getUTCDate() + 6);
  const through = week?.through ?? end.toISOString().slice(0, 10);
  const payments = [
    ...(data?.items ?? [])
      .filter((item) => item.dueDate <= through && item.status !== 'IDENTIFIED')
      .map((item) => ({
        ...item,
        key: item.id + item.dueDate,
        label: item.status === 'REVIEW' ? 'Conferir no extrato' : 'Cadastrado',
      })),
    ...(week?.planned ?? []).map((item, i) => ({ ...item, key: 'planned-' + i, label: 'Planejado' })),
    ...(week?.recurring ?? []).map((item) => ({
      ...item,
      key: item.accountId + item.description,
      dueDate: item.nextDate,
      label: item.variable ? 'Recorrência provável · média de 3 meses' : 'Recorrência provável',
    })),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const categories = budget.data?.categories.filter((c) => !c.archived && c.remaining !== null) ?? [];
  const deficit = week?.shortfall && /[1-9]/.test(week.shortfall);
  const trend = week?.trend;
  const dates = Object.keys(trend?.beforePayday ?? {}).sort();
  const weeklyEstimate = !payments.length && dates.length >= 7 ? trend?.beforePayday[dates[6]] : undefined;
  const salaryEstimate = trend?.beforePayday[payday];
  const watch = week?.watch ?? [];
  const dateLabel = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
  return (
    <Box component="section" sx={{ minWidth: 0, overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>
      <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center" justifyContent="space-between" mb={1.5}>
        <Typography variant="h6" component="h2">Próximos 7 dias</Typography>
        <Typography variant="body2" component={Link} to={'/budgets?month=' + month}>
          Ver orçamento
        </Typography>
      </Stack>
      {commitments.isPending ? (
        <Loading />
      ) : commitments.error ? (
        <Failure error={commitments.error} retry={() => void commitments.refetch()} />
      ) : (
        <>
          {week && (
            <Box sx={{ mb: 1.5 }}>
              {week.available === null ? (
                <Typography variant="body2">
                  {week.review ? 'Confira os pagamentos em dúvida para estimar a sobra.' : (
                    <>Estimativa indisponível. <Link to="/accounts">Conferir saldos das contas</Link></>
                  )}
                </Typography>
              ) : !payments.length ? (
                <>
                  <Typography variant="body2" color="text.secondary">
                    {weeklyEstimate ? 'Saldo estimado em ' + civilDate(through).slice(0, 5) : 'Saldo atual sem investimentos'}
                  </Typography>
                  <Typography component="p" color={weeklyEstimate?.startsWith('-') ? 'error.main' : 'text.primary'}
                    sx={{ fontSize: '1.75rem', fontWeight: 750, lineHeight: 1.3 }}>
                    {money(weeklyEstimate ?? week.available)}
                  </Typography>
                  {weeklyEstimate && trend && week.balance !== null && (
                    <Typography variant="body2" mt={0.75}>
                      Saldo hoje · {money(week.balance)}
                    </Typography>
                  )}
                </>
              ) : (
                <>
                  <Typography variant="body2" color="text.secondary">
                    {deficit ? 'Falta para cobrir as contas até ' : 'Sobra estimada até '}{civilDate(through).slice(0, 5)}
                  </Typography>
                  <Typography component="p" color={deficit ? 'error.main' : 'text.primary'}
                    sx={{ fontSize: '1.75rem', fontWeight: 750, lineHeight: 1.3, letterSpacing: '-0.03em' }}>
                    {money(deficit ? week.shortfall! : week.available)}
                  </Typography>
                </>
              )}
              {!!payments.length && <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 115px), 1fr))', gap: 1, mt: 1.25 }}>
                <Box>
                  <Typography variant="caption" color="text.secondary">Saldo sem investimentos</Typography>
                  <Typography variant="body2" fontWeight={650}>{week.balance === null ? 'Indisponível' : money(week.balance)}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">{week.review ? 'Sem itens em dúvida' : 'Pagamentos previstos'}</Typography>
                  <Typography variant="body2" fontWeight={650}>{money(week.reserved)}</Typography>
                </Box>
              </Box>}
            </Box>
          )}
          {!payments.length && (
            <Typography variant="body2" color="text.secondary" mb={1.5}>
              Sem vencimentos previstos nesta semana.
              {!trend && week?.available != null && ' Sem histórico suficiente para projetar gastos diários.'}
            </Typography>
          )}
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {payments.slice(0, expanded ? undefined : 3).map((item) => {
              const overdue = item.dueDate < start;
              const review = item.label === 'Conferir no extrato';
              return (
                <Box component="li" key={item.key} sx={{
                  display: 'grid', gridTemplateColumns: '2.25rem minmax(0, 1fr) fit-content(45%)',
                  alignItems: 'center', gap: 1.25, py: 1.25, borderTop: 1, borderColor: 'divider',
                }}>
                  <Box component="time" dateTime={item.dueDate} sx={{ textAlign: 'center' }}>
                    <Typography component="span" display="block" fontWeight={700} lineHeight={1.1}>
                      {item.dueDate.slice(-2)}
                    </Typography>
                    <Typography component="span" variant="caption" color="text.secondary">
                      {dateLabel.format(new Date(item.dueDate + 'T12:00:00Z')).replace('.', '')}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="body2" fontWeight={600}>{item.description}</Typography>
                    <Typography variant="caption" color={review || overdue ? 'error.main' : 'text.secondary'}>
                      {review ? <Link to={'/movements?month=' + item.dueDate.slice(0, 7)}>{item.label}</Link>
                        : overdue ? 'Vencido' : item.dueDate === start ? 'Hoje · ' + item.label : item.label}
                    </Typography>
                  </Box>
                  <Typography variant="body2" fontWeight={650} textAlign="right">{money(item.amount)}</Typography>
                </Box>
              );
            })}
          </Box>
          {payments.length > 3 && (
            <Button size="small" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
              {expanded ? 'Mostrar menos' : 'Ver todos os pagamentos (' + payments.length + ')'}
            </Button>
          )}
          {!!watch.length && (
            <Box sx={{ borderTop: 1, borderColor: 'divider', py: 1.5 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                <Typography variant="body2" fontWeight={650}>A conferir · 30 dias</Typography>
                <Typography component={Link} variant="body2" to={'/budgets?month=' + month}>
                  Revisar {watch.length === 1 ? 'no orçamento' : 'os ' + watch.length + ' pagamentos'}
                </Typography>
              </Stack>
              <Typography variant="caption" color="text.secondary">Fora do cálculo da semana</Typography>
              {watch.slice(0, 2).map((item) => (
                <Box key={item.accountId + item.description} mt={1.25}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) fit-content(45%)', gap: 1 }}>
                    <Typography variant="body2" fontWeight={600}>{item.description}</Typography>
                    <Typography variant="body2" textAlign="right">{money(item.amount)}</Typography>
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    {civilDate(item.nextDate).slice(0, 5)} · {patternLabel(item)}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}
          {trend && (
            <Stack gap={1} sx={{ borderTop: 1, borderColor: 'divider', py: 1.5 }}>
              <Typography variant="body2" fontWeight={650}>Até o próximo salário</Typography>
              <Typography variant="body2" color="text.secondary">
                Projeção pela média de {money(trend.daily)} por dia dos últimos 30 dias.
              </Typography>
              <TextField type="date" size="small" label="Data do próximo salário"
                value={payday} onChange={event => setPayday(event.target.value)}
                sx={{ mt: 0.5 }}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: dates[0], max: dates.at(-1) } }}
                error={!!payday && !salaryEstimate}
                helperText={payday && !salaryEstimate ? 'Escolha uma data nos próximos 31 dias.' : undefined} />
              {salaryEstimate && (
                <Stack role="status" direction="row" flexWrap="wrap" justifyContent="space-between" gap={1}>
                  <Typography variant="body2">Saldo antes do salário</Typography>
                  <Typography fontWeight={700} color={salaryEstimate.startsWith('-') ? 'error.main' : 'text.primary'}>
                    {money(salaryEstimate)}
                  </Typography>
                </Stack>
              )}
            </Stack>
          )}
        </>
      )}
      <Box component="details" sx={{ borderTop: 1, borderColor: 'divider',
        '&[open] summary svg': { transform: 'rotate(180deg)' } }}>
        <Typography component="summary" variant="body2" color="primary" fontWeight={600} sx={{
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          minHeight: 44, '&::-webkit-details-marker': { display: 'none' },
        }}>
          {week && !commitments.error ? 'Ver cálculo, saldos e limites' : 'Ver saldos e limites'}
          <ExpandMore fontSize="small" />
        </Typography>
        <Stack gap={1.25}>
          {week && !commitments.error && (
            <Typography variant="body2" color="text.secondary">
              {weeklyEstimate
                ? 'Projetamos sete dias pela média dos débitos bancários de consumo dos últimos 30 dias completos, incluindo dias sem gastos. O saldo não inclui investimentos.'
                : 'Do saldo das contas ativas, sem investimentos, descontamos vencidos e pagamentos previstos até ' + civilDate(through) + '.'}
              {' '}Receitas futuras ficam de fora. Nenhum dinheiro foi reservado.
            </Typography>
          )}
          {trend && !commitments.error && (
            <Typography variant="body2" color="text.secondary">
              A simulação até o salário usa o saldo atual e a média diária, sem somar o salário nem descontar as mesmas contas de novo.
            </Typography>
          )}
          {!!week?.recurring.length && !commitments.error && (
            <Typography variant="body2" color="text.secondary">
              Uma recorrência é provável quando o mesmo débito aparece por três meses seguidos,
              em datas próximas. Para valores variáveis compatíveis, usamos a média. A data é aproximada e a assinatura pode ter sido cancelada.
            </Typography>
          )}
          <Typography variant="body2" fontWeight={650}>Saldos em {civilDate(start)}</Typography>
          {accounts.isPending ? <Loading /> : accounts.error ? (
            <Failure error={accounts.error} retry={() => void accounts.refetch()} />
          ) : accounts.data.filter((a) => !a.archived && a.kind !== 'INVESTMENT').map((a) => (
            <Box key={a.id}>
              <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap">
                <Link to="/accounts">{a.name}</Link>
                <Typography variant="body2">{a.balance === null ? 'Indisponível' : money(a.balance)}</Typography>
              </Stack>
              <Typography variant="caption" color="text.secondary">
                {a.balanceSource === 'BANK' ? 'Banco atualizado em ' + bankDateTime(a.bankUpdatedAt ?? null) : 'Saldo calculado'}
              </Typography>
            </Box>
          ))}
          <Link to={'/budgets?month=' + month}>Limites disponíveis neste mês</Link>
          {budget.isPending ? <Loading /> : budget.error ? (
            <Failure error={budget.error} retry={() => void budget.refetch()} />
          ) : categories.length ? categories.map((c) => (
            <Typography variant="body2" key={c.categoryId}>{c.name} · {money(c.remaining!)}</Typography>
          )) : <Typography variant="body2">Nenhum limite ativo neste mês.</Typography>}
        </Stack>
      </Box>
    </Box>
  );
}
