import { useContext } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Add from '@mui/icons-material/Add';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import { Alert, Box, Button, Divider, IconButton, Stack, Typography, useTheme } from '@mui/material';
import { api } from '../../lib/api';
import type { Summary } from '../../lib/types';
import { civilDate, money, today } from '../../lib/format';
import { Empty, Failure, Loading, Panel } from '../../components/Shared';
import { ColorControl } from '../../components/colorControl';
import { BankOverview } from '../banking/BankOverview';
import { PortfolioPanel } from './PortfolioPanel';
import { DailyOverview } from './DailyOverview';
import { Planner } from './Planner';
import { Recent } from './Recent';
import { MonthFlow, MonthlyTotals } from './MonthFlow';

function periodLabel(month: string) {
  const text = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(month + '-01T12:00Z'),
  );
  return text[0].toUpperCase() + text.slice(1);
}
export function Dashboard({
  name,
  hidden,
  toggleValues,
}: {
  name: string;
  hidden: boolean;
  toggleValues: () => void;
}) {
  const [params, setParams] = useSearchParams(),
    selected = params.get('month') ?? '';
  const month = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(selected) ? selected : today().slice(0, 7);
  const toggle = useContext(ColorControl),
    dark = useTheme().palette.mode === 'dark';
  function step(direction: number) {
    const date = new Date(month + '-01T12:00Z');
    date.setUTCMonth(date.getUTCMonth() + direction);
    setParams({ month: date.toISOString().slice(0, 7) });
  }
  const query = useQuery({
    queryKey: ['summary', month],
    queryFn: () => api<Summary>('/reports/summary?month=' + month),
    refetchInterval: 60000,
  });
  const d = query.data;
  return (
    <>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        alignItems={{ md: 'center' }}
        justifyContent="space-between"
        gap={1}
        mb={1.75}
      >
        <Box minWidth={0}>
          <Typography component="h1" variant="h4" sx={{ overflowWrap: 'anywhere' }}>
            Olá, {name.trim().split(/\s+/)[0]}!
          </Typography>
        </Box>
        <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center" justifyContent="space-between">
          <IconButton
            sx={{ display: { xs: 'none', lg: 'inline-flex' } }}
            aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'}
            onClick={toggle}
          >
            {dark ? <LightModeOutlined /> : <DarkModeOutlined />}
          </IconButton>
          <Stack
            direction="row"
            alignItems="center"
            sx={{ border: 1, borderRadius: 1, borderColor: 'divider', bgcolor: 'background.paper' }}
          >
            <IconButton aria-label="Mês anterior" onClick={() => step(-1)}>
              <ChevronLeft />
            </IconButton>
            <Stack
              component="label"
              direction="row"
              alignItems="center"
              gap={1}
              sx={{ position: 'relative', height: 42, '&:focus-within': { outline: '2px solid #4788ff' } }}
            >
              <CalendarTodayOutlined sx={{ fontSize: 17 }} />
              <Typography variant="body2" fontWeight={600}>
                {periodLabel(month)}
              </Typography>
              <Box
                component="input"
                aria-label="Mês de competência"
                type="month"
                value={month}
                onClick={(e) => e.currentTarget.showPicker?.()}
                onChange={(e) => {
                  if (e.target.value) setParams({ month: e.target.value });
                }}
                sx={{ position: 'absolute', inset: 0, width: '100%', opacity: 0, cursor: 'pointer' }}
              />
            </Stack>
            <IconButton aria-label="Próximo mês" onClick={() => step(1)}>
              <ChevronRight />
            </IconButton>
          </Stack>
          <Button
            aria-label="Nova movimentação"
            variant="contained"
            component={Link}
            to={'/movements?new=1&month=' + month}
            sx={{ gap: 0.75, minWidth: 44, px: { xs: 1, sm: 2 } }}
          >
            <Add fontSize="small" />
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
              Nova movimentação
            </Box>
          </Button>
        </Stack>
      </Stack>
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <Failure error={query.error} retry={() => void query.refetch()} />
      ) : (
        d && (
          <>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: 'minmax(0,1fr)',
                  md: hidden ? '1fr' : 'minmax(0,1.55fr) minmax(0,1fr)',
                },
                gap: 2,
                mb: 2,
              }}
            >
              <PortfolioPanel data={d} month={month} hidden={hidden} toggleValues={toggleValues} />
              {!hidden && (
                <>
                  <Box sx={{ gridColumn: '1/-1', gridRow: { md: 2 } }}>
                    <MonthlyTotals data={d} month={month} />
                  </Box>
                  <Box sx={{ gridColumn: { md: 2 }, gridRow: { md: 1 }, alignSelf: 'center' }}>
                    <Planner month={d.today.slice(0, 7)} />
                  </Box>
                </>
              )}
            </Box>
            {!hidden && (
              <>
                {(d.unclassifiedBankRecords ?? 0) > 0 && (
                  <Alert severity="info" sx={{ mb: 2 }}>
                    Os totais incluem {d.unclassifiedBankRecords} registros bancários sem categoria.{' '}
                    <Link
                      to={
                        '/movements?month=' +
                        month +
                        '&basis=competence&category=uncategorized&status=CONFIRMED'
                      }
                    >
                      Revisar no extrato
                    </Link>
                  </Alert>
                )}
                {!d.portfolio && (d.excludedBankRecords ?? 0) > 0 && (
                  <Alert severity="success" sx={{ mb: 2 }}>
                    {d.excludedBankRecords} registro(s) fora do consumo por natureza confirmada; continuam no
                    extrato e nos saldos bancários.
                  </Alert>
                )}
                {d.accountCount === 0 && <BankOverview />}
                {d.balanceComplete === false && (
                  <Alert severity="warning" sx={{ mb: 3 }}>
                    Há uma conta vinculada sem saldo bancário disponível. Aguardando atualização do banco.
                  </Alert>
                )}
                {d.accountCount === 0 && (
                  <Alert
                    severity="info"
                    sx={{ mb: 3 }}
                    action={
                      <Button component={Link} to="/accounts">
                        Cadastrar conta
                      </Button>
                    }
                  >
                    Cadastre sua primeira conta.
                  </Alert>
                )}

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1.35fr) minmax(0,1fr)' },
                    gap: 3,
                    my: 3,
                  }}
                >
                  {d.accountCount > 0 && <Recent month={month} />}
                  <DailyOverview day={d.today} />
                </Box>
                <MonthFlow data={d} month={month} />
                <Box component="details">
                  <Typography component="summary" sx={{ cursor: 'pointer', mb: 2 }} fontWeight={600}>
                    Previsões, fluxo de caixa e taxa de economia
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1.6fr) minmax(0,1fr)' },
                      gap: 3,
                    }}
                  >
                    <Panel
                      title="Próximos pagamentos e recebimentos"
                      subtitle="Previsões em aberto · ordenadas pelo vencimento"
                    >
                      {d.upcoming.length === 0 ? (
                        <Empty title="Nenhum compromisso previsto">
                          Registre uma movimentação como prevista para acompanhar o vencimento aqui.
                        </Empty>
                      ) : (
                        <Stack divider={<Divider />}>
                          {d.upcoming.map((m) => (
                            <Stack
                              key={m.id}
                              direction={{ xs: 'column', sm: 'row' }}
                              gap={1}
                              py={1.5}
                              justifyContent="space-between"
                            >
                              <Box>
                                <Typography
                                  component={Link}
                                  to={'/movements?detail=' + m.id}
                                  fontWeight={600}
                                  sx={{ overflowWrap: 'anywhere' }}
                                >
                                  {m.description}
                                </Typography>
                                <Typography
                                  variant="body2"
                                  color={m.dueDate < d.today ? 'error' : 'text.secondary'}
                                >
                                  {m.dueDate < d.today ? 'Atrasado · ' : ''}
                                  {civilDate(m.dueDate)}
                                </Typography>
                              </Box>
                              <Typography className="money">{money(m.amount)}</Typography>
                            </Stack>
                          ))}
                        </Stack>
                      )}
                    </Panel>
                    <Panel title="Entenda seu resultado" subtitle="Cada indicador tem uma base diferente">
                      <Typography variant="body2" color="text.secondary">
                        Taxa de economia
                      </Typography>
                      <Typography variant="h4" mt={1}>
                        {d.competence.savingsRate === null
                          ? 'Indisponível'
                          : d.competence.savingsRate.replace('.', ',') + '%'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" mt={1}>
                        {d.competence.savingsRate === null
                          ? 'É preciso ter receita positiva no período para calcular a taxa.'
                          : 'Resultado dividido pelas receitas elegíveis do mês. Pode ser negativo.'}
                      </Typography>
                      <Divider sx={{ my: 2 }} />
                      <Typography variant="body2" fontWeight={600}>
                        Fluxo de caixa do mês: {money(d.cashFlow)}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" mt={1}>
                        Entradas e saídas efetivadas, inclusive aplicações e faturas. Não representa consumo
                        nem dinheiro livre para gastar.
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
                        O saldo das contas e os investimentos mostram o dinheiro acompanhado. Dívidas futuras
                        ficam fora dessa soma.
                      </Typography>
                    </Panel>
                  </Box>
                </Box>
              </>
            )}
          </>
        )
      )}
    </>
  );
}
