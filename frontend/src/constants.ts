/** 业务常量：与旧版 web/app.js 顶部的定义保持一致。 */

export interface Level {
  v: number
  label: string
}

export interface CourtType {
  id: string
  label: string
  icon: string
  color: string
}

export const LEVELS: Level[] = [
  { v: 1, label: '初识' },
  { v: 2, label: '分解' },
  { v: 3, label: '连贯' },
  { v: 4, label: '对抗' },
  { v: 5, label: '实战' },
]

export const COURT_TYPES: CourtType[] = [
  { id: 'outdoor', label: '室外场', icon: '☀', color: '#2e7a4f' },
  { id: 'indoor', label: '室内场', icon: '⌂', color: '#4a2b4f' },
  { id: 'machine', label: '发球机场', icon: '◉', color: '#b18b3f' },
  { id: 'other', label: '其他场地', icon: '◇', color: '#8a8b76' },
]

export const SURFACES = ['草地', '硬地', '红土', '室内地毯', '塑胶', '未知']

export const LESSON_KINDS = [
  '私教课',
  '团课',
  '体验课',
  '自主练习',
  '发球机练习',
  '对打练习',
  '比赛',
]

export const BOOKING_STATUS = [
  { id: 'done', label: '已完成' },
  { id: 'booked', label: '已预约' },
  { id: 'cancelled', label: '已取消' },
]

/** 顶部导航的页签，顺序即导航栏顺序 */
export const VIEWS = [
  'overview',
  'lessons',
  'skills',
  'courts',
  'rackets',
  'hours',
  'data',
] as const

export type ViewKey = (typeof VIEWS)[number]

export const VIEW_META: Record<ViewKey, { label: string; eyebrow: string; desc: string }> = {
  overview: { label: '总览', eyebrow: 'OVERVIEW', desc: '' },
  lessons: { label: '课程手记', eyebrow: 'LESSON NOTES', desc: '记录每堂课练了什么动作、练到了哪一步。' },
  skills: {
    label: '动作进度',
    eyebrow: 'STROKE GROUPS',
    desc: '按握拍与准备、正手、反手等大类统计；五个阶段：初识 → 分解 → 连贯 → 对抗 → 实战，取历次课程中的最高掌握度。',
  },
  courts: {
    label: '订场记录',
    eyebrow: 'COURT BOOKINGS',
    desc: '室内、室外、发球机场分开记，地址与定位链接一并留下。',
  },
  rackets: {
    label: '球拍与花费',
    eyebrow: 'RACKETS & EXPENSES',
    desc: '记录买过的球拍与价格；订场、私教课、球拍的花费会汇总到总览。',
  },
  hours: {
    label: '学时账户',
    eyebrow: 'CLASS HOURS',
    desc: '一个教练一个学时账户：按教练记录购买的总学时，记课时自动扣减对应教练的学时，随时知道还剩多少可以上。体验课不计入。',
  },
  data: {
    label: '数据与连接',
    eyebrow: 'SUPER ADMIN ONLY',
    desc: '所有课程、订场与动作都直接读写 PostgreSQL，连接配置已在后端完成，浏览器不保存任何记录或设置。本页仅超级管理员可见。',
  },
}
