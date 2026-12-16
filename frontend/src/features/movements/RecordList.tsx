import { Fragment } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { CategoryMark } from '../../components/CategoryMark';
import type { Account, Category, FinancialRecord } from '../../lib/types';
import { civilDate, kindLabels, money, statusLabels, today } from '../../lib/format';
import { recordNature, categoryNote, isInvestment } from './recordLabels';

function dayName(date: string, now: string) {
  if (date === now) return 'Hoje';
  const yesterday = new Date(now + 'T12:00Z');
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return date === yesterday.toISOString().slice(0, 10) ? 'Ontem' : civilDate(date);
}
export function RecordList({
  items,
  categories,
  accounts,
  open,
  group = true,
  compact = false,
}: {
  items: FinancialRecord[];
  categories?: Category[];
  accounts?: Account[];
  open: (m: FinancialRecord) => void;
  group?: boolean;
  compact?: boolean;
}) {
  const now = today();
  return (
    <Box
      component="table"
      aria-label="Movimentações"
      sx={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: '100%' }}
    >
      <tbody>
        {items.map((m, index) => {
          const investment = isInvestment(m);
          const category = investment
            ? 'Investimentos'
            : m.categoryId
              ? (categories?.find((c) => c.id === m.categoryId)?.name ?? 'Categoria')
              : ['INCOME', 'EXPENSE'].includes(m.kind)
                ? 'Sem categoria'
                : kindLabels[m.kind];
          const account = accounts?.find((a) => a.id === m.accountId)?.name;
          const nature = recordNature(m);
          const status =
            m.status === 'CANCELLED'
              ? 'Cancelado nos relatórios'
              : m.bankProviderStatus && m.bankProviderStatus !== 'POSTED'
                ? 'Pendente no banco'
                : m.status === 'CONFIRMED'
                  ? ''
                  : statusLabels[m.status];
          const negative = m.amount.startsWith('-');
          const ordinary = ['INCOME', 'EXPENSE'].includes(m.kind);
          const incoming = (m.kind === 'INCOME') !== negative;
          const value = ordinary
            ? (incoming ? '+' : '−') + money(m.amount.replace(/^-/, ''))
            : money(m.amount);
          const color = investment
            ? 'primary.main'
            : !ordinary || status
              ? 'text.primary'
              : incoming
                ? 'success.main'
                : 'error.main';
          const heading = group && items[index - 1]?.operationDate !== m.operationDate;
          const id = 'record-' + m.id;
          return (
            <Fragment key={m.source + m.id}>
              {heading && (
                <tr>
                  <Box
                    component="th"
                    scope="row"
                    sx={{
                      textAlign: 'left',
                      color: 'text.secondary',
                      fontSize: 12,
                      px: 1.5,
                      pt: 1.75,
                      pb: 0.5,
                      fontWeight: 600,
                    }}
                  >
                    {dayName(m.operationDate, now)}
                  </Box>
                </tr>
              )}
              <tr>
                <Box component="td" sx={{ p: 0, borderBottom: 1, borderColor: 'divider' }}>
                  <ButtonBase
                    aria-label={'Detalhes de ' + m.description}
                    aria-describedby={id + ' ' + id + '-value'}
                    onClick={() => open(m)}
                    sx={{
                      width: '100%',
                      textAlign: 'left',
                      display: 'grid',
                      gridTemplateColumns: 'auto minmax(0,1fr) auto',
                      columnGap: 1.25,
                      px: compact ? 0.5 : 1.5,
                      py: 1.3,
                      '&:hover': { bgcolor: 'action.hover' },
                      '&:focus-visible': { outlineOffset: -3 },
                    }}
                  >
                    <CategoryMark name={category} />
                    <Stack component="span" id={id} sx={{ overflowWrap: 'anywhere' }}>
                      <Typography component="span" variant="body2" fontWeight={650}>
                        {m.description}
                      </Typography>
                      <Typography component="span" variant="caption" color="text.secondary">
                        {!group && civilDate(m.operationDate) + ' · '}
                        {category}
                        {investment ? '' : categoryNote(m)}
                        {!compact && account && (
                          <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>
                            {' '}
                            · {account}
                          </Box>
                        )}
                        {nature && <Box component="span"> · {nature}</Box>}
                      </Typography>
                      {status && (
                        <Typography component="span" variant="caption" color="warning.main" fontWeight={650}>
                          {status}
                        </Typography>
                      )}
                    </Stack>
                    <Stack
                      component="span"
                      direction="row"
                      alignItems="center"
                      gap={0.5}
                      sx={{ maxWidth: { xs: '34vw', md: 180 } }}
                    >
                      <Typography
                        component="span"
                        id={id + '-value'}
                        className="money"
                        variant="body2"
                        fontWeight={750}
                        color={color}
                      >
                        {value}
                      </Typography>
                      {!compact && (
                        <ChevronRight
                          sx={{ fontSize: 18, color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}
                        />
                      )}
                    </Stack>
                  </ButtonBase>
                </Box>
              </tr>
            </Fragment>
          );
        })}
      </tbody>
    </Box>
  );
}
