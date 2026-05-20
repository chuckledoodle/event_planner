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
    return <p className="text-sm text-gray-500">No friends yet. Search by email or share your invite link.</p>
  }

  return (
    <ul className="space-y-2">
      {friends.map((friend) => (
        <li key={friend.id} className="flex items-center gap-3 rounded-lg border border-gray-200 px-4 py-3">
          <Link href={`/friends/${friend.id}`} className="flex items-center gap-3 flex-1 min-w-0 hover:opacity-75 transition-opacity">
            <div className="relative h-9 w-9 overflow-hidden rounded-full bg-gray-200 flex items-center justify-center shrink-0">
              {friend.profile_photo_url ? (
                <Image src={friend.profile_photo_url} alt={friend.name} fill className="object-cover" unoptimized />
              ) : (
                <span className="text-sm font-medium text-gray-600">{friend.name.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{friend.name}</p>
              <p className="text-xs text-gray-500 truncate">{friend.email}</p>
            </div>
          </Link>
          <FofToggle friendId={friend.id} enabled={fofAllowlistIds.includes(friend.id)} />
        </li>
      ))}
    </ul>
  )
}
