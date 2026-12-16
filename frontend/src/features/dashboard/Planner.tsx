import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Stack,
  Typography,
} from '@mui/material';
import CalculateOutlined from '@mui/icons-material/CalculateOutlined';
import FlagOutlined from '@mui/icons-material/FlagOutlined';
import { api } from '../../lib/api';
import { money, monthLabel } from '../../lib/format';
import { Failure, Loading } from '../../components/Shared';
import type { PlanningContext } from '../goals/PlanningFinances';
import type { BudgetMonth } from '../budgets/Budgets';
import { PurchaseSimulation } from './PurchaseSimulation';

export function Planner({ month }: { month: string }) {
  const [simulate, setSimulate] = useState(false);
  const plan = useQuery({
    queryKey: ['planningFinances'],
    queryFn: () => api<PlanningContext>('/goals/finances'),
  });
  const budget = useQuery({
    queryKey: ['budgets', month],
    queryFn: () => api<BudgetMonth>('/budgets?month=' + month),
  });
  const categories = budget.data?.categories.filter((c) => !c.archived) ?? [];
  return (
    <Box
      component="section"
      sx={{
        p: { xs: 0.5, sm: 1.5 },
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 1,
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Stack direction="row" alignItems="center" gap={1}>
          <FlagOutlined color="primary" />
          <Typography component="h2" variant="h6">
            Margem estimada
          </Typography>
        </Stack>
        <Typography color="text.secondary" variant="body2">
          {monthLabel(month)}
        </Typography>
      </Stack>
      {plan.isPending ? (
        <Loading />
      ) : plan.error ? (
        <Failure error={plan.error} retry={() => void plan.refetch()} />
      ) : plan.data.monthlyResult === null ? (
        <Stack alignItems="start">
          <Typography variant="body2">
            Informe sua renda e seus gastos para estimar a margem do mês.
          </Typography>
          <Button component={Link} to="/goals">
            Completar planejamento
          </Button>
        </Stack>
      ) : (
        <div>
          <Typography
            className="money"
            variant="h4"
            mt={0.4}
            color={plan.data.monthlyResult.startsWith('-') ? 'error.main' : 'text.primary'}
          >
            {money(plan.data.monthlyResult)}
          </Typography>
          <Typography variant="body2" mt={0.8} color="text.secondary">
            Já considera metas de <Link to="/goals">{money(plan.data.existingGoalContributions)}</Link>
          </Typography>
        </div>
      )}
      <Button variant="contained" onClick={() => setSimulate(true)} startIcon={<CalculateOutlined />}>
        Simular uma compra
      </Button>
      <Dialog open={simulate} onClose={() => setSimulate(false)} aria-labelledby="simulation">
        <DialogTitle id="simulation">Simular uma compra</DialogTitle>
        <DialogContent dividers>
          {budget.isPending ? (
            <Loading />
          ) : budget.error ? (
            <Failure error={budget.error} retry={() => void budget.refetch()} />
          ) : categories.length ? (
            <PurchaseSimulation categories={categories} />
          ) : (
            <Typography>
              Adicione uma <Link to="/categories">categoria</Link> para simular.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSimulate(false)}>Fechar</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
