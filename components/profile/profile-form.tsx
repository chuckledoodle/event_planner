'use client'

import { useActionState } from 'react'
import { updateProfile } from '@/app/(protected)/profile/actions'
import type { User } from '@/types/database'

type State = { error?: string; success?: boolean }

export default function ProfileForm({ user }: { user: User }) {
  const [state, formAction, isPending] = useActionState<State, FormData>(updateProfile, {})

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="email" className="block text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-1.5">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={user.email}
          disabled
          className="block w-full rounded-xl border border-white/8 bg-white/4 px-4 py-2.5 text-sm text-[#52525C] cursor-not-allowed"
        />
      </div>

      <div>
        <label htmlFor="name" className="block text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-1.5">
          Display name
        </label>
        <input
          id="name"
          name="name"
          type="text"
          defaultValue={user.name}
          required
          className="block w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-[#F2F2F5] placeholder:text-[#52525C] focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand/40 transition-colors"
        />
      </div>

      <div>
        <label htmlFor="bio" className="block text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-1.5">
          Bio <span className="text-[#52525C] font-normal normal-case">(optional)</span>
        </label>
        <textarea
          id="bio"
          name="bio"
          rows={3}
          defaultValue={user.bio ?? ''}
          className="block w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-[#F2F2F5] placeholder:text-[#52525C] focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand/40 transition-colors resize-none"
        />
      </div>

      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      {state.success && <p className="text-sm text-green-400">Profile saved.</p>}

      <button
        type="submit"
        disabled={isPending}
        className="rounded-xl bg-brand hover:bg-[#E84E20] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 transition-colors"
      >
        {isPending ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  )
}
