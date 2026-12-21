import { Link } from 'react-router-dom';
import { useState } from 'react';
import { AddRounded, ChevronRight, FlagOutlined, LinkOutlined } from '@mui/icons-material';
import { Button, LinearProgress } from '@mui/material';
import { bankDateTime, civilDate } from '../../lib/format';
import { amount, percent, holdings, type Wallet, type Detail } from './wallet';
import reserve from './reserve.svg';
import trip from './trip.svg';
function bar(v: string | null, label: string) {
  if (v == null) return null;
  return (
    <LinearProgress aria-label={label} variant="determinate" value={Math.max(0, Math.min(100, Number(v)))} />
  );
}
export function GoalOverview({ wallet: w, hidden }: { wallet: Wallet; hidden: boolean }) {
  return (
    <section className="sheet goalhead">
      <div>
        <b>Investido nos bancos</b>
        <strong className="big">{amount(w.invested, hidden)}</strong>
        <small>Leitura · {bankDateTime(w.checkedAt)}</small>
      </div>
      {!w.partial && (
        <div>
          <div className="row">
            <b>Vinculado a metas</b>
            {!hidden && <b className="accent">{percent(w.assignedPercent)}</b>}
          </div>
          {!hidden && bar(w.assignedPercent, 'Parcela vinculada')}
          <div className="row">
            <div>
              <b>{amount(w.assigned, hidden)}</b>
              <small>Com meta</small>
            </div>
            <div style={{ textAlign: 'right' }}>
              <b>{amount(w.unassigned, hidden)}</b>
              <small>Sem meta</small>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
export function InvestmentGoals({
  wallet,
  hidden,
  select,
}: {
  wallet: Wallet;
  hidden: boolean;
  select: (h: Detail) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const items = holdings(wallet),
    linked = items.filter((p) => p.goal && p.status === 'ACTIVE'),
    free = items.filter((p) => !p.goal && p.status === 'ACTIVE');
  return (
    <>
      <div className="row title">
        <h2>Suas metas</h2>
        <Link to="/goals?chat=1">
          <AddRounded /> Nova meta
        </Link>
      </div>
      <div className="goals">
        {linked.map((h) => {
          const g = h.goal!;
          const travel = /viagem|viajar|férias|praia/i.test(g.title);
          return (
            <article className="sheet goal" key={g.id}>
              <img src={travel ? trip : reserve} alt="" />
              <div>
                <div className="row">
                  <h3>{g.title}</h3>
                  {!hidden && <b className="accent">{percent(g.percent)}</b>}
                </div>
                <strong>
                  {amount(h.balance, hidden)} <small>de {amount(g.target, hidden)}</small>
                </strong>
                {!hidden && bar(g.percent, g.title)}
                <div className="row">
                  <small>
                    {!hidden && Number(g.missing) === 0
                      ? 'Alvo atingido'
                      : 'Faltam ' + amount(g.missing, hidden)}
                  </small>
                  <Link to={'/goals?goal=' + g.id}>
                    Ver meta <ChevronRight />
                  </Link>
                </div>
                <div className="row foot">
                  <span className="pair">
                    <LinkOutlined />
                    {h.product} · {h.bank}
                  </span>
                  <Button size="small" onClick={() => select(h)}>
                    Alterar vínculo
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {!linked.length && (
        <div className="sheet">
          Nenhuma posição ativa vinculada. Escolha um investimento abaixo ou{' '}
          <Link to="/goals">consulte suas metas</Link>.
        </div>
      )}
      {free.length > 0 && (
        <section className="sheet free">
          <button
            className="row"
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <span className="logo">
              <FlagOutlined />
            </span>
            <span className="grow">
              <b>Sem meta</b>
              <small>{free.length === 1 ? '1 posição' : free.length + ' posições'}</small>
            </span>
            <span style={{ textAlign: 'right' }}>
              <b>{amount(wallet.unassigned, hidden)}</b>
              <small className="accent">Escolher meta</small>
            </span>
            <ChevronRight />
          </button>
          {expanded &&
            free.map((h) => (
              <button key={h.id} className="holding" onClick={() => select(h)}>
                <span className="grow">
                  {h.name}
                  <small>
                    {h.product} · {h.bank} · {civilDate(h.date)}
                  </small>
                </span>
                <b>{amount(h.balance, hidden)}</b>
                <ChevronRight />
              </button>
            ))}
        </section>
      )}
      <p className="note" style={{ display: 'block' }}>
        Comparação com as posições ativas do banco. O progresso informado manualmente fica em{' '}
        <Link to="/goals">Metas</Link>.
      </p>
    </>
  );
}
