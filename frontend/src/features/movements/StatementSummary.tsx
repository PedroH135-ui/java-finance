import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Balance from '@mui/icons-material/Balance';
import ExpandMore from '@mui/icons-material/ExpandMore';
import ChevronRight from '@mui/icons-material/ChevronRight';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogActions,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { Failure, Loading } from '../../components/Shared';
import { api } from '../../lib/api';
import { money, monthLabel } from '../../lib/format';
import type { BudgetMonth } from '../budgets/Budgets';
import type { PlanningContext } from '../goals/PlanningFinances';
import { PurchaseSimulation } from '../dashboard/PurchaseSimulation';

export interface Totals {
  income: string;
  expenses: string;
  result: string;
  count: number;
}
export interface History {
  totals: Totals;
  months: (Totals & { month: string })[];
}

export function StatementSummary({
  history,
  month,
  current,
  filtered,
  onKind,
}: {
  history: History;
  month?: string;
  current: boolean;
  filtered: boolean;
  onKind: (value: string) => void;
}) {
  const { totals } = history;
  const [open, setOpen] = useState(false);
  const plan = useQuery({
    queryKey: ['planningFinances'],
    queryFn: () => api<PlanningContext>('/goals/finances'),
    enabled: current,
  });
  const metrics = [
    {
      name: 'Receitas',
      value: totals.income,
      kind: 'INCOME',
      color: 'success.main',
      icon: <ArrowDownward fontSize="small" />,
    },
    {
      name: 'Despesas',
      value: totals.expenses,
      kind: 'EXPENSE',
      color: 'error.main',
      icon: <ArrowUpward fontSize="small" />,
    },
    {
      name: 'Resultado',
      value: totals.result,
      kind: '',
      color: totals.result.startsWith('-') ? 'error.main' : 'primary.main',
      icon: <Balance fontSize="small" />,
    },
  ];
  return (
    <Paper variant="outlined" sx={{ mb: 1.25, overflow: 'hidden' }}>
      <Box
        aria-live="polite"
        sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', sm: 'repeat(3,minmax(0,1fr))' } }}
      >
        {metrics.map((m) => (
          <Box
            key={m.name}
            component="button"
            type="button"
            onClick={() => onKind(m.kind)}
            aria-label={m.name + ' ' + money(m.value) + ' / ' + (m.kind ? 'Filtrar extrato' : 'Ver todas as naturezas')}
            sx={{
              border: 0,
              bgcolor: m.kind ? 'background.paper' : 'primary.light',
              cursor: 'pointer',
              textAlign: 'left',
              minWidth: 0,
              gridColumn: !m.kind ? { xs: '1 / -1', sm: 'auto' } : 'auto',
              p: { xs: 1.25, sm: 1.75 },
              '&:hover': { bgcolor: 'primary.light' },
              '&:focus-visible': { outlineOffset: -3 },
              display: 'flex',
              alignItems: !m.kind ? { xs: 'center', sm: 'start' } : 'start',
              flexDirection: !m.kind ? { xs: 'row', sm: 'column' } : 'column',
              justifyContent: 'space-between',
              gap: 0.5,
              flexWrap: 'wrap',
            }}
          >
            <Stack direction="row" alignItems="center" gap={0.75} color={m.color}>
              {m.icon}
              <Typography variant="body2" fontWeight={600}>
                {m.name}
              </Typography>
            </Stack>
            <Typography
              sx={{
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 750,
                color: m.color,
                letterSpacing: '-.03em',
                fontSize: { xs: '1.05rem', sm: '1.4rem', lg: '1.6rem' },
                overflowWrap: 'anywhere',
              }}
            >
              {money(m.value)}
            </Typography>
          </Box>
        ))}
      </Box>
      <Stack
        direction="row"
        gap={1}
        px={1.5}
        alignItems="center"
        justifyContent="space-between"
        flexWrap="wrap"
        borderTop={1}
        borderColor="divider"
      >
        <Typography variant="caption" color="text.secondary" py={1}>
          {filtered ? 'Efetivados com os filtros selecionados' : 'Receitas e despesas efetivadas'}
          {current &&
            !filtered &&
            plan.data?.monthlyResult != null &&
            ' · Margem estimada após metas ' + money(plan.data.monthlyResult)}
        </Typography>
        <Button size="small" endIcon={<ChevronRight />} onClick={() => setOpen(true)}>
          {current ? 'Análise e simulação' : 'Ver análise'}
        </Button>
      </Stack>
      {open && <Analysis history={history} month={month} current={current} close={() => setOpen(false)} />}
    </Paper>
  );
}

