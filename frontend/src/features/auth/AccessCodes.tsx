import { useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { api, json } from '../../lib/api';
export function AccessCodes({ signedIn = false }: { signedIn?: boolean }) {
  const [mode, setMode] = useState<'invite' | 'recover' | 'code'>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [result, setResult] = useState('');
  function close() {
    if (!busy) {
      setMode(undefined);
      setError('');
      setResult('');
    }
  }
  return (
    <>
      {signedIn ? (
        <Button onClick={() => setMode('code')}>Gerar código de recuperação</Button>
      ) : (
        <Stack>
          <Button onClick={() => setMode('invite')}>Tenho um convite</Button>
          <Button onClick={() => setMode('recover')}>Recuperar com código</Button>
        </Stack>
      )}
      <Dialog open={!!mode} onClose={close} fullWidth maxWidth="xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || result) return;
            const data = new FormData(e.currentTarget),
              email = data.get('email'),
              password = data.get('password'),
              code = data.get('code');
            setBusy(true);
            setError('');
            try {
              if (mode === 'code') {
                const answer = await api<{ code: string }>('/auth/recovery-code', {
                  method: 'POST',
                  body: json({ password }),
                });
                setResult(answer.code);
              } else if (mode === 'invite') {
                await api('/auth/accept-invite', {
                  method: 'POST',
                  body: json({ user: { email, password, name: data.get('name') }, code }),
                });
                setResult('Conta criada. Entre com seu e-mail e senha.');
              } else {
                await api('/auth/recover', { method: 'POST', body: json({ email, password, code }) });
                setResult('Senha alterada. Entre com a nova senha e gere outro código.');
              }
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <DialogTitle>
            {signedIn ? 'Código de recuperação' : mode === 'invite' ? 'Aceitar convite' : 'Recuperar acesso'}
          </DialogTitle>
          <DialogContent>
            <Stack gap={2} mt={1}>
              {result ? (
                signedIn ? (
                  <>
                    <Typography>
                      Guarde em local seguro. Você só verá o código uma vez. Nunca o envie ao suporte.
                    </Typography>
                    <TextField
                      label="Seu código"
                      value={result}
                      onFocus={(e) => e.target.select()}
                      slotProps={{ input: { readOnly: true } }}
                    />
                  </>
                ) : (
                  <Alert severity="success">{result}</Alert>
                )
              ) : (
                <>
                  {signedIn ? (
                    <Typography>
                      Substitui o código anterior. Se esquecer a senha, solicite a liberação à administração e
                      use o código na tela de entrada.
                    </Typography>
                  ) : (
                    <>
                      {mode === 'invite' ? (
                        <>
                          <Alert severity="info">
                            A IA começa ativada. A Groq poderá processar descrições e exemplos do seu perfil.
                            Você pode desligar em Configurações.
                          </Alert>
                          <TextField required label="Seu nome" name="name" />
                        </>
                      ) : (
                        <Typography>
                          Use o código guardado em Configurações em até 15 minutos após a liberação pela
                          administração.
                        </Typography>
                      )}
                      <TextField label="E-mail" name="email" type="email" required />
                      <TextField label="Código" name="code" autoComplete="off" required />
                    </>
                  )}
                  <TextField
                    label={signedIn ? 'Senha atual' : 'Nova senha'}
                    type="password"
                    name="password"
                    autoComplete={signedIn ? 'current-password' : 'new-password'}
                    helperText={signedIn ? '' : 'De 10 a 64 caracteres'}
                    required
                  />
                  {error && <Alert severity="error">{error}</Alert>}
                </>
              )}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={busy} onClick={close}>
              {result ? 'Concluir' : 'Cancelar'}
            </Button>
            {!result && (
              <Button type="submit" variant="contained" disabled={busy}>
                Confirmar
              </Button>
            )}
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
