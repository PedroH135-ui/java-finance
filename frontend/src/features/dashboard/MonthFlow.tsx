import { Link } from 'react-router-dom';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import ShowChartRounded from '@mui/icons-material/ShowChartRounded';
import {
  Box,
  Button,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useTheme,
} from '@mui/material';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { money, monthLabel } from '../../lib/format';
import type { Summary } from '../../lib/types';
import { Empty } from '../../components/Shared';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { monthBounds } from '../../lib/format';
import type { History } from '../movements/StatementSummary';
import { CategoryMark, categoryStyle } from '../../components/CategoryMark';
function cents(value: string) {
  const [integer, fraction = ''] = value.replace(/^-/, '').split('.');
  return BigInt(integer + fraction.padEnd(2, '0').slice(0, 2)) * (value.startsWith('-') ? -1n : 1n);
}
function Comparison({ month, day, category }: { month: string; day: string; category: string }) {
  const previous = new Date(month + '-01T12:00Z');
  previous.setUTCMonth(previous.getUTCMonth() - 1);
  const before = previous.toISOString().slice(0, 7);
  const last = Math.min(
    Number(monthBounds(before).to.slice(-2)),
    Number(monthBounds(month).to.slice(-2)),
    month === day.slice(0, 7) ? Number(day.slice(-2)) : 31,
  );
  const comparison = useQuery({
    queryKey: ['movementFeed', 'categoryComparison', category, month, last],
    queryFn: ({ signal }) =>
      Promise.all(
        [before, month].map((period) => {
          const params = new URLSearchParams({
            from: period + '-01',
            to: period + '-' + String(last).padStart(2, '0'),
            basis: 'operationDate',
            kind: 'EXPENSE',
            category,
            consumption: 'true',
            status: 'CONFIRMED',
          });
          return api<History>('/movements/feed/periods?' + params, { signal });
        }),
      ),
  });
  if (comparison.isPending) return <Typography variant="body2">Comparando…</Typography>;
  if (comparison.error)
    return <Button onClick={() => void comparison.refetch()}>Tentar comparar novamente</Button>;
  const [past, current] = comparison.data.map((d) => d.totals);
  const difference = cents(current.expenses) - cents(past.expenses);
  const digits = (difference < 0n ? -difference : difference).toString().padStart(3, '0');
  const delta = money(digits.slice(0, -2) + '.' + digits.slice(-2));
  return (
    <Stack role="status" gap={0.5} pb={1.5}>
      <Typography variant="body2" fontWeight={650}>
        {!past.count || !current.count
          ? 'Faltam registros para comparar.'
          : difference === 0n
            ? 'Mesmo gasto nos dois períodos.'
            : delta + (difference > 0n ? ' a mais' : ' a menos') + ' que em ' + monthLabel(before)}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        Por data da operação, do dia 1 ao dia {last}. {monthLabel(before)} ·{' '}
        {past.count ? money(past.expenses) : 'sem registros'} / {monthLabel(month)} ·{' '}
        {current.count ? money(current.expenses) : 'sem registros'}
      </Typography>
    </Stack>
  );
}
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact' });
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function MonthlyTotals({ data, month }: { data: Summary; month: string }) {
  const { competence } = data;
  const metrics = [
    {
      title: 'Receitas',
      value: competence.income,
      icon: <ArrowDownwardRounded />,
      color: 'success.main',
      kind: 'INCOME',
    },
    {
      title: 'Despesas',
      value: competence.expenses,
      icon: <ArrowUpwardRounded />,
      color: 'error.main',
      kind: 'EXPENSE',
    },
    {
      title: 'Resultado',
      value: competence.result,
      icon: <ShowChartRounded />,
      color: 'primary.main',
      kind: '',
    },
  ];
  const query = '/movements?basis=competence&status=CONFIRMED&consumption=true&month=' + month;

  const income = cents(competence.income),
    expenses = cents(competence.expenses);
  const percent =
    income > 0n && expenses >= 0n ? ((expenses * 100n + income / 2n) / income).toString() : null;
  return (
    <Box component="section" sx={{ py: 2, borderBlock: 1, borderColor: 'divider' }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(3,minmax(0,1fr))' },
          gap: 1,
        }}
      >
        {metrics.map((m) => (
          <Stack
            key={m.title}
            component={Link}
            to={query + (m.kind ? '&kind=' + m.kind : '')}
            direction={{ xs: 'row', sm: 'column' }}
            justifyContent="space-between"
            gap={0.6}
            flexWrap="wrap"
            sx={{
              color: 'text.primary',
              textDecoration: 'none',
              '&:hover': { textDecoration: 'underline' },
            }}
          >
            <Stack alignItems="center" gap={0.7} direction="row">
              <Box sx={{ display: 'flex', color: m.color, '& svg': { fontSize: 18 } }}>{m.icon}</Box>
              <Typography color="text.secondary" variant="body2">
                {m.title}
              </Typography>
            </Stack>
            <Typography
              className="money"
              fontWeight={800}
              sx={{ fontSize: { xs: '1rem', sm: '1.4rem' }, letterSpacing: '-.035em' }}
            >
              {money(m.value)}
            </Typography>
          </Stack>
        ))}
      </Box>

      <Stack direction="row" flexWrap="wrap" justifyContent="space-between" gap={1} mt={1.25}>
        <Typography variant="caption" color="text.secondary">
          Competência de {monthLabel(month)}
          {percent !== null ? ' · Despesas equivalem a ' + percent + '% da receita' : ''}
        </Typography>
        <Typography component={Link} to={query} variant="caption">
          Ver extrato do mês →
        </Typography>
      </Stack>
    </Box>
  );
}
export function MonthFlow({ data, month }: { data: Summary; month: string }) {
  const { categories, evolution } = data;
  const theme = useTheme();
  const [selected, setSelected] = useState<string | null>(null);
  const query = '/movements?basis=competence&status=CONFIRMED&consumption=true&month=' + month;
  // Only chart geometry uses Number. All financial amounts come from the Java summary.
  const chart = evolution.map((m) => ({
    month: monthLabel(m.month).split('.')[0],
    Receitas: m.records ? Number(m.income) : null,
    Despesas: m.records ? Number(m.expenses) : null,
  }));
  const max = Math.max(0, Number(data.competence.expenses), ...categories.map((c) => Number(c.total)));
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1.35fr) minmax(0,1fr)' },
        gap: 3,
        pt: 3,
        borderTop: 1,
        borderColor: 'divider',
        mb: 2.5,
      }}
    >
      <Box component="section" minWidth={0}>
        <Typography variant="h6" component="h2" mb={1}>
          Receitas e despesas
        </Typography>{' '}
        {evolution.every((m) => !m.records) ? (
          <Empty title="Ainda sem histórico">
            Receitas e despesas aparecerão conforme você registrar movimentações.
          </Empty>
        ) : (
          <>
            <Stack direction="row" flexWrap="wrap" gap={1.5} mb={2} alignItems="center">
              <Typography variant="caption" mr="auto" color="text.secondary">
                6 meses por competência
              </Typography>
              {['Receitas', 'Despesas'].map((label, i) => (
                <Stack key={label} direction="row" gap={0.65} alignItems="center">
                  <Box
                    sx={{ width: 9, height: 9, borderRadius: '3px', bgcolor: i ? '#9fbaf9' : '#326cef' }}
                  />
                  <Typography variant="caption">{label}</Typography>
                </Stack>
              ))}
            </Stack>
            <Box sx={{ height: 173, minWidth: 0 }} aria-label="Gráfico de entradas e saídas por competência">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} barGap={4} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={theme.palette.divider} strokeDasharray="3 4" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 12, fill: theme.palette.text.secondary }}
                    axisLine={false}
                    tickLine={false}
                    tickMargin={8}
                  />
                  <YAxis
                    width={42}
                    tick={{ fontSize: 10, fill: theme.palette.text.secondary }}
                    tickFormatter={(v) => compact.format(v)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{ background: theme.palette.background.paper, borderRadius: 12 }}
                    formatter={(v) => currency.format(Number(v))}
                  />
                  <Bar
                    dataKey="Receitas"
                    maxBarSize={21}
                    fill="#326cef"
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="Despesas"
                    maxBarSize={21}
                    fill="#9fbaf9"
                    radius={[5, 5, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
            <Box component="details" mt={1.5}>
              <Typography component="summary" variant="caption" color="text.secondary">
                Consultar valores do gráfico
              </Typography>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small" aria-label="Valores por competência">
                  <TableHead>
                    <TableRow>
                      <TableCell>Mês</TableCell>
                      <TableCell align="right">Receitas</TableCell>
                      <TableCell align="right">Despesas</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {evolution.map((m) => (
                      <TableRow key={m.month}>
                        <TableCell>{monthLabel(m.month)}</TableCell>
                        <TableCell align="right">{m.records ? money(m.income) : 'Sem registros'}</TableCell>
                        <TableCell align="right">{m.records ? money(m.expenses) : 'Sem registros'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Box>
          </>
        )}
      </Box>
      <Box component="section" minWidth={0}>
        <Typography variant="h6" component="h2">
          Gastos por categoria
        </Typography>
        <Typography variant="body2" color="text.secondary" mt={0.8} mb={2}>
          Por competência · {monthLabel(month)}
        </Typography>
        {categories.length === 0 ? (
          <Empty title="Sem despesas neste mês">Suas categorias aparecerão assim que houver gastos.</Empty>
        ) : (
          <Box sx={{ maxHeight: 320, overflowY: 'auto' }}>
            {categories.map((c) => (
              <Box key={c.id ?? 'uncategorized'}>
                <Stack direction="row" gap={1} alignItems="center">
                  <CategoryMark name={c.name} />
                  <Box
                    component={Link}
                    aria-label={c.name}
                    to={query + '&kind=EXPENSE&category=' + (c.id ?? 'uncategorized')}
                    sx={{
                      display: 'block',
                      flex: 1,
                      minWidth: 0,
                      py: 1.25,
                      color: 'text.primary',
                      textDecoration: 'none',
                      '&:hover': { bgcolor: 'action.hover' },
                      '&:focus-visible': { outlineOffset: -3 },
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap" mb={1}>
                      <Typography variant="body2" fontWeight={550} sx={{ overflowWrap: 'anywhere' }}>
                        {c.name}
                      </Typography>
                      <Typography variant="body2" className="money" fontWeight={750}>
                        {money(c.total)}
                      </Typography>
                    </Stack>
                    <Box sx={{ height: 4, bgcolor: 'action.hover', borderRadius: 4 }}>
                      <Box
                        sx={{
                          height: '100%',
                          bgcolor: categoryStyle(c.name)[0],
                          borderRadius: 4,
                          width: max ? (Math.max(0, Number(c.total)) / max) * 100 + '%' : '0%',
                          transition: 'width 230ms ease-out',
                        }}
                      />
                    </Box>
                  </Box>
                  {month <= data.today.slice(0, 7) && (
                    <Button
                      size="small"
                      aria-label={'Comparar ' + c.name}
                      aria-expanded={selected === (c.id ?? 'uncategorized')}
                      onClick={() => setSelected(selected === (c.id ?? 'uncategorized') ? null : (c.id ?? 'uncategorized'))}
                    >
                      {selected === (c.id ?? 'uncategorized') ? 'Fechar' : 'Comparar'}
                    </Button>
                  )}
                </Stack>
                {month <= data.today.slice(0, 7) && selected === (c.id ?? 'uncategorized') && (
                  <Comparison month={month} day={data.today} category={c.id ?? 'uncategorized'} />
                )}
              </Box>
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );
}
