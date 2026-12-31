import type { IconName } from './components/ui/Icon'

export interface Level {
  v: number
  label: string
}

export interface CourtType {
  id: string
  label: string
  icon: IconName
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
  { id: 'outdoor', label: '室外场', icon: 'sun', color: '#2e7a4f' },
  { id: 'indoor', label: '室内场', icon: 'home', color: '#4a2b4f' },
  { id: 'machine', label: '发球机场', icon: 'target', color: '#b18b3f' },
  { id: 'other', label: '其他场地', icon: 'grid', color: '#8a8b76' },
]

export const SURFACES = ['草地', '硬地', '红土', '室内地毯', '塑胶', '未知']

export const LESSON_KINDS = [
  '私教课',
  '团课',
  '体验课',
  '自主练习',
  '比赛',
]

export const BOOKING_STATUS = [
  { id: 'done', label: '已完成' },
  { id: 'booked', label: '已预约' },
  { id: 'cancelled', label: '已取消' },
]

/** 场地记录「是否上课」筛选：上课 = 有关联课程，非上课 = 自主练习等独立场地记录 */
export const COURT_LESSON_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'lesson', label: '上课场地' },
  { id: 'practice', label: '非上课场地' },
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
    label: '场地记录',
    eyebrow: 'COURT LOG',
    desc: '记录每次打球的场地和时长。免费场也计入总览的打球统计。',
  },
  rackets: {
    label: '装备花费',
    eyebrow: 'EQUIPMENT EXPENSES',
    desc: '记录球拍、球鞋、服装等装备的购买明细。',
  },
  hours: {
    label: '学时账户',
    eyebrow: 'CLASS HOURS',
    desc: '按教练管理学时，逐笔记录充值日期、金额、购买和赠送学时。记课时自动扣减学时，体验课不计入。',
  },
  data: {
    label: '数据与连接',
    eyebrow: 'SUPER ADMIN ONLY',
    desc: '所有课程、场地与动作都直接读写 PostgreSQL，连接配置已在后端完成，浏览器不保存任何记录或设置。本页仅超级管理员可见。',
  },
}