function Analysis({
  month,
  current,
  history,
  close,
}: {
  month?: string;
  current: boolean;
  history: History;
  close: () => void;
}) {
  const { income, expenses, result } = history.totals;
  const cents = (value: string) => {
    const [whole, decimal = ''] = value.split('.');
    return BigInt(whole + decimal.padEnd(2, '0'));
  };
  const share =
    cents(income) > 0n && cents(expenses) >= 0n ? (cents(expenses) * 100n + cents(income) / 2n) / cents(income) : null;
  const highest = history.months.reduce<History['months'][number] | undefined>(
    (top, row) => (!top || cents(row.expenses) > cents(top.expenses) ? row : top),
    undefined,
  );
  const plan = useQuery({
    queryKey: ['planningFinances'],
    queryFn: () => api<PlanningContext>('/goals/finances'),
    enabled: current,
  });
  const budget = useQuery({
    queryKey: ['budgets', month],
    queryFn: () => api<BudgetMonth>('/budgets?month=' + month),
    enabled: current,
  });
  const categories = budget.data?.categories.filter((c) => !c.archived) ?? [];
  return (
    <Dialog open onClose={close} aria-labelledby="analysis-title">
      <DialogTitle id="analysis-title">Análise do período</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Box>
            <Typography variant="h6" color={result.startsWith('-') ? 'error.main' : 'primary.main'}>
              {result.startsWith('-') ? 'Déficit de ' : cents(result) > 0n ? 'Sobra de ' : 'Resultado de '}
              {money(result.replace('-', ''))}
            </Typography>
            <Typography>
              Receitas de {money(income)} e despesas de {money(expenses)} com os filtros atuais.
            </Typography>
            {share !== null && (
              <Typography>As despesas representam cerca de {share.toString()}% das receitas.</Typography>
            )}
            {highest && history.months.length > 1 && cents(highest.expenses) > 0n && (
              <Typography>
                Maior gasto mensal em {monthLabel(highest.month)} · {money(highest.expenses)}
              </Typography>
            )}
          </Box>
          <Typography variant="body2" color="text.secondary">
            O resultado considera valores efetivados. Previsões, registros ocultos, transferências próprias e
            investimentos reconhecidos ficam fora. Faturas conciliadas contam uma vez, pelas compras.
          </Typography>
          {current && (
            <>
              <Typography variant="h6">Planejamento do mês inteiro</Typography>
              {plan.error ? (
                <Failure error={plan.error} retry={() => void plan.refetch()} />
              ) : plan.isPending ? (
                <Loading />
              ) : (
                <Typography>
                  {plan.data.monthlyResult == null
                    ? 'Complete a previsão de salário e gastos em Metas.'
                    : 'Margem estimada de ' +
                      money(plan.data.monthlyResult) +
                      ' após gastos e aportes de ' +
                      money(plan.data.existingGoalContributions) +
                      '.'}
                </Typography>
              )}
              {budget.error ? (
                <Failure error={budget.error} retry={() => void budget.refetch()} />
              ) : budget.isPending ? (
                <Loading />
              ) : (
                <>
                  {categories
                    .filter((c) => c.remaining !== null)
                    .map((c) => (
                      <Stack key={c.categoryId} direction="row" justifyContent="space-between" gap={2}>
                        <Typography>{c.name}</Typography>
                        <Typography color={c.remaining?.startsWith('-') ? 'error.main' : 'text.primary'}>
                          {c.remaining!.startsWith('-') ? 'Excedido em ' : 'Restam '}
                          {money(c.remaining!.replace('-', ''))}
                        </Typography>
                      </Stack>
                    ))}
                  {categories.length > 0 && (
                    <>
                      <Typography variant="h6">Simular uma compra</Typography>
                      <PurchaseSimulation categories={categories} />
                    </>
                  )}
                </>
              )}
            </>
          )}
          <Stack direction="row" gap={1} flexWrap="wrap">
            {month && (
              <Button component={Link} to={'/?month=' + month}>
                Visão do mês
              </Button>
            )}
            {month && (
              <Button component={Link} to={'/budgets?month=' + month}>
                Orçamentos
              </Button>
            )}
            <Button component={Link} to="/goals">
              Conversar sobre metas
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Fechar</Button>
      </DialogActions>
    </Dialog>
  );
}

export function MonthHeading({
  month,
  totals,
  expanded,
  toggle,
  hidden,
}: {
  month: string;
  hidden: boolean;
  totals: Totals;
  expanded: boolean;
  toggle: () => void;
}) {
  return (
    <Button
      fullWidth
      aria-expanded={expanded}
      onClick={toggle}
      sx={{ textAlign: 'left', px: 2, py: 1.5, justifyContent: 'space-between', gap: 1, color: 'text.primary' }}
    >
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          flexWrap: 'wrap',
        }}
      >
        <Typography component="span" fontWeight={700}>
          {month}
        </Typography>
        {hidden ? (
          <Typography component="span">{totals.count} registro(s) oculto(s)</Typography>
        ) : (
          <>
            <Typography variant="body2" component="span" color="text.secondary">
              Receitas {money(totals.income)} · Despesas {money(totals.expenses)}
            </Typography>
            <Typography
              component="span"
              fontWeight={700}
              color={totals.result.startsWith('-') ? 'error.main' : 'primary.main'}
            >
              Resultado {money(totals.result)}
            </Typography>
          </>
        )}
      </Box>
      <ExpandMore
        sx={{
          transform: expanded ? 'rotate(180deg)' : 'none',
          '@media (prefers-reduced-motion: no-preference)': { transition: 'transform 160ms' },
        }}
      />
    </Button>
  );
}
