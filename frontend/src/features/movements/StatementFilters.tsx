import { useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from '@mui/material';
import { kindLabels, statusLabels } from '../../lib/format';
import type { Account, Category } from '../../lib/types';

export const advancedKeys = [
  'basis',
  'account',
  'category',
  'kind',
  'status',
  'sort',
  'direction',
  'hidden',
  'consumption',
];

export function StatementFilters({
  initial,
  accounts,
  categories,
  apply,
  close,
}: {
  initial: URLSearchParams;
  accounts: Account[];
  categories: Category[];
  apply: (values: URLSearchParams) => void;
  close: () => void;
}) {
  const [params, update] = useState(() => new URLSearchParams(initial));
  function setView(value: string) {
    const next = new URLSearchParams(params);
    next.delete('hidden');
    next.delete('consumption');
    if (value) next.set(value, 'true');
    update(next);
  }
  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    const defaults: Record<string, string> = { basis: 'operationDate', sort: 'operationDate', direction: 'desc' };
    if (value && value !== defaults[key]) next.set(key, value);
    else next.delete(key);
    update(next);
  }
  return (
    <Dialog fullWidth maxWidth="sm" open onClose={close} aria-labelledby="filter-title">
      <DialogTitle id="filter-title">Filtros e ordenação</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))' }, gap: 2, pt: 1 }}>
          <TextField
            select
            label="Exibir"
            value={
              params.get('hidden') === 'true' ? 'hidden' : params.get('consumption') === 'true' ? 'consumption' : ''
            }
            onChange={(e) => setView(e.target.value)}
            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
          >
            <MenuItem value="">Extrato completo</MenuItem>
            <MenuItem value="consumption">Renda e consumo</MenuItem>
            <MenuItem value="hidden">Ocultas</MenuItem>
          </TextField>
          <TextField
            select
            label="Filtrar pela data de"
            value={params.get('basis') ?? 'operationDate'}
            onChange={(e) => set('basis', e.target.value)}
          >
            <MenuItem value="operationDate">Operação</MenuItem>
            <MenuItem value="competence">Competência</MenuItem>
            <MenuItem value="settledDate">Efetivação</MenuItem>
          </TextField>
          <TextField
            select
            label="Conta"
            value={params.get('account') ?? ''}
            onChange={(e) => set('account', e.target.value)}
          >
            <MenuItem value="">Todas as contas</MenuItem>
            {accounts.map((a) => (
              <MenuItem key={a.id} value={a.id}>
                {a.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Categoria"
            value={params.get('category') ?? ''}
            onChange={(e) => set('category', e.target.value)}
          >
            <MenuItem value="">Todas as categorias</MenuItem>
            <MenuItem value="uncategorized">Sem categoria</MenuItem>
            {categories.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Natureza"
            value={params.get('kind') ?? ''}
            onChange={(e) => set('kind', e.target.value)}
          >
            <MenuItem value="">Todas</MenuItem>
            {Object.entries({ ...kindLabels, INCOME: 'Entrada / receita', EXPENSE: 'Saída / despesa' }).map(
              ([v, l]) => (
                <MenuItem key={v} value={v}>
                  {l}
                </MenuItem>
              ),
            )}
          </TextField>
          <TextField
            select
            label="Situação"
            value={params.get('status') ?? ''}
            onChange={(e) => set('status', e.target.value)}
          >
            <MenuItem value="">Todas</MenuItem>
            {Object.entries(statusLabels).map(([v, l]) => (
              <MenuItem key={v} value={v}>
                {l}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Ordenar por"
            value={params.get('sort') ?? 'operationDate'}
            onChange={(e) => set('sort', e.target.value)}
          >
            <MenuItem value="operationDate">Data da operação</MenuItem>
            <MenuItem value="amount">Valor</MenuItem>
            <MenuItem value="description">Descrição</MenuItem>
            <MenuItem value="dueDate">Vencimento</MenuItem>
          </TextField>
          <TextField
            select
            label="Ordem"
            value={params.get('direction') ?? 'desc'}
            onChange={(e) => set('direction', e.target.value)}
          >
            <MenuItem value="desc">Decrescente</MenuItem>
            <MenuItem value="asc">Crescente</MenuItem>
          </TextField>
        </Box>
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 0.5, '& button': { px: 1, minWidth: 0, ml: '0!important' } }}>
        <Button onClick={() => update(new URLSearchParams())} sx={{ mr: 'auto' }}>
          Limpar
        </Button>
        <Button onClick={close}>Cancelar</Button>
        <Button variant="contained" onClick={() => apply(params)}>
          Aplicar filtros
        </Button>
      </DialogActions>
    </Dialog>
  );
}
