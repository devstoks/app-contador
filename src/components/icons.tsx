import {
  Briefcase,
  Bus,
  Coins,
  Ellipsis,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  Laptop,
  PartyPopper,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tv,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

const MAP: Record<string, LucideIcon> = {
  Mercado: ShoppingCart,
  Alimentação: Utensils,
  Transporte: Bus,
  Casa: House,
  Contas: Receipt,
  Saúde: HeartPulse,
  Assinaturas: Tv,
  Compras: ShoppingBag,
  Lazer: PartyPopper,
  Educação: GraduationCap,
  Trabalho: Laptop,
  Cliente: Briefcase,
  Freela: Laptop,
  Salário: Wallet,
  Venda: Store,
  Excedente: Gift,
  Acerto: HandCoins,
}

export function CategoryIcon({ category, size = 18 }: { category: string; size?: number }) {
  const Icon = MAP[category] ?? (category === 'Outros' ? Ellipsis : Coins)
  return <Icon size={size} strokeWidth={1.9} aria-hidden />
}
