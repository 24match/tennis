import { findBrand } from '../../utils/brands'

export function BrandLogo({ name }: { name: string }) {
  const brand = findBrand(name)
  if (!brand) return null
  return <img className="brand-logo" src={`/brands/${brand.name.toLowerCase()}.svg`} alt="" />
}
