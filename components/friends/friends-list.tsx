import Image from 'next/image'
import Link from 'next/link'
import FofToggle from './fof-toggle'

type Friend = {
  id: string
  name: string
  email: string
  profile_photo_url: string | null
}

type Props = {
  friends: Friend[]
  fofAllowlistIds: string[]
}

export default function FriendsList({ friends, fofAllowlistIds }: Props) {
  if (friends.length === 0) {
    return (
      <p className="text-sm text-[#52525C] py-6 text-center">
        No friends yet — search by email or share your invite link.
      </p>
    )
  }

  return (
    <ul className="space-y-2">
      {friends.map((friend) => (
        <li
          key={friend.id}
          className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#0F1523] px-4 py-3 hover:border-white/12 transition-colors"
        >
          <Link
            href={`/friends/${friend.id}`}
            className="flex items-center gap-3 flex-1 min-w-0 group"
          >
            <div className="relative h-9 w-9 overflow-hidden rounded-full bg-white/10 flex items-center justify-center shrink-0">
              {friend.profile_photo_url ? (
                <Image
                  src={friend.profile_photo_url}
                  alt={friend.name}
                  fill
                  className="object-cover"
                  unoptimized
                />
              ) : (
                <span className="text-sm font-semibold text-[#8E8E98]">
                  {friend.name.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#F2F2F5] truncate group-hover:text-brand transition-colors">
                {friend.name}
              </p>
              <p className="text-xs text-[#52525C] truncate">{friend.email}</p>
            </div>
          </Link>
          <FofToggle friendId={friend.id} enabled={fofAllowlistIds.includes(friend.id)} />
        </li>
      ))}
    </ul>
  )
}
