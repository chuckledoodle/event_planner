'use client'

import { useActionState } from 'react'
import { completeOnboarding } from './actions'

type State = { error?: string }

export default function OnboardingForm({ currentName }: { currentName: string }) {
  const [state, action, pending] = useActionState<State, FormData>(completeOnboarding, {})

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
          Display name
        </label>
        <input
          id="name"
          name="name"
          required
          maxLength={100}
          defaultValue={currentName}
          autoFocus
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
        />
      </div>
      <div>
        <label htmlFor="bio" className="block text-sm font-medium text-gray-700 mb-1">
          Bio <span className="text-gray-400 font-normal">(optional)</span>
        </label>
        <textarea
          id="bio"
          name="bio"
          maxLength={500}
          rows={3}
          placeholder="A little about yourself..."
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent resize-none"
        />
      </div>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-full bg-gray-900 text-white rounded-lg px-4 py-2.5 text-sm font-medium hover:bg-gray-700 disabled:opacity-50 transition-colors"
      >
        {pending ? 'Saving…' : 'Get started'}
      </button>
    </form>
  )
}
