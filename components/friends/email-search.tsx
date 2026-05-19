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

export default function EmailSearch() {
  const [searchState, searchAction, isSearching] = useActionState<SearchState, FormData>(searchUserByEmail, {})
  const [requestState, requestAction, isSending] = useActionState<ActionState, FormData>(sendFriendRequest, {})

  const user = searchState.user

  return (
    <div className="space-y-4">
      <form action={searchAction} className="flex gap-2">
        <input
          name="email"
          type="email"
          placeholder="Search by email"
          required
          className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isSearching}
          className="rounded-md bg-gray-900 px-4 py-2 text-sm text-white hover:bg-gray-700 disabled:opacity-50"
        >
          {isSearching ? 'Searching…' : 'Search'}
        </button>
      </form>

      {searchState.error && <p className="text-sm text-red-600">{searchState.error}</p>}
      {searchState.notFound && <p className="text-sm text-gray-500">No user found with that email.</p>}

      {user && (
        <div className="flex items-center justify-between rounded-lg border border-gray-200 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="relative h-9 w-9 overflow-hidden rounded-full bg-gray-200 flex items-center justify-center shrink-0">
              {user.profile_photo_url ? (
                <Image src={user.profile_photo_url} alt={user.name} fill className="object-cover" unoptimized />
              ) : (
                <span className="text-sm font-medium text-gray-600">{user.name.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900">{user.name}</p>
              <p className="text-xs text-gray-500">{user.email}</p>
            </div>
          </div>

          <div>
            {searchState.alreadyFriends && (
              <span className="text-xs text-gray-500">Already friends</span>
            )}
            {searchState.requestSent && (
              <span className="text-xs text-gray-500">Request pending</span>
            )}
            {!searchState.alreadyFriends && !searchState.requestSent && (
              requestState.success ? (
                <span className="text-xs text-green-600">Request sent!</span>
              ) : (
                <form action={requestAction}>
                  <input type="hidden" name="addressee_id" value={user.id} />
                  <button
                    type="submit"
                    disabled={isSending}
                    className="rounded-md bg-gray-900 px-3 py-1.5 text-xs text-white hover:bg-gray-700 disabled:opacity-50"
                  >
                    {isSending ? 'Sending…' : 'Add friend'}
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
