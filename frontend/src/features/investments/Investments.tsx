import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  MenuItem,
  Stack,
  TextField,
  Typography,
  IconButton,
  Box,
  useTheme,
} from '@mui/material';
import {
  AddRounded,
  VisibilityOutlined,
  VisibilityOffOutlined,
  AccountBalanceWalletOutlined,
  ArrowForward,
} from '@mui/icons-material';
import { api, json } from '../../lib/api';
import { bankDateTime, monthLabel, today } from '../../lib/format';
import { Failure, Loading, FormDialog } from '../../components/Shared';
import { BankInvestmentPositions, Manual, HoldingDialog } from './BankInvestmentPositions';
import { InvestmentGoals, GoalOverview } from './InvestmentGoals';
import { FlowList, FlowOverview } from './InvestmentFlows';
import { refreshFinances } from '../../lib/financialQueries';
import { amount, type Summary, type Position, type Wallet, type Detail } from './wallet';
import type { PositionFilter } from './investmentStatus';
import './investments.css';
const sections = [
  ['wallet', 'Carteira'],
  ['flows', 'Movimentações'],
  ['goals', 'Metas'],
];
const valid = (m: string) => /^(19\d\d|20\d\d|21\d\d|2200)-(0[1-9]|1[012])$/.test(m);
export function Investments({ hidden, toggleValues }: { hidden: boolean; toggleValues: () => void }) {
  const [params, setParams] = useSearchParams(),
    raw = params.get('month') ?? '',
    month = valid(raw) ? raw : today().slice(0, 7);
  const tab = sections.find(([id]) => id === params.get('tab'))?.[0] ?? 'wallet';
  const [detail, setDetail] = useState<Detail>(),
    [notice, setNotice] = useState('');
  const filter = (['ACTIVE', 'REDEEMED', 'ALL'] as const).find((x) => x === params.get('status')) ?? 'ACTIVE';
  function url(id: string, m = month) {
    const next = new URLSearchParams(params);
    next.set('tab', id);
    next.set('month', m);
    return '?' + next.toString();
  }
  function setFilter(value: PositionFilter) {
    const next = new URLSearchParams(params);
    next.set('status', value);
    setParams(next);
  }
  const wallet = useQuery({
    queryKey: ['investmentPositions', 'wallet'],
    queryFn: ({ signal }) => api<Wallet>('/investments/wallet', { signal }),
  });
  const w = wallet.data;
  const client = useQueryClient(),
    [editing, setEditing] = useState<Position | null | undefined>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);

  const [name, setName] = useState(''),
    [institution, setInstitution] = useState(''),
    [instrument, setInstrument] = useState('RDB'),
    [value, setValue] = useState('0'),
    [date, setDate] = useState(today());

  const query = useQuery({
    queryKey: ['investments', month],
    queryFn: ({ signal }) => api<Summary>('/investments?month=' + encodeURIComponent(month), { signal }),
  });

  function open(p: Position | null) {
    setEditing(p);
    setName(p?.name ?? '');
    setInstitution(p?.institution ?? '');
    setInstrument(p?.instrument ?? 'RDB');
    setValue(p?.reportedValue ?? '0');
    setDate(p?.valueDate ?? today());
    setError('');
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      await api('/investments' + (editing ? '/' + editing.id : ''), {
        method: editing ? 'PATCH' : 'POST',
        body: json({
          name,
          institution,
          instrument,
          reportedValue: value,
          valueDate: date,
          version: editing?.version ?? 0,
        }),
      });
      await refreshFinances(client);
      setEditing(undefined);
      setNotice('Posição manual salva, fora do total bancário.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const mask = (v: string | null) => amount(v, hidden);
  const visibility = (
    <IconButton
      aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
      size="small"
      onClick={toggleValues}
      color="inherit"
    >
      {hidden ? <VisibilityOffOutlined /> : <VisibilityOutlined />}
    </IconButton>
  );
  const theme = useTheme();
  return (
    <Box className={'inv ' + theme.palette.mode}>
      <div className="row heading">
        <h1>Investimentos</h1>
        <Button
          variant="outlined"
          aria-label="Cadastrar investimento"
          onClick={() => open(null)}
          startIcon={<AddRounded />}
        >
          Adicionar<span className="wide">&nbsp;manualmente</span>
        </Button>
      </div>
      {notice && (
        <Alert sx={{ mb: 2 }} severity="success" onClose={() => setNotice('')}>
          {notice}
        </Alert>
      )}
      {wallet.isPending ? (
        <Loading />
      ) : wallet.error ? (
        <Failure error={wallet.error} retry={() => void wallet.refetch()} />
      ) : null}
      {tab === 'wallet' && w && (
        <div className="hero">
          <div className="total">
            <div>
              <div className="pair">
                <AccountBalanceWalletOutlined />
                Total investido nos bancos {visibility}
              </div>
              <strong className="big">{mask(w.invested)}</strong>
              <small>Leitura · {bankDateTime(w.checkedAt)}</small>
            </div>
            <div className="info">
              Disponível para resgate<strong>{mask(w.available)}</strong>
              <small className="wide">Valor informado pelos bancos</small>
            </div>
          </div>
          {query.data && (
            <Link className="strip" to={url('flows')}>
              <div>
                Aplicações · {monthLabel(month).slice(0, 3)}
                <span className="wide">/{month.slice(0, 4)}</span>
                <b>{mask(query.data.contributions)}</b>
              </div>
              <div>
                Resgates<b>{mask(query.data.withdrawals)}</b>
              </div>
              <div>
                Aporte líquido<b>{mask(query.data.netContributions)}</b>
              </div>
            </Link>
          )}
        </div>
      )}
      {tab === 'flows' && (
        <>
          <div className="band">
            <div className="pair">
              <AccountBalanceWalletOutlined />
              Investido nos bancos {visibility}
            </div>
            <strong>{mask(w?.invested ?? null)}</strong>
            <small>Leitura · {bankDateTime(w?.checkedAt ?? null)}</small>
            <Link to={url('wallet')}>
              <span className="wide">Ver carteira</span>
              <ArrowForward aria-label="Voltar à carteira" />
            </Link>
          </div>
          <FlowOverview
            data={query.data}
            hidden={hidden}
            month={month}
            change={(v) => {
              if (valid(v)) setParams(url('flows', v));
            }}
          />
        </>
      )}
      {tab === 'goals' && w && (
        <div className="overview">
          <div className="eye">{visibility}</div>
          <GoalOverview wallet={w} hidden={hidden} />
        </div>
      )}
      {w?.partial && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          Leitura incompleta ou desatualizada. Confira as posições salvas antes de usar os valores.{' '}
          <Link to="/banking">Ver conexões</Link>
        </Alert>
      )}
      <div className="tabs" role="navigation" aria-label="Investimentos">
        {sections.map(([id, label]) => (
          <Link key={id} aria-current={id === tab ? 'page' : undefined} to={url(id)}>
            {label}
          </Link>
        ))}
      </div>
      {tab === 'wallet' && w && (
        <BankInvestmentPositions
          wallet={w}
          hidden={hidden}
          select={setDetail}
          filter={filter}
          setFilter={setFilter}
        />
      )}
      {tab === 'goals' && w && <InvestmentGoals wallet={w} hidden={hidden} select={setDetail} />}
      {tab !== 'goals' &&
        (query.isPending ? (
          <Loading />
        ) : query.error ? (
          <Failure error={query.error} retry={() => void query.refetch()} />
        ) : tab === 'wallet' ? (
          <>
            {query.data.suggestions.length > 0 && (
              <Link className="reviewLink" to={url('flows')}>
                Revisar possíveis investimentos ({query.data.suggestions.length}) <ArrowForward />
              </Link>
            )}
            <Manual positions={query.data.positions} edit={open} hidden={hidden} />
          </>
        ) : (
          <FlowList key={month} data={query.data} month={month} hidden={hidden} />
        ))}
      {detail && (
        <HoldingDialog
          value={detail}
          hidden={hidden}
          close={(saved?: boolean) => {
            setDetail(undefined);
            if (saved) setNotice('Vínculo atualizado. Os saldos permanecem iguais.');
          }}
        />
      )}
      {editing !== undefined && (
        <FormDialog
          title={editing ? 'Atualizar posição' : 'Cadastrar investimento'}
          onClose={() => setEditing(undefined)}
          dirty={!!name}
          busy={busy}
          actions={
            <Button
              variant="contained"
              disabled={busy || !name.trim() || !institution.trim()}
              onClick={() => void save()}
            >
              Salvar posição informativa
            </Button>
          }
        >
          <Stack spacing={2} pt={1}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Nome do investimento"
              value={name}
              onChange={(e) => setName(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            <TextField
              label="Instituição"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            <TextField
              select
              label="Tipo do produto"
              disabled={!!editing}
              value={instrument}
              onChange={(e) => setInstrument(e.target.value)}
            >
              <MenuItem value="RDB">RDB · renda fixa</MenuItem>
              <MenuItem value="CDB">CDB · renda fixa</MenuItem>
              <MenuItem value="OTHER">Outro investimento</MenuItem>
            </TextField>
            <TextField
              label="Valor atual informado"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <TextField
              label="Data da posição"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <Typography>Este cadastro não aplica ou transfere dinheiro e não altera suas contas.</Typography>
          </Stack>
        </FormDialog>
      )}
    </Box>
  );
}
