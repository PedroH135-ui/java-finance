import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import ArrowForward from '@mui/icons-material/ArrowForward';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { bankDateTime, civilDate, money, monthLabel } from '../../lib/format';
import type { Summary } from '../../lib/types';

type Props = { data: Summary; month: string; hidden: boolean; toggleValues: () => void };
export function PortfolioPanel({ data, month, hidden, toggleValues }: Props) {
  const [open, setOpen] = useState(false);
  const portfolio = data.accountCount ? data.portfolio : undefined;
  const current = portfolio?.current;
  const amount = (value?: string | null) =>
    hidden ? '••••••' : value == null ? 'Não disponível' : money(value);
  return (
    <Paper
      component="section"
      aria-label="Patrimônio e investimentos"
      sx={{
        p: { xs: 1.8, sm: 2.5 },
        borderRadius: '16px',
        position: 'relative',
        isolation: 'isolate',
        overflow: 'hidden',
        color: '#fff',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 1.3,
        minWidth: 0,
        background:
          'linear-gradient(105deg,#102551 15%,#102551ce 62%,#10255199),url(/horizon.svg) right center / cover no-repeat,#102551',
        '& a': { color: 'inherit', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } },
      }}
    >
      <Box>
        <Stack direction="row" alignItems="center" gap={1}>
          <AccountBalanceWalletOutlined fontSize="small" />
          <Typography variant="body2" fontWeight={550}>
            Saldo das contas
          </Typography>
          <IconButton
            onClick={toggleValues}
            sx={{ minWidth: 40, minHeight: 40 }}
            color="inherit"
            aria-label={hidden ? 'Mostrar valores do painel' : 'Ocultar valores do painel'}
          >
            {hidden ? <VisibilityOffOutlined fontSize="small" /> : <VisibilityOutlined fontSize="small" />}
          </IconButton>
        </Stack>
        <Typography
          className="money"
          component={Link}
          to="/accounts"
          sx={{
            display: 'inline-block',
            maxWidth: '100%',
            fontWeight: 800,
            fontSize: { xs: '1.9rem', sm: '2.5rem' },
            letterSpacing: '-.045em',
          }}
        >
          {amount(current ? current.accounts : data.balance)}
        </Typography>
        {current && (current.invested != null || current.total != null) && !hidden && (
          <Stack direction="row" flexWrap="wrap" columnGap={2.5} rowGap={1} mt={0.5}>
            <Box>
              <Typography variant="caption" color="#d6e6ff">
                Investido no banco
              </Typography>
              <Typography className="money" fontWeight={750}>
                {amount(current.invested)}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="#d6e6ff">
                Patrimônio acompanhado
              </Typography>
              <Typography className="money" fontWeight={750}>
                {amount(current.total)}
              </Typography>
            </Box>
          </Stack>
        )}
        {current?.partial && (
          <Typography variant="body2" mt={1} sx={{ maxWidth: 260, color: '#e6efff' }}>
            {current.invested == null
              ? 'Leitura parcial · Investimentos indisponíveis'
              : 'Leitura parcial das contas ou investimentos'}
          </Typography>
        )}
      </Box>
      {hidden ? (
        <Typography variant="body2" role="status">
          Valores ocultos nesta visão. Outras telas exibem seus dados.
        </Typography>
      ) : portfolio ? (
        <Box sx={{ borderTop: '1px solid #ffffff36', pt: 0.75 }}>
          <Stack
            direction="row"
            flexWrap="wrap"
            alignItems="center"
            columnGap={2}
            justifyContent="space-between"
          >
            <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>
              Aporte líquido {money(portfolio.net)} · {monthLabel(month)}
            </Typography>
            <Button
              size="small"
              color="inherit"
              endIcon={<ArrowForward />}
              component={Link}
              to={'/investments?month=' + month}
              sx={{ minHeight: 34, px: 0 }}
            >
              Ver investimentos
            </Button>
            <Button
              color="inherit"
              onClick={() => setOpen(true)}
              sx={{ p: 0, fontSize: 12, minHeight: 30, textDecoration: 'underline' }}
            >
              Evolução do patrimônio
            </Button>
          </Stack>
        </Box>
      ) : (
        <Typography variant="body2">Saldo bancário nas contas vinculadas e calculado nas manuais.</Typography>
      )}
      {portfolio && current && !hidden && (
        <Dialog open={open} aria-labelledby="history" onClose={() => setOpen(false)}>
          <DialogTitle id="history">Evolução do patrimônio</DialogTitle>
          <DialogContent dividers>
            <Stack spacing={2}>
              <Typography>
                {current.checkedAt
                  ? 'Investimentos consultados em ' + bankDateTime(current.checkedAt)
                  : 'Sem leitura completa dos investimentos.'}
                {current.partial &&
                  ' Total indisponível até conferir a cobertura e a atualização das contas e posições.'}
                {current.separateManual && ' Investimentos manuais ficam separados para evitar duplicidade.'}
              </Typography>
              {current.reportedProfit != null && (
                <Typography>
                  Rendimento informado nas posições ativas de {money(current.reportedProfit)}. Esse valor pode
                  abranger outros meses.
                </Typography>
              )}
              <Typography variant="h6">Investimentos · {monthLabel(month)}</Typography>
              <Typography>
                Aplicações {money(portfolio.contributions)} · Resgates {money(portfolio.withdrawals)}. Esses
                valores ficam fora da renda e dos gastos.
              </Typography>
              {portfolio.automatic > 0 && (
                <Link to={'/investments?tab=flows&month=' + month}>
                  Conferir identificações automáticas ({portfolio.automatic})
                </Link>
              )}
              <Typography>
                Última leitura completa de cada mês nos seis meses até {monthLabel(month)}. Soma das contas e
                posições bancárias ativas.
              </Typography>
              {portfolio.history.length === 0 && (
                <Typography>O histórico começa na próxima leitura completa do banco.</Typography>
              )}
              {portfolio.history.map((h) => (
                <Stack key={h.day} direction="row" flexWrap="wrap" justifyContent="space-between">
                  <Typography>{civilDate(h.day)}</Typography>
                  <Typography className="money" fontWeight={700}>
                    {money(h.total)}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Fechar</Button>
          </DialogActions>
        </Dialog>
      )}
    </Paper>
  );
}
