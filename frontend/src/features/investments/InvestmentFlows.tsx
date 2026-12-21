import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  MenuItem,
  Select,
  Tooltip,
} from '@mui/material';
import { ChevronLeft, ChevronRight, NorthEastRounded, SouthWestRounded } from '@mui/icons-material';
import { amount, shiftMonth, type Summary, type Monthly } from './wallet';
import { civilDate, monthLabel } from '../../lib/format';
function History({
  rows,
  month,
  change,
}: {
  rows: Monthly[];
  month: string;
  change: (value: string) => void;
}) {
  const max = Math.max(1, ...rows.flatMap((x) => [Number(x.contributions), Number(x.withdrawals)]));
  const step = 10 ** Math.floor(Math.log10(max / 4));
  const ceiling = Math.ceil(max / 4 / step) * step * 4;
  return (
    <div className="sheet">
      <h3>
        Últimos 6 meses <small>· R$</small>
      </h3>
      <div className="legend">
        <span>Aplicações</span>
        <span>Resgates</span>
      </div>
      <div className="plot">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="tick" style={{ bottom: i * 25 + '%' }}>
            <span>
              {((i * ceiling) / 4).toLocaleString('pt-BR', {
                notation: 'compact',
                maximumSignificantDigits: 3,
              })}
            </span>
          </div>
        ))}
        {rows.map((x) => {
          const title =
            monthLabel(x.month) +
            (x.contributions == null
              ? ' · Sem registros identificados'
              : ' · Aplicações ' +
                amount(x.contributions, false) +
                ' · Resgates ' +
                amount(x.withdrawals, false));
          return (
            <Tooltip title={title} key={x.month} arrow>
              <button
                type="button"
                className="bar"
                aria-label={title}
                aria-current={x.month === month ? 'date' : undefined}
                disabled={x.month < '1900-01'}
                onClick={() => change(x.month)}
              >
                {x.contributions == null ? (
                  <span>—</span>
                ) : (
                  <>
                    <i style={{ height: (Number(x.contributions) * 100) / ceiling + '%' }} />
                    <i style={{ height: (Number(x.withdrawals) * 100) / ceiling + '%' }} />
                  </>
                )}
                <b>{monthLabel(x.month).split('.')[0].slice(0, 3)}</b>
              </button>
            </Tooltip>
          );
        })}
      </div>
      {rows.some((x) => x.contributions == null) && <small>— Sem registros identificados.</small>}
    </div>
  );
}
function Period({ month, change }: { month: string; change: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(month.slice(0, 4));
  const label = (v: string) =>
    new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long' }).format(new Date(v + '-01T00:00Z'));
  return (
    <>
      <Button
        aria-label={'Escolher mês, ' + monthLabel(month)}
        onClick={() => {
          setYear(month.slice(0, 4));
          setOpen(true);
        }}
        sx={{ textTransform: 'none', color: 'inherit', fontSize: { xs: 12, sm: 14 }, px: 0.5 }}
      >
        {label(month)} {month.slice(0, 4)}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="picker-title" maxWidth="xs">
        <DialogTitle id="picker-title">Escolha o mês</DialogTitle>
        <DialogContent>
          <Select
            fullWidth
            size="small"
            value={year}
            inputProps={{ 'aria-label': 'Ano' }}
            onChange={(e) => setYear(e.target.value)}
          >
            {Array.from({ length: 301 }, (_, i) => (
              <MenuItem key={i} value={String(1900 + i)}>
                {1900 + i}
              </MenuItem>
            ))}
          </Select>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit,minmax(92px,1fr))',
              gap: 4,
              marginTop: 14,
            }}
          >
            {Array.from({ length: 12 }, (_, i) => {
              const v = year + '-' + String(i + 1).padStart(2, '0');
              return (
                <Button
                  key={v}
                  variant={v === month ? 'contained' : 'text'}
                  onClick={() => {
                    change(v);
                    setOpen(false);
                  }}
                >
                  {label(v)}
                </Button>
              );
            })}
          </div>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancelar</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
