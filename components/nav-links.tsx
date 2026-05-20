'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/discover', label: 'Discover' },
  { href: '/friends', label: 'Friends' },
  { href: '/friends-of-friends', label: 'Friends of Friends' },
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
          className={`text-sm transition-colors ${
            isActive(href)
              ? 'text-gray-900 font-semibold'
              : 'text-gray-500 hover:text-gray-900'
          }`}
        >
          {label}
        </Link>
      ))}
    </>
  )
}
