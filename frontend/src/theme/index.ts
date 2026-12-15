import { createTheme } from '@mui/material/styles'
import { easeOut, sans, serif, tokens } from './tokens'

/**
 * MUI 主题：把既有的「草地 / 羊皮纸 / 金线」视觉语言映射成 MUI 的
 * palette / typography / shape，再通过 components overrides 让每个
 * MUI 组件看起来仍然属于这套设计，而不是 Material 默认皮肤。
 */
export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: tokens.grass,
      dark: tokens.grassDeep,
      light: tokens.grassMid,
      contrastText: '#fffaf0',
    },
    secondary: {
      main: tokens.gold,
      dark: '#8a6a2c',
      light: tokens.goldSoft,
      contrastText: tokens.paper,
    },
    error: { main: tokens.red, light: '#d8a79c', contrastText: '#fffaf0' },
    background: { default: tokens.cream, paper: tokens.paper },
    text: { primary: tokens.ink, secondary: tokens.inkSoft },
    divider: tokens.line,
  },

  shape: { borderRadius: 2 },

  typography: {
    fontFamily: sans,
    // 标题统一走衬线（西班牙/宋体回退），与页面里的 .eyebrow / h2 / h3 保持一致
    h3: { fontFamily: serif, fontWeight: 600, letterSpacing: '.06em' },
    h4: { fontFamily: serif, fontWeight: 600, letterSpacing: '.06em' },
    h5: { fontFamily: serif, fontWeight: 600, letterSpacing: '.06em' },
    h6: {
      fontFamily: serif,
      fontWeight: 600,
      fontSize: '1.3125rem',
      lineHeight: 1.3,
      letterSpacing: '.06em',
      color: tokens.grassDeep,
    },
    subtitle1: { fontSize: '0.875rem' },
    body1: { fontSize: '0.875rem' },
    body2: { fontSize: '0.78rem' },
    caption: { fontSize: '0.72rem', letterSpacing: '.02em' },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: '.04em' },
  },

  transitions: {
    easing: { easeOut },
    duration: { short: 180, standard: 240, complex: 280 },
  },

  components: {
    MuiCssBaseline: {
      styleOverrides: {
        '::selection': { backgroundColor: 'rgba(21,90,56,.18)' },
        '*::-webkit-scrollbar': { width: 8, height: 8 },
        '*::-webkit-scrollbar-thumb': {
          backgroundColor: 'rgba(21,90,56,.22)',
          borderRadius: 8,
        },
        '*::-webkit-scrollbar-thumb:hover': { backgroundColor: 'rgba(21,90,56,.38)' },
        '*::-webkit-scrollbar-track': { backgroundColor: 'transparent' },
      },
    },

    /* ---------------- 按钮 ---------------- */
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          minWidth: 0,
          padding: '7px 14px',
          fontSize: '12.5px',
          lineHeight: 1.4,
          letterSpacing: '.04em',
          borderRadius: 2,
          gap: 6,
          transition: `background-color .15s ease, border-color .15s ease, color .15s ease, box-shadow .15s ease, transform .12s ease`,
        },
        sizeSmall: { padding: '4px 10px', fontSize: '11px' },
        contained: {
          backgroundColor: tokens.grass,
          color: '#fffaf0',
          boxShadow: `0 2px 0 ${tokens.grassDeep}`,
          '&:hover': {
            backgroundColor: tokens.grassDeep,
            boxShadow: `0 2px 0 ${tokens.grassDeep}`,
          },
          '&:active': { transform: 'translateY(1px)', boxShadow: 'none' },
          '&.Mui-disabled': { backgroundColor: tokens.grassMid, opacity: 0.55, color: '#fffaf0' },
        },
        outlined: {
          borderColor: tokens.line,
          backgroundColor: tokens.inputBg,
          color: tokens.ink,
          '&:hover': { borderColor: tokens.line, backgroundColor: tokens.grassSoft },
          '&.MuiButton-colorError': {
            borderColor: '#c9a49c',
            color: tokens.red,
            '&:hover': { borderColor: '#c9a49c', backgroundColor: tokens.redSoft },
          },
        },
        text: {
          padding: '4px 8px',
          '&:hover': { backgroundColor: 'rgba(21,90,56,.06)' },
        },
      },
    },

    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: 2,
          color: tokens.inkSoft,
          transition: 'background-color .15s ease, color .15s ease',
          '&:hover': { backgroundColor: tokens.grassSoft, color: tokens.grassDeep },
          '&.MuiIconButton-colorError': { color: tokens.red },
          '&.MuiIconButton-colorError:hover': { backgroundColor: tokens.redSoft, color: tokens.red },
        },
        sizeSmall: { padding: 4 },
      },
    },

    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: tokens.grassDeep,
          color: '#fdf8e9',
          fontSize: '11px',
          letterSpacing: '.04em',
          borderRadius: 2,
          border: `1px solid ${tokens.goldSoft}`,
          padding: '5px 9px',
        },
        arrow: { color: tokens.grassDeep },
      },
    },

    /* ---------------- 表单控件 ---------------- */
    MuiTextField: {
      defaultProps: { size: 'small', fullWidth: true, variant: 'outlined' },
    },

    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: tokens.inputBg,
          borderRadius: 2,
          fontSize: '12.5px',
          color: tokens.ink,
          transition: 'box-shadow .15s ease, border-color .15s ease',
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: tokens.goldSoft },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: tokens.grass },
          '&.Mui-focused': { boxShadow: '0 0 0 3px rgba(21,90,56,.09)' },
          '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: tokens.red },
          '&.Mui-disabled': { backgroundColor: '#f4efe1', opacity: 0.7 },
        },
        notchedOutline: { borderColor: tokens.line, transition: 'border-color .15s ease' },
        input: {
          padding: '8.5px 11px',
          fontSize: '12.5px',
          '&::placeholder': { color: '#a8ad9f', opacity: 1 },
        },
        multiline: { padding: 0, '& textarea': { resize: 'vertical', lineHeight: 1.7 } },
      },
    },

    MuiInputLabel: {
      styleOverrides: {
        root: {
          fontSize: '12.5px',
          letterSpacing: '.02em',
          color: tokens.inkSoft,
          '&.Mui-focused': { color: tokens.grass },
        },
      },
    },

    MuiFormHelperText: {
      styleOverrides: { root: { fontSize: '11px', margin: '4px 4px 0' } },
    },

    MuiSelect: {
      defaultProps: { size: 'small' },
      styleOverrides: {
        select: {
          padding: '8.5px 30px 8.5px 11px',
          fontSize: '12.5px',
        },
        icon: { color: tokens.inkSoft },
      },
    },

    MuiMenu: {
      styleOverrides: {
        paper: {
          backgroundColor: tokens.paper,
          border: `1px solid ${tokens.line}`,
          borderRadius: 2,
          boxShadow: '0 12px 30px rgba(35,48,36,.16)',
          marginTop: 4,
        },
        list: { padding: '4px 0', maxHeight: 320 },
      },
    },

    MuiMenuItem: {
      styleOverrides: {
        root: {
          fontSize: '12.5px',
          minHeight: 34,
          padding: '6px 14px',
          '&:hover': { backgroundColor: tokens.grassSoft },
          '&.Mui-selected': {
            backgroundColor: tokens.grassSoft,
            color: tokens.grassDeep,
            fontWeight: 600,
          },
          '&.Mui-selected:hover': { backgroundColor: tokens.grassSoft },
        },
      },
    },

    MuiAutocomplete: {
      styleOverrides: {
        paper: {
          backgroundColor: tokens.paper,
          border: `1px solid ${tokens.line}`,
          borderRadius: 2,
        },
        option: {
          fontSize: '12.5px',
          minHeight: 34,
          '&[aria-selected="true"]': { backgroundColor: `${tokens.grassSoft} !important` },
          '&.Mui-focused': { backgroundColor: `${tokens.grassSoft} !important` },
        },
      },
    },

    /* ---------------- 弹窗 ---------------- */
    MuiDialog: {
      defaultProps: { maxWidth: 'md', fullWidth: true, scroll: 'paper' },
      styleOverrides: {
        paper: {
          position: 'relative',
          backgroundColor: tokens.paper,
          border: `1px solid ${tokens.grassDeep}`,
          borderRadius: 2,
          boxShadow: '0 24px 60px rgba(6,28,18,.35)',
          backgroundImage: 'none',
          overflow: 'hidden',
          // 内圈细金线，复刻旧版 .modal::before 的装帧感
          '&::before': {
            content: '""',
            position: 'absolute',
            inset: 5,
            border: `1px solid ${tokens.lineSoft}`,
            pointerEvents: 'none',
            zIndex: 1,
          },
          // 设计稿弹窗宽度 720px（MUI md 默认 900px）
          '&.MuiDialog-paperWidthMd': { maxWidth: 720 },
        },
      },
    },

    MuiBackdrop: {
      styleOverrides: {
        root: {
          backgroundColor: 'rgba(9,32,21,.55)',
          backdropFilter: 'blur(3px)',
        },
      },
    },

    MuiDialogTitle: {
      styleOverrides: {
        root: {
          padding: '20px 26px 14px',
          '@media (max-width:560px)': { padding: '16px 16px 12px' },
          borderBottom: `1px solid ${tokens.line}`,
          background: 'linear-gradient(180deg,#fbf7ea,#fffdf6)',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 14,
          position: 'relative',
          zIndex: 2,
        },
      },
    },

    MuiDialogContent: {
      styleOverrides: {
        root: {
          padding: '20px 26px 22px',
          '@media (max-width:560px)': {
            padding: '16px 16px 18px',
            '.MuiDialogTitle-root + &': { paddingTop: 16 },
          },
          // MUI 默认把紧接 DialogTitle 的内容区上内边距清零，这里恢复设计稿的留白
          '.MuiDialogTitle-root + &': { paddingTop: 20 },
          position: 'relative',
          zIndex: 2,
          overflowY: 'auto',
          '&.MuiDialogContent-dividers': { borderColor: tokens.line },
        },
      },
    },

    MuiDialogActions: {
      styleOverrides: {
        root: {
          padding: '14px 26px 20px',
          '@media (max-width:560px)': { padding: '12px 16px 16px' },
          borderTop: `1px solid ${tokens.line}`,
          backgroundColor: '#fbf8ef',
          justifyContent: 'flex-end',
          gap: 10,
          position: 'relative',
          zIndex: 2,
        },
      },
    },

    /* ---------------- 提示 ---------------- */
    MuiSnackbar: {
      defaultProps: { anchorOrigin: { vertical: 'bottom', horizontal: 'center' } },
    },

    MuiAlert: {
      styleOverrides: {
        root: {
          fontSize: '12.5px',
          letterSpacing: '.03em',
          fontWeight: 500,
          borderRadius: 2,
          border: '1px solid',
          alignItems: 'center',
          padding: '2px 12px',
          boxShadow: '0 10px 30px rgba(6,28,18,.32)',
          '& .MuiIconButton-root': {
            color: 'inherit',
            padding: 4,
            '&:hover': { backgroundColor: 'rgba(255,255,255,.14)' },
          },
        },
        filled: {
          backgroundColor: tokens.grassDeep,
          color: '#fdf8e9',
          borderColor: tokens.goldSoft,
        },
        colorError: {
          '&.MuiAlert-filled': {
            backgroundColor: '#5f241c',
            color: '#fdf0ea',
            borderColor: '#d8a79c',
          },
        },
        icon: { color: tokens.goldSoft, padding: '5px 0', marginRight: 8, fontSize: '1.05rem' },
        action: { paddingLeft: 6 },
      },
    },

    /* ---------------- 导航 ---------------- */
    MuiTabs: {
      styleOverrides: {
        root: { minHeight: 0, overflow: 'visible' },
        indicator: {
          height: 2,
          backgroundColor: tokens.grass,
          transition: 'all .28s cubic-bezier(.22,1,.36,1)',
        },
      },
    },

    MuiTab: {
      styleOverrides: {
        root: {
          minHeight: 0,
          minWidth: 0,
          padding: '12px 14px',
          fontSize: '12.5px',
          fontWeight: 500,
          letterSpacing: '.06em',
          color: tokens.inkSoft,
          textTransform: 'none',
          transition: 'color .18s ease, background-color .18s ease',
          '&:hover': { color: tokens.grass, backgroundColor: 'rgba(21,90,56,.04)' },
          '&.Mui-selected': { color: tokens.grassDeep, fontWeight: 600 },
          '&.MuiTab-textColorPrimary.Mui-selected': { color: tokens.grassDeep },
        },
      },
    },

    /* ---------------- 分段选择（筛选） ---------------- */
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: {
          backgroundColor: tokens.inputBg,
          border: `1px solid ${tokens.line}`,
          borderRadius: 2,
          overflow: 'hidden',
        },
        grouped: {
          border: 0,
          borderRadius: 0,
          marginLeft: 0,
          '&:not(:first-of-type)': { borderLeft: `1px solid ${tokens.line}` },
        },
      },
    },

    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontSize: '11.5px',
          letterSpacing: '.03em',
          padding: '5px 11px',
          color: tokens.inkSoft,
          border: 0,
          borderRadius: 0,
          transition: 'background-color .15s ease, color .15s ease',
          '&:hover': { backgroundColor: tokens.grassSoft },
          '&.Mui-selected': {
            backgroundColor: tokens.grass,
            color: '#fffaf0',
            '&:hover': { backgroundColor: tokens.grass },
          },
        },
      },
    },

    /* ---------------- 分隔线 ---------------- */
    MuiDivider: {
      styleOverrides: {
        root: { borderColor: tokens.lineSoft, margin: '20px 0' },
      },
    },

    /* ---------------- 进度 ---------------- */
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          height: 6,
          borderRadius: 0,
          backgroundColor: '#efe8d6',
          overflow: 'hidden',
        },
        bar: {
          borderRadius: 0,
          backgroundColor: tokens.grass,
          transition: 'transform .6s cubic-bezier(.22,1,.36,1)',
        },
        colorPrimary: { '& .MuiLinearProgress-bar': { backgroundColor: tokens.grass } },
        colorSecondary: { '& .MuiLinearProgress-bar': { backgroundColor: tokens.gold } },
      },
    },

    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 2 },
      },
    },

    MuiPaper: {
      styleOverrides: { root: { backgroundImage: 'none' } },
    },
  },
})
