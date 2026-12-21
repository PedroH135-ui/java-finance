import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  MenuItem,
  Select,
  useTheme,
} from '@mui/material';
import { ChevronRight, InfoOutlined, KeyboardArrowDown, ArrowForward } from '@mui/icons-material';
import { bankDateTime, civilDate } from '../../lib/format';
import { investmentStatus, matchesPositionFilter, type PositionFilter } from './investmentStatus';
import { PositionGoal } from '../goals/GoalPosition';
import { amount, bankName, type Detail, type Wallet, type Position } from './wallet';
const count = (n: number) => (n === 1 ? '1 posição' : n + ' posições');
export function HoldingDialog({
  value,
  close,
  hidden,
}: {
  value: Detail;
  close: (saved?: boolean) => void;
  hidden: boolean;
}) {
  const theme = useTheme();
  return (
    <Dialog open onClose={() => close()} fullWidth maxWidth="xs" aria-labelledby="investment-detail">
      <DialogTitle id="investment-detail" sx={{ overflowWrap: 'anywhere' }}>
        {value.name}
      </DialogTitle>
      <DialogContent>
        <div className={'inv ' + theme.palette.mode}>
          <p>
            {value.bank} · {value.product} · {investmentStatus(value.status)}
          </p>
          <dl>
            {[
              ['Posição bancária', amount(value.balance, hidden)],
              ['Disponível para resgate', amount(value.available, hidden)],
              ['Rendimento informado', amount(value.profit, hidden)],
              ['Data de referência', civilDate(value.date)],
            ].map(([label, v]) => (
              <div className="line" key={label}>
                <dt>{label}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <small>
            Consulta em {bankDateTime(value.checkedAt)}. Valores não enviados pelo banco ficam indisponíveis.
          </small>
          {(value.status === 'ACTIVE' || value.goal) && (
            <>
              <h3 style={{ marginTop: 20 }}>Vínculo com meta</h3>
              <PositionGoal id={value.id} onSaved={() => close(true)} />
            </>
          )}
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => close()}>Fechar</Button>
      </DialogActions>
    </Dialog>
  );
}
export function BankInvestmentPositions({
  wallet,
  hidden,
  select,
  filter,
  setFilter,
}: {
  wallet: Wallet;
  hidden: boolean;
  select: (p: Detail) => void;
  filter: PositionFilter;
  setFilter: (f: PositionFilter) => void;
}) {
  const visible = wallet.banks
    .map((b) => ({
      ...b,
      products: b.products
        .map((p) => ({ ...p, positions: p.positions.filter((h) => matchesPositionFilter(h.status, filter)) }))
        .filter((p) => p.positions.length),
    }))
    .filter((b) => b.products.length);
  return (
    <>
      <div className="sheet">
        <div className="row">
          <h2>Por instituição</h2>
          <Select
            value={filter}
            size="small"
            inputProps={{ 'aria-label': 'Situação das posições do banco' }}
            renderValue={() => ({ ACTIVE: 'Ativos', REDEEMED: 'Resgatados', ALL: 'Todos' })[filter]}
            onChange={(e) => setFilter(e.target.value as PositionFilter)}
            sx={{ fontSize: 13, fontWeight: 650 }}
          >
            <MenuItem value="ACTIVE">Ativos</MenuItem>
            <MenuItem value="REDEEMED">Resgatados</MenuItem>
            <MenuItem value="ALL">Todos (inclui pendentes)</MenuItem>
          </Select>
        </div>
        {!visible.length && (
          <p>
            {wallet.banks.length
              ? 'Nenhuma posição neste filtro. Consulte Todos para ver outras situações.'
              : 'Sem posições bancárias disponíveis. Verifique sua conexão ou adicione uma posição manual.'}
          </p>
        )}
        {visible.map((b, i) => {
          const bank = bankName(b.name),
            n = b.products.flatMap((p) => p.positions).length;
          return (
            <details key={filter + b.name + i} open={i === 0} className="institution">
              <summary>
                <span className={'logo ' + (bank === 'Nubank' ? 'nu' : bank === 'Inter' ? 'inter' : '')}>
                  {bank.slice(0, 2)}
                </span>
                <span className="grow">
                  <b title={b.name}>{bank}</b>
                  <small>{count(n)}</small>
                </span>
                {filter === 'ACTIVE' && <strong>{amount(b.activeBalance, hidden)}</strong>}
                <ChevronRight className="arrow" />
              </summary>
              <div className="products">
                {b.products.map((p) => (
                  <details key={p.label} open={filter !== 'ACTIVE' || n === 1}>
                    <summary>
                      <b>{p.label}</b>
                      <small className="grow">{count(p.positions.length)}</small>
                      {filter === 'ACTIVE' && <b>{amount(p.activeBalance, hidden)}</b>}
                      <ChevronRight className="arrow" />
                    </summary>
                    {p.positions.map((h) => (
                      <button
                        type="button"
                        className="holding"
                        key={h.id}
                        onClick={() => select({ ...h, bank, product: p.label })}
                      >
                        <span className="grow">
                          <span>{h.name}</span>
                          <small>
                            {investmentStatus(h.status)} · {civilDate(h.date)}
                            {h.goal ? ' · ' + h.goal.title : ''}
                          </small>
                        </span>
                        <b>{amount(h.balance, hidden)}</b>
                        <ChevronRight />
                      </button>
                    ))}
                  </details>
                ))}
              </div>
            </details>
          );
        })}
        <div className="row foot">
          <Link to="/banking">
            Conferir atualização <ArrowForward />
          </Link>
          <small>{filter === 'ACTIVE' ? 'Posições ativas' : 'Fora do resumo quando inativas'}</small>
        </div>
      </div>
      {!wallet.partial && (
        <div className="note">
          <InfoOutlined />
          {wallet.profit == null
            ? 'Rendimento total indisponível. Consulte cada posição.'
            : 'Rendimento informado nas posições ativas: ' +
              amount(wallet.profit, hidden) +
              '. Não é o rendimento mensal.'}
        </div>
      )}
    </>
  );
}
export function Manual({
  positions,
  edit,
  hidden,
}: {
  positions: Position[];
  edit: (p: Position) => void;
  hidden: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="sheet manual">
      <button type="button" className="row" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <b>Investimentos manuais ({positions.length})</b>
        <small>Fora do total</small>
        <KeyboardArrowDown style={{ transform: expanded ? 'rotate(180deg)' : undefined }} />
      </button>
      {expanded && (
        <>
          {!positions.length && <p>Nenhuma posição manual cadastrada.</p>}
          {positions.map((p) => (
            <div className="line" key={p.id}>
              <div className="grow">
                <b>{p.name}</b>
                <small>
                  {p.institution} · {p.instrument} · {civilDate(p.valueDate)}
                </small>
              </div>
              <b>{amount(p.reportedValue, hidden)}</b>
              <Button disabled={hidden} onClick={() => edit(p)}>
                Atualizar posição
              </Button>
            </div>
          ))}
          {hidden && <Alert severity="info">Mostre os valores para editar uma posição.</Alert>}
        </>
      )}
    </div>
  );
}
