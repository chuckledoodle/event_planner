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
      <h2 className="text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-3">
        Friend requests ({requests.length})
      </h2>
      <ul className="space-y-2">
        {requests.map(({ id, requester }) => (
          <li
            key={id}
            className="flex items-center justify-between rounded-xl border border-brand/20 bg-brand/5 px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <div className="relative h-9 w-9 overflow-hidden rounded-full bg-white/10 flex items-center justify-center shrink-0">
                {requester.profile_photo_url ? (
                  <Image
                    src={requester.profile_photo_url}
                    alt={requester.name}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <span className="text-sm font-semibold text-[#8E8E98]">
                    {requester.name.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <p className="text-sm font-medium text-[#F2F2F5]">{requester.name}</p>
                <p className="text-xs text-[#52525C]">{requester.email}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <form action={acceptFriendRequest}>
                <input type="hidden" name="friendship_id" value={id} />
                <button
                  type="submit"
                  className="rounded-lg bg-brand hover:bg-[#E84E20] px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                >
                  Accept
                </button>
              </form>
              <form action={declineFriendRequest}>
                <input type="hidden" name="friendship_id" value={id} />
                <button
                  type="submit"
                  className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-[#8E8E98] hover:text-[#F2F2F5] hover:border-white/20 transition-colors"
                >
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
