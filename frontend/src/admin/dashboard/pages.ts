export const pageLabels = {
  overview: '总览', families: '家庭与成员', lessons: '课程记录',
  hours: '学时账户', data: '数据维护', status: '系统状态',
}
export type AdminPage = keyof typeof pageLabels

export function currentPage(): AdminPage {
  const key = window.location.hash.replace(/^#admin\//, '')
  return Object.hasOwn(pageLabels, key) ? key as AdminPage : 'overview'
}
