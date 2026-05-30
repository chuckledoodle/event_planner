'use client'

import { useActionState } from 'react'
import { sendFriendRequest } from '@/app/(protected)/friends/actions'

export default function SendFriendRequestButton({ addresseeId }: { addresseeId: string }) {
  const [state, action, pending] = useActionState(sendFriendRequest, {})

  if (state.success) {
    return <span className="text-sm text-green-400 font-medium">Request sent ✓</span>
  }

  return (
    <form action={action}>
      <input type="hidden" name="addressee_id" value={addresseeId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-[#2D6EC9] disabled:opacity-50 transition-colors"
      >
        {pending ? 'Sending…' : 'Add Friend'}
      </button>
      {state.error && <p className="mt-2 text-xs text-red-400">{state.error}</p>}
    </form>
  )
}
