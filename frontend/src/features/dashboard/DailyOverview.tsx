import {PurchaseSimulation} from './PurchaseSimulation';
import {useQuery} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {Stack,Typography} from '@mui/material';
import {Failure,Loading,Panel} from '../../components/Shared';
import {api} from '../../lib/api';
import {bankDateTime,civilDate,money} from '../../lib/format';
import type {Account} from '../../lib/types';
import type {Upcoming} from '../budgets/UpcomingCommitments';
import type {BudgetMonth} from '../budgets/Budgets';
import type {PlanningContext} from '../goals/PlanningFinances';

export function DailyOverview({day}:{day:string}){
  const month=day.slice(0,7);
  const accounts=useQuery({queryKey:['accounts'],queryFn:()=>api<Account[]>('/accounts')});
  const commitments=useQuery({queryKey:['upcomingCommitments'],queryFn:()=>api<Upcoming>('/budgets/commitments'),refetchInterval:60000});
  const budget=useQuery({queryKey:['budgets',month],queryFn:()=>api<BudgetMonth>('/budgets?month='+month)});
  const plan=useQuery({queryKey:['planningFinances'],queryFn:()=>api<PlanningContext>('/goals/finances')});
  const end=new Date(day+'T12:00:00Z');
  end.setUTCDate(end.getUTCDate()+6);
  const due=commitments.data?.items.filter(i=>i.dueDate<=end.toISOString().slice(0,10)&&i.status!=='IDENTIFIED');
  const categories=budget.data?.categories.filter(c=>!c.archived)??[];
  return <Panel title="Hoje" subtitle={civilDate(day)}>
    <Stack gap={1.5} mb={2}>
      {accounts.error&&<Failure error={accounts.error}/>}
      {accounts.data?.filter(a=>!a.archived&&a.balanceSource==='BANK').map(a=><Typography key={a.id}>
        <Link to="/accounts">{a.name}</Link> · {a.balance===null?'Saldo indisponível':money(a.balance)} · Banco atualizado em {bankDateTime(a.bankUpdatedAt??null)}
      </Typography>)}
      <Typography fontWeight={600}><Link to="/budgets">Compromissos vencidos e dos próximos sete dias</Link></Typography>
      {commitments.isPending?<Loading/>:commitments.error?<Failure error={commitments.error}/>:due?.length?due.map(i=><Typography key={i.id+i.dueDate}>
        {i.description} · {money(i.amount)} · {civilDate(i.dueDate)} · {i.status==='REVIEW'?'Conferir no extrato':i.dueDate<day?'Vencido':'Previsto'}
      </Typography>):<Typography>Nenhum compromisso do orçamento pendente nesse período.</Typography>}
      <Typography fontWeight={600}><Link to={'/budgets?month='+month}>Limites disponíveis neste mês</Link></Typography>
      {budget.error&&<Failure error={budget.error}/>}
      {categories.filter(c=>c.remaining!==null).map(c=><Typography key={c.categoryId}>{c.name} · {money(c.remaining!)}</Typography>)}
      {budget.data&&!categories.some(c=>c.remaining!==null)&&<Typography>Nenhum limite ativo configurado para este mês.</Typography>}
      {plan.error&&<Failure error={plan.error}/>}
      {plan.data&&<Typography><Link to="/goals">Planejamento mensal</Link> · Aportes previstos {money(plan.data.existingGoalContributions)} · Margem após gastos e metas {plan.data.monthlyResult===null?'indisponível até informar renda e gastos':money(plan.data.monthlyResult)}</Typography>}
      <details><summary>Simular uma compra</summary><PurchaseSimulation categories={categories}/></details>
    </Stack>
  </Panel>;
}
