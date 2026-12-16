import { Box, Stack, Typography } from '@mui/material';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Stack direction="row" gap={1.1} alignItems="center">
      <Box
        component="img"
        alt=""
        src="/icons/icon.svg"
        width={compact ? 32 : 38}
        height={compact ? 32 : 38}
      />
      <Typography
        component="span"
        variant="h5"
        sx={{ letterSpacing: '-.055em', fontSize: compact ? '1.12rem' : '1.34rem' }}
      >
        Java Finance
      </Typography>
    </Stack>
  );
}
