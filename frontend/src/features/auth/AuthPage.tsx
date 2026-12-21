import { AccessCodes } from './AccessCodes';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, IconButton, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { Brand } from '../../components/Brand';
import { titleFont } from '../../theme';
import MailOutline from '@mui/icons-material/MailOutline';
import LockOutlined from '@mui/icons-material/LockOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';
import ArrowForward from '@mui/icons-material/ArrowForward';
import { api, ApiError, json } from '../../lib/api';
interface Credentials {
  email: string;
  password: string;
  name: string;
}
export function AuthPage() {
  const [registering, setRegistering] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [visible, setVisible] = useState(false);
  const client = useQueryClient();
  const config = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => api<{ registrationEnabled: boolean; hosting: string }>('/auth/config'),
  });
  const form = useForm<Credentials>({
    defaultValues: { email: '', password: '', name: '' },
    shouldUnregister: true,
  });
  async function submit(values: Credentials) {
    setError('');
    setNotice('');
    try {
      if (registering) {
        await api('/auth/register', { method: 'POST', body: json(values) });
        setVisible(false);
        setRegistering(false);
        form.reset({ ...values, password: '' });
        setNotice('Conta criada. Entre com seu e-mail e senha.');
        return;
      }
      const body = new URLSearchParams({ username: values.email, password: values.password });
      await api('/auth/login', {
        method: 'POST',
        body,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      await client.invalidateQueries({ queryKey: ['me'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível entrar.');
      if (e instanceof ApiError)
        Object.entries(e.fields).forEach(([k, v]) => form.setError(k as keyof Credentials, { message: v }));
    }
  }
  return (
    <Box
      sx={{
        minHeight: '100dvh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '1.05fr 1fr' },
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          flexDirection: 'column',
          alignItems: 'start',
          color: 'white',
          p: 'clamp(40px,5vw,100px)',
          pb: 'max(400px,48vh)',
          position: 'relative',
          background:
            'linear-gradient(180deg,#10214a 0%,#10214a 35%,transparent 63%),url(/horizon.svg) 70% bottom / auto 66% no-repeat, #10214a',
        }}
      >
        <Brand />
        <Box sx={{ my: 'auto', pt: 8 }}>
          <Typography
            component="h1"
            sx={{
              fontFamily: titleFont,
              fontWeight: 800,
              fontSize: 'clamp(2.6rem,4.3vw,5rem)',
              lineHeight: 1.08,
              letterSpacing: '-.055em',
            }}
          >
            Quanto sobra
            <br />
            <Box component="span" sx={{ color: '#97c2ff' }}>
              este mês?
            </Box>
          </Typography>
          <Typography sx={{ color: '#d1def6', fontSize: '1.06rem', mt: 2.5, maxWidth: 395 }}>
            Veja o que já saiu, o que ainda vence e quanto cabe nos seus planos.
          </Typography>
        </Box>
      </Box>
      <Box
        sx={{
          p: { xs: 3, sm: 5 },
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 400 }}>
          <Box
            sx={{
              display: { md: 'none' },
              mb: 4,
              background:
                'linear-gradient(90deg,#112653 calc(100% - 198px),#112653c9 53%,#11265300 90%),url(/horizon.svg) right center / auto 125% no-repeat,#112653',
              color: 'white',
              borderRadius: 1.5,
              p: 2.4,
              py: 3.5,
            }}
          >
            <Brand />
          </Box>
          <Typography component="h2" variant="h4">
            {registering ? 'Crie seu espaço' : 'Entrar no Java Finance'}
          </Typography>
          <Box mb={3} />

          {config.data?.hosting === 'local' && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Ambiente local
            </Alert>
          )}
          <form onSubmit={form.handleSubmit(submit)}>
            <Stack spacing={2.8} sx={{ '& .MuiOutlinedInput-root': { minHeight: 54 } }}>
              {error && <Alert severity="error">{error}</Alert>}
              {notice && <Alert severity="success">{notice}</Alert>}
              {registering && (
                <Alert severity="info">
                  A categorização com IA vem ativada. Descrições e exemplos do seu perfil poderão ser
                  processados na nuvem pela Groq, sem saldos ou credenciais bancárias. Você pode desligar em
                  Configurações; suas correções têm prioridade.
                </Alert>
              )}
              {registering && (
                <TextField
                  label="Seu nome"
                  required
                  autoComplete="name"
                  {...form.register('name', { required: 'Informe seu nome.' })}
                  error={!!form.formState.errors.name}
                  helperText={form.formState.errors.name?.message}
                />
              )}
              <TextField
                label="E-mail"
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <MailOutline fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
                type="email"
                required
                autoComplete="email"
                {...form.register('email', { required: 'Informe o e-mail.' })}
                error={!!form.formState.errors.email}
                helperText={form.formState.errors.email?.message}
              />
              <TextField
                label="Senha"
                type={visible ? 'text' : 'password'}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockOutlined fontSize="small" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          edge="end"
                          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
                          onClick={() => setVisible(!visible)}
                        >
                          {visible ? <VisibilityOffOutlined /> : <VisibilityOutlined />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
                required
                autoComplete={registering ? 'new-password' : 'current-password'}
                {...form.register('password', {
                  required: 'Informe a senha.',
                  ...(registering
                    ? {
                        minLength: { value: 10, message: 'Use pelo menos 10 caracteres.' },
                        maxLength: { value: 64, message: 'Use até 64 caracteres.' },
                      }
                    : {}),
                })}
                error={!!form.formState.errors.password}
                helperText={
                  form.formState.errors.password?.message ??
                  (registering ? 'Pelo menos 10 caracteres.' : undefined)
                }
              />
              <Button
                endIcon={<ArrowForward />}
                sx={{ minHeight: 52 }}
                type="submit"
                variant="contained"
                size="large"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? 'Aguarde…' : registering ? 'Criar conta' : 'Entrar'}
              </Button>
            </Stack>
          </form>
          <Box mt={3} textAlign="center">
            {config.data?.registrationEnabled ? (
              <Button
                fullWidth
                onClick={() => {
                  setVisible(false);
                  setRegistering(!registering);
                  setError('');
                  form.clearErrors();
                }}
              >
                {registering ? 'Já tenho uma conta' : 'Criar minha conta'}
              </Button>
            ) : !config.isSuccess ? null : (
              <Typography variant="body2" color="text.secondary">
                Novos cadastros estão desativados. Entre com uma conta já cadastrada.
              </Typography>
            )}
            {!registering && <AccessCodes />}
            {config.isError && (
              <Alert severity="error" sx={{ mt: 2 }}>
                Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.
              </Alert>
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
