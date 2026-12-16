import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Box, Stack, Typography } from '@mui/material';
import { api } from '../../lib/api';
import { monthBounds } from '../../lib/format';
import type { Category, FinancialRecordPage } from '../../lib/types';
import { Failure, Loading } from '../../components/Shared';
import { RecordList } from '../movements/RecordList';

export function Recent({ month }: { month: string }) {
  const navigate = useNavigate();
  const filters = new URLSearchParams({
    ...monthBounds(month),
    status: 'CONFIRMED',
    size: '4',
    sort: 'operationDate',
    direction: 'desc',
  });
  const feed = useQuery({
    queryKey: ['movementFeed', filters.toString()],
    queryFn: ({ signal }) => api<FinancialRecordPage>('/movements/feed?' + filters, { signal }),
    refetchInterval: 60000,
  });
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories') });
  const url = '/movements?month=' + month + '&status=CONFIRMED';
  return (
    <Box component="section" sx={{ minWidth: 0 }}>
      <Stack direction="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap={1}>
        <Typography variant="h6" component="h2">
          Últimas movimentações
        </Typography>
        <Typography component={Link} variant="body2" to={url}>
          Abrir extrato
        </Typography>
      </Stack>
      {feed.isPending ? (
        <Loading />
      ) : feed.error ? (
        <Failure error={feed.error} retry={() => void feed.refetch()} />
      ) : !feed.data.items.length ? (
        <Typography variant="body2" color="text.secondary" mt={2}>
          Nenhuma operação efetivada neste mês.
        </Typography>
      ) : (
        <RecordList
          compact
          items={feed.data.items}
          categories={categories.data}
          open={(m) => navigate(url + (m.bankEntryId ? '&entry=' + m.bankEntryId : '&detail=' + m.id))}
        />
      )}
    </Box>
  );
}
