import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { Failure, MoneyInput } from '../../components/Shared';
import { api, json } from '../../lib/api';
import { money } from '../../lib/format';
import type { BudgetRow } from '../budgets/Budgets';

export function PurchaseSimulation({ categories }: { categories: BudgetRow[] }) {
  const [amount, setAmount] = useState(''),
    [category, setCategory] = useState('');
  const simulation = useMutation({
    mutationFn: () =>
      api<{ afterGoals: string | null; remainingBudget: string | null }>('/goals/simulate', {
        method: 'POST',
        body: json({ categoryId: category, amount }),
      }),
  });
  return (
    <Stack gap={1.5} mt={2}>
      <Typography>Simule um gasto adicional à previsão do mês atual.</Typography>
      <MoneyInput
        label="Valor da compra"
        value={amount}
        onChange={(v) => {
          setAmount(v);
          simulation.reset();
        }}
      />
      <TextField
        select
        label="Categoria da compra"
        value={category}
        onChange={(e) => {
          setCategory(e.target.value);
          simulation.reset();
        }}
      >
        {categories.map((c) => (
          <MenuItem key={c.categoryId} value={c.categoryId}>
            {c.name}
          </MenuItem>
        ))}
      </TextField>
      <Button
        variant="outlined"
        disabled={!amount || !category || simulation.isPending}
        onClick={() => simulation.mutate()}
      >
        Simular
      </Button>
      {simulation.error && <Failure error={simulation.error} />}
      {simulation.data && (
        <Typography role="status">
          Limite da categoria após a compra{' '}
          {simulation.data.remainingBudget === null ? 'sem limite definido' : money(simulation.data.remainingBudget)} ·
          Margem após os aportes{' '}
          {simulation.data.afterGoals === null
            ? 'indisponível até completar o planejamento'
            : money(simulation.data.afterGoals)}
        </Typography>
      )}
    </Stack>
  );
}
