import { createTheme } from '@mui/material/styles';
import inter from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2';
import manrope from '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2';

export const titleFont = '"Manrope Variable", "Segoe UI", sans-serif';
export function financeTheme(dark: boolean) {
  const primary = dark ? '#99bfff' : '#225bd7';
  const line = dark ? '#2c405b' : '#e2e8f1';
  const soft = dark ? '#1b3151' : '#edf4ff';
  const secondary = dark ? '#acbdd6' : '#596980';
  return createTheme({
    palette: {
      mode: dark ? 'dark' : 'light',
      primary: { main: primary, dark: dark ? '#b4d2ff' : '#1848b3', light: soft },
      background: { default: dark ? '#0b1628' : '#f6f8fc', paper: dark ? '#13223a' : '#fff' },
      text: { primary: dark ? '#f0f6ff' : '#102342', secondary },
      success: { main: dark ? '#50dfbb' : '#047959' },
      error: { main: dark ? '#ff949e' : '#bd354d' },
      warning: { main: dark ? '#ffc869' : '#985000' },
      divider: line,
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily: '"Inter Variable","Segoe UI",system-ui,sans-serif',
      h4: {
        fontFamily: titleFont,
        fontWeight: 800,
        fontSize: 'clamp(1.55rem, 3vw, 2rem)',
        letterSpacing: '-0.04em',
      },
      h5: { fontFamily: titleFont, fontWeight: 800, fontSize: '1.35rem', letterSpacing: '-.035em' },
      h6: { fontFamily: titleFont, fontWeight: 800, fontSize: '1.07rem', letterSpacing: '-.025em' },
      button: { textTransform: 'none', fontWeight: 650 },
      body2: { lineHeight: 1.6 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { minHeight: 44, borderRadius: 11 },
          containedPrimary: { background: '#2563eb', color: '#fff', '&:hover': { background: '#1a4fc9' } },
        },
      },
      MuiTextField: { defaultProps: { fullWidth: true, size: 'small', variant: 'outlined' } },
      MuiOutlinedInput: { styleOverrides: { root: { minHeight: 44, borderRadius: 10 } } },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: 'none' },
          outlined: { borderColor: line, borderRadius: 18, boxShadow: '0 3px 8px #16285003' },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: { color: secondary, backgroundColor: soft, fontWeight: 650 },
          root: { borderBottom: '1px solid ' + line },
        },
      },
      MuiDialog: { defaultProps: { fullWidth: true, maxWidth: 'sm' } },
      MuiCssBaseline: {
        styleOverrides: {
          '@font-face': [
            {
              fontFamily: 'Inter Variable',
              src: 'url(' + inter + ') format("woff2")',
              fontWeight: '100 900',
              fontDisplay: 'swap',
            },
            {
              fontFamily: 'Manrope Variable',
              src: 'url(' + manrope + ') format("woff2")',
              fontWeight: '200 800',
              fontDisplay: 'swap',
            },
          ],
          body: { margin: 0, colorScheme: dark ? 'dark' : 'light' },
          '*': { boxSizing: 'border-box' },
          ':focus-visible': { outline: '3px solid #4788ff', outlineOffset: 3 },
          '.money': { fontFamily: titleFont, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' },
          a: { color: primary, textUnderlineOffset: '3px' },
          summary: { cursor: 'pointer' },
          '@media (prefers-reduced-motion: reduce)': {
            '*, *::before, *::after': {
              transitionDuration: '0s !important',
              animationDuration: '0s !important',
              scrollBehavior: 'auto !important',
            },
          },
        },
      },
    },
  });
}
