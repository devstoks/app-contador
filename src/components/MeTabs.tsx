import { NavLink } from 'react-router'
import { cx } from './ui'

/** No celular, "Minha parte" tem duas telas: o mês e a carteira (cofrinhos e crédito). */
export function MeTabs() {
  return (
    <nav
      aria-label="Minha parte"
      className="bg-surface mt-3 grid grid-cols-2 gap-1 rounded-full p-1 lg:hidden"
    >
      {[
        { to: '/eu', label: 'Este mês' },
        { to: '/carteira', label: 'Carteira' },
      ].map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          replace
          className={({ isActive }) =>
            cx(
              'grid h-9 place-items-center rounded-full text-[15px] font-semibold transition-colors',
              isActive ? 'bg-label text-bg' : 'text-label-2',
            )
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}
