import { lazy, Suspense, useContext, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import GridViewRounded from '@mui/icons-material/GridViewRounded';
import SwapVertRounded from '@mui/icons-material/SwapVertRounded';
import AccountBalanceOutlined from '@mui/icons-material/AccountBalanceOutlined';
import CategoryOutlined from '@mui/icons-material/CategoryOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import PieChartOutlineRounded from '@mui/icons-material/PieChartOutlineRounded';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import Menu from '@mui/icons-material/Menu';
import Logout from '@mui/icons-material/Logout';
import FlagOutlined from '@mui/icons-material/FlagOutlined';
import ChatBubbleOutlineRounded from '@mui/icons-material/ChatBubbleOutlineRounded';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import {
  Alert,
  Avatar,
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { ColorControl } from './components/colorControl';
import { Brand } from './components/Brand';
import { api, ApiError } from './lib/api';
import type { Profile } from './lib/types';
import { AuthPage } from './features/auth/AuthPage';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
const Administration = lazy(() => import('./features/administration/Administration').then(m => ({default:m.Administration})));
const Dashboard = lazy(() =>
  import('./features/dashboard/Dashboard').then((m) => ({ default: m.Dashboard })),
);
const Accounts = lazy(() => import('./features/accounts/Accounts').then((m) => ({ default: m.Accounts })));
const Categories = lazy(() =>
  import('./features/categories/Categories').then((m) => ({ default: m.Categories })),
);
const Movements = lazy(() =>
  import('./features/movements/Movements').then((m) => ({ default: m.Movements })),
);
const Settings = lazy(() => import('./features/settings/Settings').then((m) => ({ default: m.Settings })));
const Budgets = lazy(() => import('./features/budgets/Budgets').then((m) => ({ default: m.Budgets })));
const Banking = lazy(() => import('./features/banking/Banking').then((m) => ({ default: m.Banking })));
const Investments = lazy(() =>
  import('./features/investments/Investments').then((m) => ({ default: m.Investments })),
);
const Goals = lazy(() => import('./features/goals/Goals').then((m) => ({ default: m.Goals })));
import { Failure, Loading } from './components/Shared';
const mainLinks = [
  { path: '/', label: 'Hoje', icon: <GridViewRounded /> },
  { path: '/movements', label: 'Extrato', icon: <SwapVertRounded /> },
  { path: '/budgets', label: 'Orçamentos', icon: <PieChartOutlineRounded /> },
  { path: '/investments', label: 'Investimentos', icon: <AccountBalanceWalletOutlined /> },
  { path: '/goals', label: 'Assistente', icon: <ChatBubbleOutlineRounded /> },
];
const otherLinks = [
  { path: '/accounts', label: 'Contas', icon: <AccountBalanceOutlined /> },
  { path: '/categories', label: 'Categorias', icon: <CategoryOutlined /> },
  { path: '/goals', label: 'Metas', icon: <FlagOutlined /> },
  { path: '/banking', label: 'Conexões bancárias', icon: <LinkOutlined /> },
  { path: '/settings', label: 'Configurações', icon: <SettingsOutlined /> },
];
export function App() {
  const toggle = useContext(ColorControl),
    dark = useTheme().palette.mode === 'dark';
  const [hidden, setHidden] = useState(false);
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<Profile>('/auth/me'), staleTime: 0 });
  const client = useQueryClient(),
    location = useLocation(),
    navigate = useNavigate();
  const [drawer, setDrawer] = useState(false),
    [logoutError, setLogoutError] = useState<Error | null>(null);
  if (me.isPending) return <Loading />;
  if (me.error) {
    if (me.error instanceof ApiError && me.error.status === 401) return <AuthPage />;
    return (
      <Box p={4}>
        <Failure error={me.error} retry={() => void me.refetch()} />
      </Box>
    );
  }
  if (!me.data) return null;
  const profile = me.data;
  const staff = profile.role && profile.role !== 'USER' ? {...profile, role:profile.role} : null;
  const params = new URLSearchParams(location.search),
    period = params.get('month');
  const assistant = params.get('chat') === '1';
  function active(item: (typeof mainLinks)[number]) {
    return (
      location.pathname === item.path &&
      (item.path !== '/goals' || assistant === (item.label === 'Assistente'))
    );
  }
  function url(item: (typeof mainLinks)[number]) {
    const query = new URLSearchParams();
    if (period) query.set('month', period);
    if (item.label === 'Assistente') query.set('chat', '1');
    return item.path + (query.size ? '?' + query : '');
  }
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      client.clear();
      navigate('/');
      window.location.reload();
    } catch (e) {
      setLogoutError(e as Error);
    }
  }
  function menu(items: typeof mainLinks) {
    return (
      <List disablePadding>
        {items.map((item) => (
          <ListItemButton
            key={item.label}
            component={RouterLink}
            to={url(item)}
            selected={active(item)}
            aria-current={active(item) ? 'page' : undefined}
            onClick={() => setDrawer(false)}
            sx={{
              borderRadius: 1,
              mb: 0.5,
              minHeight: 44,
              py: 0.5,
              px: 1.6,
              color: 'text.secondary',
              '&.Mui-selected': { color: 'primary.main', bgcolor: 'primary.light' },
            }}
          >
            <ListItemIcon sx={{ minWidth: 34, color: 'inherit', '& svg': { fontSize: 21 } }}>
              {item.icon}
            </ListItemIcon>
            <ListItemText
              primary={item.label}
              slotProps={{ primary: { fontSize: 14, fontWeight: active(item) ? 700 : 530 } }}
            />
          </ListItemButton>
        ))}
      </List>
    );
  }
  const nav = (
    <Stack component="nav" aria-label="Menu completo" sx={{ height: '100%', px: 2, py: 2 }}>
      <Box sx={{ pl: 1, mb: 3 }}>
        <Brand />
      </Box>
      {menu(mainLinks)}
      <Divider sx={{ my: 2 }} />
      <Typography
        component="span"
        sx={{
          fontSize: 11,
          letterSpacing: 1.25,
          fontWeight: 700,
          px: 1.6,
          mb: 1.25,
          color: 'text.secondary',
        }}
      >
        ORGANIZAÇÃO
      </Typography>
      {menu(otherLinks)}
      {staff && menu([{path:'/administration',label:'Administração',icon:<AdminPanelSettingsOutlined/>}])}
      <Box mt="auto" pt={1.5}>
        <Divider sx={{ mb: 2 }} />
        <Stack direction="row" alignItems="center" gap={1}>
          <Avatar
            sx={{
              width: 36,
              height: 36,
              bgcolor: 'primary.light',
              color: 'primary.main',
              fontWeight: 700,
              fontSize: 15,
            }}
          >
            {profile.name.slice(0, 1).toUpperCase()}
          </Avatar>
          <Typography variant="body2" noWrap fontWeight={650} flex={1}>
            {profile.name}
          </Typography>
          <Tooltip title="Sair">
            <IconButton aria-label="Sair" onClick={() => void logout()}>
              <Logout fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>
    </Stack>
  );
  return (
    <Box sx={{ display: 'flex', minHeight: '100dvh' }}>
      <Box
        component="a"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
        sx={{
          position: 'fixed',
          top: -100,
          left: 16,
          zIndex: 2000,
          '&:focus': { top: 8, bgcolor: 'background.paper', p: 2 },
        }}
      >
        Pular para o conteúdo
      </Box>
      <Drawer
        variant="permanent"
        sx={{ display: { xs: 'none', lg: 'block' }, width: 240, '& .MuiDrawer-paper': { width: 240 } }}
      >
        {nav}
      </Drawer>
      <Drawer open={drawer} onClose={() => setDrawer(false)} sx={{ '& .MuiDrawer-paper': { width: 262 } }}>
        {nav}
      </Drawer>
      <Stack
        component="nav"
        aria-label="Atalhos"
        direction="row"
        sx={{
          display: { lg: 'none' },
          position: 'fixed',
          inset: 'auto 0 0',
          zIndex: 1100,
          bgcolor: 'background.paper',
          borderTop: 1,
          borderColor: 'divider',
          pb: 'env(safe-area-inset-bottom)',
        }}
      >
        {mainLinks.map((item) => (
          <Stack
            key={item.label}
            component={RouterLink}
            to={url(item)}
            aria-label={item.label}
            aria-current={active(item) ? 'page' : undefined}
            alignItems="center"
            justifyContent="center"
            sx={{
              minHeight: 64,
              flex: 1,
              gap: 0.5,
              textDecoration: 'none',
              color: active(item) ? 'primary.main' : 'text.secondary',
              fontWeight: active(item) ? 750 : 500,
              fontSize: 'clamp(10px,2.9vw,12px)',
              '& svg': { fontSize: 22 },
            }}
          >
            {item.icon}
            {item.label === 'Investimentos' ? 'Invest.' : item.label}
          </Stack>
        ))}
      </Stack>
      <Box
        component="main"
        id="main-content"
        tabIndex={-1}
        sx={{
          flex: 1,
          minWidth: 0,
          maxWidth: 1520,
          mx: 'auto',
          p: { xs: 2, sm: 3, md: 4 },
          pb: { xs: 'calc(88px + env(safe-area-inset-bottom))', lg: 5 },
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          gap={1}
          sx={{ mb: { xs: 2, lg: 3 }, display: { lg: location.pathname === '/' ? 'none' : 'flex' } }}
        >
          <IconButton
            aria-label="Abrir menu"
            onClick={() => setDrawer(true)}
            sx={{ display: { lg: 'none' }, ml: -1 }}
          >
            <Menu />
          </IconButton>
          <Box sx={{ display: { lg: 'none' } }}>
            <Brand compact />
          </Box>
          <Box flex={1} />
          <IconButton aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'} onClick={toggle}>
            {dark ? <LightModeOutlined /> : <DarkModeOutlined />}
          </IconButton>
        </Stack>
        {import.meta.env.VITE_LOCAL_REVIEW === 'true' && (
          <Alert severity="info" sx={{ mb: 2, py: 0, fontSize: 12 }}>
            Demonstração local · Dados fictícios · Nubank desconectado
          </Alert>
        )}
        {logoutError && <Failure error={logoutError} />}
        <Suspense fallback={<Loading />}>
          {location.pathname === '/' ? (
            <Dashboard name={profile.name} hidden={hidden} toggleValues={() => setHidden(!hidden)} />
          ) : location.pathname === '/accounts' ? (
            <Accounts />
          ) : location.pathname === '/categories' ? (
            <Categories />
          ) : location.pathname === '/movements' ? (
            <Movements />
          ) : location.pathname === '/budgets' ? (
            <Budgets />
          ) : location.pathname === '/banking' ? (
            <Banking />
          ) : location.pathname === '/investments' ? (
            <Investments />
          ) : location.pathname === '/goals' ? (
            <Goals assistant={assistant} />
          ) : location.pathname === '/administration' && staff ? (
            <Administration key={staff.id} profile={staff} />
          ) : location.pathname === '/settings' ? (
            <Settings profile={profile} />
          ) : (
            <Box>
              Página não encontrada. <RouterLink to="/">Voltar à visão geral</RouterLink>
            </Box>
          )}
        </Suspense>
      </Box>
    </Box>
  );
}
