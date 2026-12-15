import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useDebounced } from '../../lib/useDebounced';
import { recordNature, categoryNote, isInvestment } from './recordLabels';
import { CardChargeEditor } from '../banking/CardChargeEditor';
import type { FinancialRecord } from '../../lib/types';
import { Add, ChevronLeft, ChevronRight, Tune, Search } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { api } from '../../lib/api';
import type { Account, Category, FinancialRecordPage } from '../../lib/types';
import { civilDate, kindLabels, money, monthBounds, statusLabels, today } from '../../lib/format';
import { Empty, Failure, Loading } from '../../components/Shared';
import { MovementForm } from './MovementForm';
import { MovementDetail } from './MovementDetail';
import { BankRecordDetail } from './BankRecordDetail';
import { CategoryAutomationSync } from './CategoryAutomationNotice';
import { CategoryGroups } from './CategoryGroups';
import { StatementFilters, advancedKeys } from './StatementFilters';
import { StatementSummary, MonthHeading, type History } from './StatementSummary';

function signedAmount(record: FinancialRecord) {
  const amount = money(record.amount);
  if (record.kind === 'EXPENSE') return record.amount.startsWith('-') ? '+' + amount.slice(1) : '−' + amount;
  return record.kind === 'INCOME' && !record.amount.startsWith('-') ? '+' + amount : amount;
}

function amountColor(record: FinancialRecord) {
  if(isInvestment(record)) return 'primary.main';
  if (record.status !== 'CONFIRMED' || !['INCOME', 'EXPENSE'].includes(record.kind)) return 'text.primary';
  return (record.kind === 'INCOME') !== record.amount.startsWith('-') ? 'success.main' : 'error.main';
}

function monthName(month: string) {
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(month + '-01T12:00:00Z'),
  );
  return label[0].toUpperCase() + label.slice(1);
}

