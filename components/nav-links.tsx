'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/discover', label: 'Discover' },
  { href: '/friends', label: 'Friends' },
  { href: '/friends-of-friends', label: 'Network' },
]

export default function NavLinks() {
  const pathname = usePathname()

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + '/')

  return (
    <>
      {LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          className={`text-sm font-medium transition-colors relative py-1 ${
            isActive(href)
              ? 'text-brand'
              : 'text-[#8E8E98] hover:text-[#F2F2F5]'
          }`}
        >
          {label}
          {isActive(href) && (
            <span className="absolute -bottom-[1.15rem] left-0 right-0 h-px bg-brand" />
          )}
        </Link>
      ))}
    </>
  )
}
