import { Box } from '@mui/material';
import Store from '@mui/icons-material/LocalGroceryStoreOutlined';
import Dining from '@mui/icons-material/RestaurantOutlined';
import Transport from '@mui/icons-material/DirectionsBusOutlined';
import Home from '@mui/icons-material/HomeOutlined';
import Health from '@mui/icons-material/HealthAndSafetyOutlined';
import Subscriptions from '@mui/icons-material/SubscriptionsOutlined';
import Investment from '@mui/icons-material/TrendingUpRounded';
import Pix from '@mui/icons-material/Pix';
import Salary from '@mui/icons-material/PaymentsOutlined';
import Wallet from '@mui/icons-material/AccountBalanceWalletOutlined';
import School from '@mui/icons-material/SchoolOutlined';
import Shopping from '@mui/icons-material/ShoppingBagOutlined';
import Label from '@mui/icons-material/LocalOfferOutlined';

const identities: Record<string, [string, typeof Label]> = {
  mercado: ['#13875a', Store],
  supermercado: ['#13875a', Store],
  'restaurantes e delivery': ['#db7226', Dining],
  alimentacao: ['#db7226', Dining],
  transporte: ['#2770da', Transport],
  moradia: ['#5955c5', Home],
  saude: ['#d14154', Health],
  assinaturas: ['#9859ca', Subscriptions],
  investimentos: ['#137479', Investment],
  pix: ['#0b9994', Pix],
  salario: ['#148264', Salary],
  educacao: ['#356ec7', School],
  compras: ['#b64f85', Shopping],
  'sem categoria': ['#69768c', Label],
  transferencia: ['#457699', Wallet],
};
const fallback = ['#327ca2', '#8560ba', '#258572', '#b06632', '#ca5273'];
export function categoryStyle(name: string) {
  const key = name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (Object.prototype.hasOwnProperty.call(identities,key)) return identities[key];
  const index = Array.from(key).reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 0) % fallback.length;
  return [fallback[index], Label] as const;
}
export function CategoryMark({ name }: { name: string }) {
  const [color, Icon] = categoryStyle(name);
  return (
    <Box
      aria-hidden="true"
      sx={{
        display: 'grid',
        placeItems: 'center',
        width: 36,
        height: 36,
        flexShrink: 0,
        borderRadius: '50%',
        bgcolor: color + '19',
        color: (t) => (t.palette.mode === 'dark' ? 'color-mix(in srgb, ' + color + ' 60%, white)' : color),
      }}
    >
      <Icon sx={{ fontSize: 19 }} />
    </Box>
  );
}