export function FlowOverview({
  data,
  month,
  change,
  hidden,
}: {
  data?: Summary;
  month: string;
  change: (value: string) => void;
  hidden: boolean;
}) {
  return (
    <>
      <div className="row title">
        <h2>Aportes e resgates</h2>
        <div className="pair picker">
          <IconButton
            aria-label="Mês anterior"
            onClick={() => change(shiftMonth(month, -1))}
            disabled={month <= '1900-01'}
          >
            <ChevronLeft />
          </IconButton>
          <Period month={month} change={change} />
          <IconButton
            aria-label="Próximo mês"
            onClick={() => change(shiftMonth(month, 1))}
            disabled={month >= '2200-12'}
          >
            <ChevronRight />
          </IconButton>
        </div>
      </div>
      {data && (
        <div className={'analysis ' + (hidden || !data.history?.length ? 'nochart' : '')}>
          {!hidden && data.history?.length > 0 && (
            <History rows={data.history} month={month} change={change} />
          )}
          <div className="stats">
            <div>
              <b>Aporte líquido</b>
              <strong className={'big ' + (data.netContributions.startsWith('-') ? '' : 'green')}>
                {amount(data.netContributions, hidden)}
              </strong>
              <small>{monthLabel(month)}</small>
            </div>
            <div>
              {[
                ['Aplicações', data.contributions],
                ['Resgates', data.withdrawals],
              ].map(([label, v]) => (
                <div key={label} className="line">
                  <span>{label}</span>
                  <b>{amount(v, hidden)}</b>
                </div>
              ))}
            </div>
            <small>Aplicações menos resgates identificados. Resgates podem incluir rendimentos.</small>
          </div>
        </div>
      )}
    </>
  );
}
export function FlowList({ data, month, hidden }: { data: Summary; month: string; hidden: boolean }) {
  const [filter, setFilter] = useState('ALL');
  const flows = data.flows.filter((x) => filter === 'ALL' || x.nature === filter);
  return (
    <>
      {data.suggestions.length > 0 && (
        <details className="sheet review">
          <summary>
            <b className="grow">Aguardando confirmação ({data.suggestions.length})</b>
            <ChevronRight className="arrow" />
          </summary>
          <small>Até 100 possíveis investimentos. Ainda não entram nos totais.</small>
          {data.suggestions.map((s) => (
            <div key={s.id} className="line">
              <div className="grow">
                {s.description}
                <small>
                  {s.nature === 'INVESTMENT_IN' ? 'Possível aplicação' : 'Possível resgate'} · {s.instrument}
                </small>
              </div>
              <Link to={'/movements?month=' + month + '&entry=' + s.id}>Revisar no extrato</Link>
            </div>
          ))}
        </details>
      )}
      <section className="sheet">
        <div className="row">
          <h2>
            {monthLabel(month)}{' '}
            <small>
              · {data.totalFlows} {data.totalFlows === 1 ? 'registro' : 'registros'}
            </small>
          </h2>
          <Select
            size="small"
            inputProps={{ 'aria-label': 'Filtrar movimentos' }}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <MenuItem value="ALL">Todos</MenuItem>
            <MenuItem value="INVESTMENT_IN">Aplicações</MenuItem>
            <MenuItem value="INVESTMENT_OUT">Resgates</MenuItem>
          </Select>
        </div>
        {!flows.length && <p>Nenhuma aplicação ou resgate identificado neste filtro.</p>}
        {flows.map((f) => {
          const incoming = f.nature === 'INVESTMENT_IN';
          return (
            <div className="flow" key={f.id}>
              <span className={'logo ' + (incoming ? 'positive' : '')}>
                {incoming ? <SouthWestRounded /> : <NorthEastRounded />}
              </span>
              <div className="grow">
                <b>
                  {f.description}
                  {f.instrument && !f.description.toUpperCase().includes(f.instrument.toUpperCase())
                    ? ' · ' + f.instrument
                    : ''}
                </b>
                <small>
                  {civilDate(f.date)} · {f.automatic ? 'Automático' : 'Confirmado por você'} ·{' '}
                  {f.destination || 'Sem vínculo com posição'}
                </small>
              </div>
              <div className="end">
                <b className={incoming ? 'green' : 'accent'}>
                  {hidden ? '' : incoming ? '+ ' : '− '}
                  {amount(f.amount, hidden)}
                </b>
                <Link to={'/movements?month=' + month + '&entry=' + f.id}>Conferir ou corrigir</Link>
              </div>
            </div>
          );
        })}
        {data.totalFlows > 100 && (
          <small>Filtro sobre os 100 registros mais recentes. Totais e gráfico incluem todos.</small>
        )}
      </section>
    </>
  );
}
