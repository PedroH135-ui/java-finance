import { Link } from 'react-router-dom';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { ChevronRight } from '@mui/icons-material';
import type { Summary } from '../../lib/types';
import { bankDateTime, civilDate, money, monthLabel } from '../../lib/format';

type Portfolio = NonNullable<Summary['portfolio']>;
const amount = (value: string | null) => value == null ? 'Indisponível' : money(value);

export function PortfolioPanel({ data, month }: { data: Portfolio; month: string }) {
  const { current, history } = data;
  const rows = [
    ['Nas contas', current.accounts],
    ['Investido no banco', current.invested],
    ['Patrimônio acompanhado', current.total],
  ] as const;
  return <Paper variant="outlined" component="section" aria-label="Patrimônio e investimentos" sx={{ mb: 2, overflow: 'hidden' }}>
    <Stack spacing={1.5} p={{xs: 2, md: 2.5}}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={0.5}>
        <Typography component="h2" variant="h6">Onde está seu dinheiro</Typography>
        <Button component={Link} to={'/investments?month=' + month} endIcon={<ChevronRight/>}>Ver investimentos</Button>
      </Stack>
      <Box sx={{display:'grid',gridTemplateColumns:{xs:'1fr',sm:'repeat(3,minmax(0,1fr))'},gap:1}}>
        {rows.map(([title,value],i)=><Stack key={title} direction={{xs:'row',sm:'column'}} gap={0.5}
          flexWrap="wrap" justifyContent="space-between" sx={{minWidth:0}}>
          <Typography variant="body2" color="text.secondary">{title}</Typography>
          <Typography fontWeight={700} color={i===2?'primary.main':'text.primary'}
            sx={{fontSize:{xs:'1rem',md:'1.25rem'},fontVariantNumeric:'tabular-nums',overflowWrap:'anywhere'}}>{i===0?<Link style={{color:'inherit'}} to="/accounts">{amount(value)}</Link>:amount(value)}</Typography>
        </Stack>)}
      </Box>
      <Typography variant="caption" color="text.secondary">
        Posição atual · {current.checkedAt?'Investimentos consultados em '+bankDateTime(current.checkedAt):'Sem leitura completa dos investimentos.'}
        {current.partial&&' Total indisponível até conferir a cobertura e a atualização das contas e posições.'}
        {current.separateManual&&' Investimentos manuais ficam separados para evitar duplicidade.'}
        {current.reportedProfit!=null&&' Rendimento informado nas posições ativas: '+money(current.reportedProfit)+'. Não é o rendimento do mês.'}
      </Typography>
    </Stack>
    <Box sx={{bgcolor:'#f1f6ff',px:{xs:2,md:2.5},py:1.5}}>
      <Stack direction="row" gap={1} justifyContent="space-between" flexWrap="wrap">
        <Typography fontWeight={700} color="primary.dark">Investimentos · {monthLabel(month)}</Typography>
        <Typography fontWeight={700}>Aporte líquido {money(data.net)}</Typography>
      </Stack>
      <Typography variant="body2" mt={0.5}>Aplicações {money(data.contributions)} · Resgates {money(data.withdrawals)}</Typography>
      <Typography variant="caption" color="text.secondary">
        Esses valores ficam fora da renda e dos gastos. {data.automatic>0&&
          <Link to={'/investments?month='+month}>Conferir identificações automáticas ({data.automatic})</Link>}
      </Typography>
    </Box>
    <Box component="details" sx={{px:{xs:2,md:2.5},py:1.5}}>
      <Box component="summary" sx={{cursor:'pointer',color:'primary.main',fontWeight:600,fontSize:14}}>Evolução do patrimônio</Box>
      <Typography variant="body2" color="text.secondary" my={1}>
        Última leitura completa de cada mês nos seis meses até {monthLabel(month)}. O total soma as contas e as posições bancárias ativas, sem somar aportes ou rendimentos novamente.
      </Typography>
      {history.length===0&&<Typography variant="body2">O histórico começa na próxima leitura completa do banco.</Typography>}
      {history.map(h=><Stack key={h.day} direction="row" gap={1} flexWrap="wrap" justifyContent="space-between" py={0.5}>
        <Typography variant="body2">{civilDate(h.day)}</Typography><Typography variant="body2" fontWeight={650}>{money(h.total)}</Typography>
      </Stack>)}
    </Box>
  </Paper>;
}
