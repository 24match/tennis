/**
 * 设计令牌（Design Tokens）。
 * 品牌色与字体延续「温网草地 + 复古俱乐部」的既有视觉，
 * MUI 主题只消费这里的常量，app.css 里的 :root 变量保持同一组取值。
 */
export const tokens = {
  grassDeep: '#0c3b26',
  grass: '#155a38',
  grassMid: '#1f6b43',
  grassSoft: '#e3ecdf',
  purple: '#4a2b4f',
  purpleSoft: '#efe6ef',
  cream: '#f6f1e3',
  paper: '#fffdf6',
  ivory: '#f0e8d3',
  gold: '#b18b3f',
  goldSoft: '#d8c393',
  ink: '#26342b',
  inkSoft: '#63705f',
  line: '#d9cfb6',
  lineSoft: '#e8e0cc',
  red: '#9c4438',
  redSoft: '#f8ece8',
  inputBg: '#fffef9',
} as const

export const serif =
  '"Iowan Old Style","Baskerville","Palatino Linotype","Georgia","Songti SC","STSong","Noto Serif CJK SC",serif'

export const sans =
  '-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif'

/** 统一的缓动曲线：出场略快、收尾柔和 */
export const easeOut = 'cubic-bezier(.22,1,.36,1)'
