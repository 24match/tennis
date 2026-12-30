import type { Booking, CoachHour, Lesson, Racket, Skill } from '../types'

/**
 * 演示数据：写在「数据与连接」页，点「写入演示数据」时整包覆盖进数据库。
 * 动作库（skills）沿用当前已有的，不被覆盖。
 */
export function buildDemo(skills: Skill[]): {
  version: number
  demo: boolean
  skills: Skill[]
  bookings: Booking[]
  lessons: Lesson[]
  rackets: Racket[]
  coachHours: CoachHour[]
} {
  const sid = (n: string) => skills.find((s) => s.name === n)?.id || ''

  const L = (
    id: string,
    date: string,
    time: string,
    kind: string,
    coach: string,
    duration: number,
    cost: number,
    bookingId: string,
    mood: number,
    notes: string,
    nextFocus: string,
    rows: Array<[string, number, string?]>,
  ): Lesson => ({
    id,
    date,
    time,
    kind,
    coach,
    duration,
    cost,
    bookingId,
    mood,
    notes,
    nextFocus,
    countHours: true,
    skills: rows.map((r) => ({ skillId: sid(r[0]), name: r[0], level: r[1], note: r[2] || '' })),
    createdAt: date + 'T' + time + ':00',
  })

  const B = (
    id: string,
    date: string,
    name: string,
    type: string,
    surface: string,
    city: string,
    address: string,
    mapUrl: string,
    timeSlot: string,
    duration: number,
    cost: number,
    status: string,
    partners: string,
    notes: string,
  ): Booking => ({
    id,
    date,
    name,
    type,
    surface,
    city,
    address,
    mapUrl,
    timeSlot,
    duration,
    cost,
    status,
    partners,
    notes,
    createdAt: date + 'T10:00:00',
  })

  const R = (
    id: string,
    buyDate: string,
    brand: string,
    model: string,
    cost: number,
    shop: string,
    strings: string,
    notes: string,
  ): Racket => ({
    id,
    buyDate,
    brand,
    model,
    cost,
    shop,
    strings,
    notes,
    createdAt: buyDate + 'T10:00:00',
  })

  return {
    version: 1,
    demo: false,
    skills,
    bookings: [
      B('bk-demo-1', '2026-11-02', '星河湾网球公园 · 3 号场', 'outdoor', '硬地', '珠海', '香洲区情侣北路 88 号', '', '19:00–20:00', 60, 80, 'done', '', '夜场灯光不错，风偏大'),
      B('bk-demo-2', '2026-11-08', '恒力发球机训练室', 'machine', '硬地', '珠海', '香洲区人民西路 12 号 2F', '', '10:00–11:00', 60, 60, 'done', '', '发球机 6 号位，速度调到中档练正手'),
      B('bk-demo-3', '2026-11-14', '市体育中心室内馆 · B 场', 'indoor', '室内地毯', '珠海', '香洲区红山路 32 号', '', '15:00–16:30', 90, 160, 'booked', '小林', '约了对拉，重点练反手'),
    ],
    lessons: [
      L('ls-demo-1', '2026-11-02', '19:00', '私教课', '王教练', 60, 0, 'bk-demo-1', 3, '第一节课，先从握拍和准备姿势开始。教练说我的拍面控制还不稳。', '把握拍固定住，多练无球挥拍。', [
        ['握拍与准备', 2, '握拍和准备姿势都过了一遍'],
        ['正手', 1, '只做了分解动作'],
      ]),
      L('ls-demo-2', '2026-11-08', '10:00', '发球机练习', '自主', 60, 0, 'bk-demo-2', 4, '发球机连续喂球，正手能连上 8~10 拍了，但一加力就飞。', '控制挥拍速度，先稳再快。', [
        ['正手', 3, '转体带动更顺了'],
        ['步伐与移动', 2, '分腿垫步时机还是偏晚'],
      ]),
      L('ls-demo-3', '2026-11-14', '15:00', '私教课', '王教练', 90, 0, 'bk-demo-3', 4, '加入反手和发球。正手斜线已经能稳定打 10 拍，反手还容易抡胳膊。', '反手用身体转，抛球练直上直下。', [
        ['正手', 4, '多拍相持能用上了'],
        ['反手', 2, '左手别松'],
        ['发球', 1, '抛球高度不稳'],
      ]),
    ],
    rackets: [
      R('rk-demo-1', '2026-09-18', 'Yonex', 'VCORE 100', 1580, '京东自营', '原装线', '第一支进阶拍，手感偏硬'),
      R('rk-demo-2', '2026-10-05', 'Wilson', 'Blade 98', 1980, '线下球拍店', '穿 58 磅', '备用拍，还没上手'),
    ],
    coachHours: [
      {
        id: 'ch-demo-1',
        coach: '王教练',
        totalHours: 20,
        recharges: [{ at: '2026-10-20', amount: 750, hours: 18, giftHours: 2 }],
        totalCost: 750,
        note: '春季私教课包',
        createdAt: '2026-10-20T10:00:00',
      },
    ],
  }
}
