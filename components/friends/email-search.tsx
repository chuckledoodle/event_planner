'use client'

import Image from 'next/image'
import { useActionState } from 'react'
import { searchUserByEmail, sendFriendRequest } from '@/app/(protected)/friends/actions'
import type { User } from '@/types/database'

type SearchState = {
  user?: User
  notFound?: boolean
  alreadyFriends?: boolean
  requestSent?: boolean
  error?: string
}

type ActionState = { error?: string; success?: boolean }

const inputClass =
  'flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F2F2F5] placeholder:text-[#52525C] focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand/40 transition-colors'

export default function EmailSearch() {
  const [searchState, searchAction, isSearching] = useActionState<SearchState, FormData>(searchUserByEmail, {})
  const [requestState, requestAction, isSending] = useActionState<ActionState, FormData>(sendFriendRequest, {})

  const user = searchState.user

  return (
    <div className="space-y-3">
      <form action={searchAction} className="flex gap-2">
        <input
          name="email"
          type="email"
          placeholder="Search by email"
          required
          className={inputClass}
        />
        <button
          type="submit"
          disabled={isSearching}
          className="rounded-xl bg-brand hover:bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 transition-colors shrink-0"
        >
          {isSearching ? '…' : 'Search'}
        </button>
      </form>

      {searchState.error && <p className="text-sm text-red-400">{searchState.error}</p>}
      {searchState.notFound && <p className="text-sm text-[#52525C]">No user found with that email.</p>}

      {user && (
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#131316] px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="relative h-9 w-9 overflow-hidden rounded-full bg-white/10 flex items-center justify-center shrink-0">
              {user.profile_photo_url ? (
                <Image src={user.profile_photo_url} alt={user.name} fill className="object-cover" unoptimized />
              ) : (
                <span className="text-sm font-semibold text-[#8E8E98]">{user.name.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div>
              <p className="text-sm font-medium text-[#F2F2F5]">{user.name}</p>
              <p className="text-xs text-[#52525C]">{user.email}</p>
            </div>
          </div>

          <div>
            {searchState.alreadyFriends && (
              <span className="text-xs text-[#52525C]">Already friends</span>
            )}
            {searchState.requestSent && (
              <span className="text-xs text-[#52525C]">Request pending</span>
            )}
            {!searchState.alreadyFriends && !searchState.requestSent && (
              requestState.success ? (
                <span className="text-xs text-green-400 font-medium">Request sent!</span>
              ) : (
                <form action={requestAction}>
                  <input type="hidden" name="addressee_id" value={user.id} />
                  <button
                    type="submit"
                    disabled={isSending}
                    className="rounded-lg bg-brand hover:bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
                  >
                    {isSending ? '…' : 'Add friend'}
                  </button>
                </form>
              )
            )}
          </div>
        </div>
      )}
    </div>
  )
}