export function Movements() {
  const [params, setParams] = useSearchParams();
  const [notice, setNotice] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [bankDetail, setBankDetail] = useState<FinancialRecord | null>(null);
  const [cardDetail, setCardDetail] = useState<string | null>(null);
  const linkedId = params.get('entry');
  const linkedRecord = useQuery({
    queryKey: ['linkedBankRecord', linkedId],
    queryFn: ({ signal }) => api<FinancialRecord>(`/banking/entries/${linkedId}/record`, { signal }),
    enabled: !!linkedId,
  });
  const current = today().slice(0, 7);
  const selected = params.get('month') ?? current;
  const month = /^(19[0-9]{2}|20[0-9]{2}|21[0-9]{2}|2200)-(0[1-9]|1[0-2])$/.test(selected) ? selected : current;
  const scope = params.get('scope') === 'all' ? 'all' : params.get('scope') === 'year' ? 'year' : 'month';
  const year = month.slice(0, 4);
  const hidden = params.get('hidden') === 'true';
  const page = /^\d{1,4}$/.test(params.get('page') ?? '') ? Number(params.get('page')) : 0;
  const search = useDebounced(params.get('text') ?? '');
  const active = advancedKeys.filter((k) => params.get(k));
  const filters = new URLSearchParams({ hidden: String(hidden) });
  for (const key of active) {
    const value = params.get(key);
    if (value) filters.set(key, value);
  }
  if (search) filters.set('text', search);
  const periodParams = new URLSearchParams(filters);
  periodParams.delete('sort');
  periodParams.delete('direction');
  if (scope !== 'all') {
    const range = scope === 'year' ? { from: year + '-01-01', to: year + '-12-31' } : monthBounds(month);
    periodParams.set('from', range.from);
    periodParams.set('to', range.to);
  }
  const history = useQuery({
    queryKey: ['movementFeed', 'periods', periodParams.toString()],
    queryFn: ({ signal }) => api<History>('/movements/feed/periods?' + periodParams, { signal }),
    refetchInterval: 60000,
  });
  const months = history.data?.months ?? [];
  const expanded = scope === 'month' ? month : months.find((m) => m.month === params.get('expanded'))?.month;
  const cardOnly = !hidden && expanded && months.some((m) => m.month === expanded && m.count === 0);
  const feedParams = new URLSearchParams(filters);
  if (cardOnly) feedParams.set('consumption', 'true');
  if (expanded) {
    const bounds = monthBounds(expanded);
    feedParams.set('from', bounds.from);
    feedParams.set('to', bounds.to);
  }
  feedParams.set('page', String(page));
  feedParams.set('size', '20');
  const query = useQuery({
    queryKey: ['movementFeed', feedParams.toString()],
    enabled: !!expanded,
    queryFn: ({ signal }) => api<FinancialRecordPage>('/movements/feed?' + feedParams, { signal }),
    refetchInterval: 60000,
  });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: () => api<Account[]>('/accounts') });
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') });

  function change(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (Object.keys(values).some((key) => !['page', 'detail', 'entry', 'new'].includes(key))) next.delete('page');
    // Apply the URL before the next action can read the previous filters.
    setParams(next, { replace: true, flushSync: true });
  }
  function choosePeriod(value: string, nextScope = 'month') {
    change({ month: value, scope: nextScope === 'month' ? '' : nextScope, expanded: '' });
  }
  function shift(step: number) {
    const date = new Date(month + '-01T12:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + step * (scope === 'year' ? 12 : 1));
    choosePeriod(date.toISOString().slice(0, 7), scope);
  }
  function apply(draft: URLSearchParams) {
    change(Object.fromEntries(advancedKeys.map((key) => [key, draft.get(key) ?? ''])));
    setFiltersOpen(false);
  }
  const reset = Object.fromEntries(advancedKeys.map((k) => [k, '']));
  const kind = params.get('kind') ?? '';
  const unclassified = params.get('category') === 'uncategorized';
  const filtered = !!search || ['kind', 'account', 'category', 'status', 'consumption'].some((k) => params.has(k));
  const list = (
    <>
      {cardOnly && (
        <Alert severity="info">Neste período só há compras de faturas conciliadas para estes filtros.</Alert>
      )}
      {params.get('category') === 'uncategorized' && query.data && categories.data && (
        <CategoryGroups key={feedParams.toString()} records={query.data.items} categories={categories.data} />
      )}
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <Failure error={query.error} retry={() => void query.refetch()} />
      ) : (
        <Paper variant="outlined">
          {query.data.items.length === 0 ? (
            <Empty title="Nenhuma movimentação neste período">
              Ajuste os filtros. Registros bancários recebidos aparecem aqui automaticamente. Para restaurar um
              registro, selecione Ocultas em Filtros.
            </Empty>
          ) : (
            <>
              <TableContainer sx={{ display: { xs: 'none', md: 'block' } }}>
                <Table aria-label="Movimentações">
                  <TableHead>
                    <TableRow>
                      <TableCell>Descrição / conta</TableCell>
                      <TableCell>Operação</TableCell>
                      <TableCell>Natureza</TableCell>
                      <TableCell>Situação</TableCell>
                      <TableCell align="right">Valor</TableCell>
                      <TableCell>Detalhes</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {query.data.items.map((m) => (
                      <TableRow key={m.id} hover>
                        <TableCell sx={{ maxWidth: 260, overflowWrap: 'anywhere' }}>
                          <Typography fontWeight={600} variant="body2">
                            {m.description}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {accounts.data?.find((a) => a.id === m.accountId)?.name}
                            {m.bankEntryId ? ' · Banco' : ''}
                          </Typography>
                          <Typography variant="caption" display="block">
                            {isInvestment(m) ? null : m.categoryId
                              ? categories.data?.find((c) => c.id === m.categoryId)?.name
                              : ['INCOME', 'EXPENSE'].includes(m.kind)
                                ? 'Sem categoria'
                                : ''}
                            {categoryNote(m)}
                          </Typography>
                        </TableCell>
                        <TableCell>{civilDate(m.operationDate)}</TableCell>
                        <TableCell>{recordNature(m) ?? kindLabels[m.kind]}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            variant="outlined"
                            label={
                              m.status === 'CANCELLED'
                                ? 'Cancelado nos relatórios'
                                : m.bankProviderStatus
                                  ? m.bankProviderStatus === 'POSTED'
                                    ? 'Efetivado no banco'
                                    : 'Pendente no banco'
                                  : statusLabels[m.status]
                            }
                            color={
                              m.status === 'CONFIRMED' ? 'success' : m.status === 'PLANNED' ? 'warning' : 'default'
                            }
                          />
                        </TableCell>
                        <TableCell align="right" className="money" sx={{ color: amountColor(m) }}>
                          {signedAmount(m)}
                        </TableCell>
                        <TableCell>
                          <Button
                            onClick={() =>
                              m.source === 'CARD'
                                ? setCardDetail(m.id)
                                : m.bankEntryId
                                  ? setBankDetail(m)
                                  : change({ detail: m.id })
                            }
                            aria-label={'Detalhes de ' + m.description}
                          >
                            Ver
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <Stack
                sx={{ display: { md: 'none' } }}
                divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />}
              >
                {query.data.items.map((m) => (
                  <Box key={m.id} p={2}>
                    <Typography fontWeight={650} sx={{ overflowWrap: 'anywhere' }}>
                      {m.description}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {civilDate(m.operationDate)} · {recordNature(m) ?? kindLabels[m.kind]}
                    </Typography>
                    <Typography variant="caption">
                      {isInvestment(m) ? null : m.categoryId ? categories.data?.find((c) => c.id === m.categoryId)?.name : 'Sem categoria'}
                      {categoryNote(m)}
                    </Typography>
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      flexWrap="wrap"
                      gap={1}
                      mt={1}
                    >
                      <Typography className="money" fontWeight={650} color={amountColor(m)}>
                        {signedAmount(m)}
                      </Typography>
                      <Chip
                        size="small"
                        label={
                          m.status === 'CANCELLED'
                            ? 'Cancelado nos relatórios'
                            : m.bankProviderStatus
                              ? m.bankProviderStatus === 'POSTED'
                                ? 'Efetivado no banco'
                                : 'Pendente no banco'
                              : statusLabels[m.status]
                        }
                      />
                      <Button
                        onClick={() =>
                          m.source === 'CARD'
                            ? setCardDetail(m.id)
                            : m.bankEntryId
                              ? setBankDetail(m)
                              : change({ detail: m.id })
                        }
                      >
                        Detalhes
                      </Button>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            </>
          )}
          <Stack direction="row" justifyContent="space-between" alignItems="center" p={2} gap={1} flexWrap="wrap">
            <Typography variant="body2" color="text.secondary">
              {query.data.total} registro(s) · Página {page + 1} de {Math.max(query.data.pages, 1)}
            </Typography>
            <Stack direction="row">
              <Button disabled={page === 0} onClick={() => change({ page: String(page - 1) })}>
                Anterior
              </Button>
              <Button disabled={page + 1 >= query.data.pages} onClick={() => change({ page: String(page + 1) })}>
                Próxima
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}
    </>
  );
  return (
    <>
      <CategoryAutomationSync />
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} mb={2} flexWrap="wrap">
        <Typography component="h1" variant="h4" sx={{ fontSize: { xs: '1.4rem', sm: '1.85rem' } }}>
          Movimentações
        </Typography>
        <Button
          variant="contained"
          aria-label="Nova movimentação"
          onClick={() => change({ new: '1', hidden: '' })}
          sx={{ minWidth: 44, px: 1.5 }}
        >
          <Add />
          <Box component="span" sx={{ ml: 1, display: { xs: 'none', sm: 'inline' } }}>
            Nova movimentação
          </Box>
        </Button>
      </Stack>
      <Stack direction="row" gap={0.5} alignItems="center" justifyContent="space-between" flexWrap="wrap" mb={1.5}>
        <Stack direction="row" alignItems="center" gap={0.5}>
          {scope === 'all' ? (
            <Typography variant="h6">Todo o histórico</Typography>
          ) : (
            <>
              <IconButton
                aria-label={scope === 'year' ? 'Ano anterior' : 'Mês anterior'}
                disabled={scope === 'year' ? year === '1900' : month === '1900-01'}
                onClick={() => shift(-1)}
              >
                <ChevronLeft />
              </IconButton>
              {scope === 'year' ? (
                <Typography fontWeight={700}>{year}</Typography>
              ) : (
                <TextField
                  type="month"
                  value={month}
                  sx={{
                    width: 'min(210px, calc(100vw - 120px))',
                    '& fieldset': { border: 0 },
                    '& input': { fontWeight: 650, px: 1 },
                  }}
                  slotProps={{ htmlInput: { 'aria-label': 'Mês do filtro', min: '1900-01', max: '2200-12' } }}
                  onChange={(e) => {
                    if (e.target.value) choosePeriod(e.target.value);
                  }}
                />
              )}
              <IconButton
                aria-label={scope === 'year' ? 'Próximo ano' : 'Próximo mês'}
                disabled={scope === 'year' ? year === '2200' : month === '2200-12'}
                onClick={() => shift(1)}
              >
                <ChevronRight />
              </IconButton>
            </>
          )}
        </Stack>
        <Stack
          direction="row"
          gap={0.5}
          sx={{
            '& button': { minWidth: 0, px: { xs: 1, sm: 1.5 } },
            '& button[aria-pressed=true]': { bgcolor: '#e4edff', color: 'primary.dark' },
          }}
        >
          {scope !== 'month' && <Button onClick={() => choosePeriod(month)}>Mês</Button>}
          <Button aria-pressed={scope === 'month' && month === current} onClick={() => choosePeriod(current)}>
            Este mês
          </Button>
          <Button
            aria-pressed={scope === 'year'}
            variant={scope === 'year' ? 'outlined' : 'text'}
            onClick={() => choosePeriod(month, 'year')}
          >
            Ano
          </Button>
          <Button
            aria-pressed={scope === 'all'}
            variant={scope === 'all' ? 'outlined' : 'text'}
            onClick={() => choosePeriod(month, 'all')}
          >
            Todos
          </Button>
        </Stack>
      </Stack>
      {hidden && (
        <Button sx={{ mb: 1 }} onClick={() => change({ hidden: '' })}>
          Voltar ao extrato
        </Button>
      )}
      {history.error ? (
        <Failure error={history.error} retry={() => void history.refetch()} />
      ) : history.isPending ? (
        <Loading />
      ) : (
        !hidden && (
          <StatementSummary
            history={history.data}
            month={expanded}
            filtered={filtered}
            current={scope === 'month' && month === current}
            onKind={(value) =>
              change({ kind: value, status: value ? 'CONFIRMED' : '', consumption: value ? 'true' : '' })
            }
          />
        )
      )}
      {notice && (
        <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 2 }}>
          {notice}
        </Alert>
      )}
      <Stack direction="row" gap={1} mb={1} alignItems="center">
        <TextField
          placeholder="Pesquisar"
          value={params.get('text') ?? ''}
          onChange={(e) => change({ text: e.target.value })}
          slotProps={{
            htmlInput: { 'aria-label': 'Pesquisar descrição', maxLength: 200 },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
            },
          }}
        />
        <Button
          variant="outlined"
          startIcon={<Tune />}
          sx={{ flexShrink: 0, bgcolor: 'white' }}
          onClick={() => setFiltersOpen(true)}
        >
          Filtros{active.length > 0 ? ' (' + active.length + ')' : ''}
        </Button>
      </Stack>
      {filtersOpen && (
        <StatementFilters
          initial={params}
          accounts={accounts.data ?? []}
          categories={categories.data ?? []}
          close={() => setFiltersOpen(false)}
          apply={apply}
        />
      )}
      <Stack
        direction="row"
        flexWrap="wrap"
        gap={0.5}
        mb={1.5}
        sx={{
          '& button': { minWidth: 0, px: 1, fontSize: { xs: 12, sm: 14 } },
          '& button[aria-pressed=true]': { bgcolor: '#e4edff', color: 'primary.dark' },
        }}
      >
        <Button
          aria-pressed={!kind && !unclassified}
          onClick={() =>
            change({
              kind: '',
              status: '',
              consumption: '',
              category: unclassified ? '' : (params.get('category') ?? ''),
            })
          }
        >
          Todas
        </Button>
        <Button aria-pressed={kind === 'INCOME'} onClick={() => change({ kind: kind === 'INCOME' ? '' : 'INCOME', consumption: hidden||kind === 'INCOME'?'':'true' })}>
          Receitas
        </Button>
        <Button aria-pressed={kind === 'EXPENSE'} onClick={() => change({ kind: kind === 'EXPENSE' ? '' : 'EXPENSE', consumption: hidden||kind === 'EXPENSE'?'':'true' })}>
          Despesas
        </Button>
        <Button
          aria-label="Mostrar sem categoria"
          aria-pressed={unclassified}
          onClick={() => change({ category: unclassified ? '' : 'uncategorized' })}
        >
          Sem categoria
        </Button>
      </Stack>
      {(active.length > 0 || search) && (
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" mb={1}>
          {active.map((key) => {
            const value = params.get(key)!;
            const labels: Record<string, string> = {
              ...kindLabels,
              ...statusLabels,
              competence: 'Competência',
              settledDate: 'Efetivação',
              operationDate: 'Operação',
              uncategorized: 'Sem categoria',
              asc: 'Crescente',
              desc: 'Decrescente',
              amount: 'Valor',
              description: 'Descrição',
              dueDate: 'Vencimento',
            };
            const label =
              key === 'hidden'
                ? 'Ocultas'
                : key === 'consumption'
                  ? 'Renda e consumo'
                  : key === 'account'
                    ? (accounts.data?.find((a) => a.id === value)?.name ?? 'Conta')
                    : key === 'category' && !unclassified
                      ? (categories.data?.find((c) => c.id === value)?.name ?? 'Categoria')
                      : (labels[value] ?? value);
            return (
              <Chip
                key={key}
                size="small"
                sx={{ maxWidth: '100%' }}
                label={label}
                onDelete={() => change({ [key]: '' })}
              />
            );
          })}
          <Button onClick={() => change({ ...reset, text: '' })}>Limpar filtros</Button>
        </Stack>
      )}
      {scope === 'month'
        ? list
        : months.map((row) => (
            <Paper variant="outlined" key={row.month} sx={{ mb: 1 }}>
              <MonthHeading
                month={monthName(row.month)}
                hidden={hidden}
                totals={row}
                expanded={row.month === expanded}
                toggle={() => change({ expanded: expanded === row.month ? '' : row.month })}
              />
              {expanded === row.month && list}
            </Paper>
          ))}
      {scope !== 'month' && history.isSuccess && !months.length && (
        <Empty title="Nenhuma movimentação neste período">Ajuste o período ou os filtros.</Empty>
      )}
      {params.has('new') && (
        <MovementForm
          onClose={() => change({ new: '' })}
          onSuccess={() => {
            change({ new: '' });
            setNotice('Movimentação salva com sucesso.');
          }}
        />
      )}
      {linkedId && linkedRecord.isPending && <Loading />}
      {linkedId && linkedRecord.error && <Failure error={linkedRecord.error} />}
      {(bankDetail || (linkedRecord.data && linkedId)) && (
        <BankRecordDetail
          record={(bankDetail ?? linkedRecord.data)!}
          onClose={() => {
            setBankDetail(null);
            if (linkedId) change({ entry: '' });
          }}
        />
      )}
      {cardDetail && <CardChargeEditor id={cardDetail} onClose={() => setCardDetail(null)} />}
      {params.get('detail') && <MovementDetail id={params.get('detail')!} onClose={() => change({ detail: '' })} />}
    </>
  );
}
