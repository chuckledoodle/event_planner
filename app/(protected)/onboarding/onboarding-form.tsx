'use client'

import { useActionState } from 'react'
import { completeOnboarding } from './actions'

type State = { error?: string }

export default function OnboardingForm({ currentName }: { currentName: string }) {
  const [state, action, pending] = useActionState<State, FormData>(completeOnboarding, {})

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="name" className="block text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-1.5">
          Display name
        </label>
        <input
          id="name"
          name="name"
          required
          maxLength={100}
          defaultValue={currentName}
          autoFocus
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F2F2F5] placeholder:text-[#52525C] focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand/40 transition-colors"
        />
      </div>
      <div>
        <label htmlFor="bio" className="block text-xs font-semibold text-[#52525C] uppercase tracking-wider mb-1.5">
          Bio <span className="text-[#52525C] font-normal normal-case">(optional)</span>
        </label>
        <textarea
          id="bio"
          name="bio"
          maxLength={500}
          rows={3}
          placeholder="A little about yourself…"
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-[#F2F2F5] placeholder:text-[#52525C] focus:outline-none focus:ring-2 focus:ring-brand/40 focus:border-brand/40 transition-colors resize-none"
        />
      </div>
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-full bg-brand hover:bg-[#E84E20] text-white rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 transition-colors"
      >
        {pending ? 'Saving…' : "Let's go"}
      </button>
    </form>
  )
}
