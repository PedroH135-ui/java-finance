import { Link, useSearchParams } from 'react-router-dom';
import { today, monthLabel } from '../../lib/format';
import type { Summary } from '../../lib/types';
import { CategoryMark } from '../../components/CategoryMark';
import { useState, useRef, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { api, json } from '../../lib/api';
import { money } from '../../lib/format';
import { Failure, Loading, PageHeader } from '../../components/Shared';
import { PlanningFinances, type Assessment, type PlanningContext } from './PlanningFinances';
import { GoalPosition } from './GoalPosition';
interface State {
  target: string | null;
  saved: string | null;
  months: number | null;
  title: string;
}
interface Reply {
  message: string;
  state: State;
  monthly: string | null;
  available: string | null;
  ready: boolean;
  method: string;
  finances: PlanningContext;
  assessment: Assessment | null;
}
interface Goal {
  id: string;
  title: string;
  target: string;
  saved: string;
  months: number;
  monthly: string;
  version: number;
}
export function Goals({ assistant = false }: { assistant?: boolean }) {
  const client = useQueryClient(),
    [message, setMessage] = useState(''),
    [reply, setReply] = useState<Reply | null>(null),
    [messages, setMessages] = useState<{ role: string; text: string }[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [goalParams] = useSearchParams();
  const selected = goalParams.get('goal');
  const goals = useQuery({ queryKey: ['goals'], queryFn: () => api<Goal[]>('/goals') });
  useEffect(() => {
    if (selected && goals.isSuccess)
      document.getElementById('goal-' + selected)?.scrollIntoView({ block: 'center' });
  }, [selected, goals.isSuccess]);
  const [progress, setProgress] = useState<Record<string, string>>({});
  async function chat() {
    if (!message.trim()) return;
    setBusy(true);
    setError('');
    const text = message;
    try {
      const result = await api<Reply>('/goals/chat', {
        method: 'POST',
        body: json({ message: text, state: reply?.state ?? null }),
      });
      setMessages((previous) =>
        [...previous, { role: 'Você', text }, { role: 'Planejador', text: result.message }].slice(-20),
      );
      setReply(result);
      setMessage('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!reply?.ready) return;
    setBusy(true);
    setError('');
    try {
      await api('/goals', { method: 'POST', body: json({ ...reply.state, confirmed: true }) });
      await Promise.all(
        ['goals', 'planningFinances'].map((key) => client.invalidateQueries({ queryKey: [key] })),
      );
      setReply({ ...reply, ready: false, assessment: null });
      setNotice('Meta salva, sem reservar ou movimentar dinheiro.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function update(goal: Goal) {
    setBusy(true);
    setError('');
    try {
      await api('/goals/' + goal.id, {
        method: 'PATCH',
        body: json({ saved: progress[goal.id] ?? goal.saved, version: goal.version }),
      });
      await Promise.all(
        ['goals', 'planningFinances'].map((key) => client.invalidateQueries({ queryKey: [key] })),
      );
      setReply((previous) => (previous ? { ...previous, ready: false, assessment: null } : null));
      setNotice('Progresso informado atualizado. Recalcule propostas anteriores. Nenhum saldo foi alterado.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const finances = (
    <PlanningFinances
      key="finances"
      assessment={reply?.assessment ?? null}
      onChanged={() =>
        setReply((previous) => (previous ? { ...previous, ready: false, assessment: null } : null))
      }
    />
  );
  const input = useRef<HTMLInputElement>(null);
  const [question, setQuestion] = useState<'spend' | 'remaining' | null>(null);
  const month = today().slice(0, 7);
  const report = useQuery({
    queryKey: ['summary', month],
    queryFn: () => api<Summary>('/reports/summary?month=' + month),
    enabled: question === 'spend',
  });
  const top = report.data?.categories[0];
  const plan = useQuery({
    queryKey: ['planningFinances'],
    queryFn: () => api<PlanningContext>('/goals/finances'),
    enabled: question === 'remaining',
  });
  function draft(text: string) {
    setQuestion(null);
    setMessage(text);
    input.current?.focus();
    input.current?.select();
  }
  const chatPanel = (
    <Paper key="chat" variant="outlined" sx={{ p: 2, mb: 3 }}>
      <Stack spacing={2}>
        <Stack direction="row" flexWrap="wrap" gap={1} sx={{ '& button': { fontSize: 13, px: 1.5 } }}>
          <Button variant="outlined" onClick={() => setQuestion('remaining')}>
            Quanto posso gastar este mês?
          </Button>
          <Button variant="outlined" onClick={() => setQuestion('spend')}>
            Onde estou gastando mais?
          </Button>
          <Button
            variant="outlined"
            disabled={busy || !!message}
            onClick={() => draft('Quero viajar e guardar 3000 em 6 meses')}
          >
            Quero planejar uma viagem
          </Button>
          <Button
            variant="outlined"
            disabled={busy || !!message}
            onClick={() => draft('Posso comprar algo por 150 reais?')}
          >
            Posso fazer uma compra?
          </Button>
        </Stack>
        {question === 'spend' &&
          (report.isPending ? (
            <Loading />
          ) : report.error ? (
            <Failure error={report.error} />
          ) : top ? (
            <Stack direction="row" alignItems="center" gap={1} role="status">
              <CategoryMark name={top.name} />
              <Typography>
                Maior gasto por competência em {monthLabel(month)} ·{' '}
                <Link
                  to={
                    '/movements?status=CONFIRMED&basis=competence&consumption=true&kind=EXPENSE&month=' +
                    month +
                    '&category=' +
                    (top.id ?? 'uncategorized')
                  }
                >
                  {top.name} · {money(top.total)}
                </Link>
              </Typography>
            </Stack>
          ) : (
            <Typography role="status">Nenhuma despesa registrada neste mês.</Typography>
          ))}
        {question === 'remaining' &&
          (plan.isPending ? (
            <Loading />
          ) : plan.error ? (
            <Failure error={plan.error} />
          ) : (
            <Typography role="status">
              {plan.data.monthlyResult == null
                ? 'Complete a renda e os gastos para estimar sua margem.'
                : 'Margem mensal estimada após gastos e metas de ' +
                  money(plan.data.monthlyResult) +
                  '. Confira os vencimentos antes de gastar.'}{' '}
              <Link to="/goals">Ver plano</Link>
            </Typography>
          ))}
        <Stack spacing={1} role="log" aria-label="Conversa de planejamento">
          {messages.map((m, i) => (
            <Typography key={i}>
              <strong>{m.role}:</strong> {m.text}
            </Typography>
          ))}
        </Stack>
        <TextField
          inputRef={input}
          label="Converse sobre sua meta"
          helperText="Edite o valor e o prazo antes de enviar."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          multiline
          rows={2}
          slotProps={{ htmlInput: { maxLength: 600 } }}
        />
        <Button variant="contained" disabled={busy || !message.trim()} onClick={() => void chat()}>
          Enviar mensagem
        </Button>
        {reply?.ready && (
          <Button variant="outlined" disabled={busy} onClick={() => void save()}>
            Confirmar e salvar meta
          </Button>
        )}
        <Typography variant="caption">
          A conversa fica nesta tela. Só metas confirmadas são salvas. As estimativas dependem dos registros
          disponíveis e não reservam dinheiro.
        </Typography>
      </Stack>
    </Paper>
  );
  return (
    <>
      <PageHeader
        title={assistant ? 'Assistente' : 'Metas e planejamento'}
        action={
          <Button component={Link} to={assistant ? '/goals' : '/goals?chat=1'}>
            {assistant ? 'Ver minhas metas' : 'Abrir assistente'}
          </Button>
        }
      />
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {notice}
        </Alert>
      )}
      {assistant ? (
        <>
          {chatPanel}
          {reply && finances}
        </>
      ) : (
        <>
          {finances}
          <Typography variant="h6" mb={2}>
            Minhas metas
          </Typography>
          {goals.isPending ? (
            <Loading />
          ) : goals.error ? (
            <Failure error={goals.error} />
          ) : (
            <Stack spacing={2}>
              {goals.data.length === 0 ? (
                <Typography>Nenhuma meta salva.</Typography>
              ) : (
                goals.data.map((g) => (
                  <Paper
                    key={g.id}
                    id={'goal-' + g.id}
                    variant="outlined"
                    sx={{ p: 2, ...(selected === g.id ? { borderColor: 'primary.main' } : {}) }}
                  >
                    <Stack spacing={1.5}>
                      <Typography variant="h6">{g.title}</Typography>
                      <GoalPosition id={g.id} />
                      <Typography>
                        Objetivo: {money(g.target)} · Progresso informado: {money(g.saved)}
                      </Typography>
                      <Typography>
                        Plano: {money(g.monthly)} por mês, em {g.months} meses de planejamento.
                      </Typography>
                      <TextField
                        label={'Valor já reservado para ' + g.title}
                        value={progress[g.id] ?? g.saved}
                        onChange={(e) => setProgress({ ...progress, [g.id]: e.target.value })}
                      />
                      <Button disabled={busy} onClick={() => void update(g)}>
                        Salvar progresso informado
                      </Button>
                    </Stack>
                  </Paper>
                ))
              )}
            </Stack>
          )}
        </>
      )}{' '}
    </>
  );
}
