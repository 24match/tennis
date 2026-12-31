/** Logo 只做展示，装备记录继续保存用户输入的品牌原文。 */
export const brands = [
  { name: 'Wilson', cn: '威尔胜' },
  { name: 'HEAD', cn: '海德' },
  { name: 'Babolat', cn: '百保力' },
  { name: 'Yonex', cn: '尤尼克斯' },
  { name: 'Tecnifibre', cn: '泰尼飞' },
  { name: 'Nike', cn: '耐克' },
  { name: 'adidas', cn: '阿迪达斯' },
  { name: 'ASICS', cn: '亚瑟士' },
  { name: 'Lacoste', cn: '拉科斯特' },
]

export function findBrand(value = '') {
  const key = value.trim().toLowerCase()
  return brands.find(({ name, cn }) => name.toLowerCase() === key || cn === key)
}
