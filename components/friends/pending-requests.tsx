import Image from 'next/image'
import { acceptFriendRequest, declineFriendRequest } from '@/app/(protected)/friends/actions'

type RequestUser = {
  id: string
  name: string
  email: string
  profile_photo_url: string | null
}

type PendingRequest = {
  id: string
  requester: RequestUser
}

export default function PendingRequests({ requests }: { requests: PendingRequest[] }) {
  if (requests.length === 0) return null

  return (
    <section>
      <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
        Friend requests ({requests.length})
      </h2>
      <ul className="space-y-2">
        {requests.map(({ id, requester }) => (
          <li key={id} className="flex items-center justify-between rounded-lg border border-gray-200 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="relative h-9 w-9 overflow-hidden rounded-full bg-gray-200 flex items-center justify-center shrink-0">
                {requester.profile_photo_url ? (
                  <Image src={requester.profile_photo_url} alt={requester.name} fill className="object-cover" unoptimized />
                ) : (
                  <span className="text-sm font-medium text-gray-600">{requester.name.charAt(0).toUpperCase()}</span>
                )}
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">{requester.name}</p>
                <p className="text-xs text-gray-500">{requester.email}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <form action={acceptFriendRequest}>
                <input type="hidden" name="friendship_id" value={id} />
                <button type="submit" className="rounded-md bg-gray-900 px-3 py-1.5 text-xs text-white hover:bg-gray-700">
                  Accept
                </button>
              </form>
              <form action={declineFriendRequest}>
                <input type="hidden" name="friendship_id" value={id} />
                <button type="submit" className="rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50">
                  Decline
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
