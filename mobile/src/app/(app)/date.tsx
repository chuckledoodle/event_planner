// Date tab (Discover Date mode). Only in the nav when the user's dating
// profile is enabled. While DISCOVER_DATE_LIVE is off this is a preview:
// six template cards under a not-live banner. The real deck (RFD ranking,
// pass / interested / going) replaces the templates when the gate opens.

import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AtlasBackground from '@/components/atlas-background';
import DateDeckCard, { type DeckTemplate } from '@/components/dating/date-deck-card';
import { useSession } from '@/lib/auth';
import { useDatingModeEnabled } from '@/lib/dating-profile';
import { DISCOVER_DATE_LIVE } from '@/lib/features';

// Deck size is 6 by design (no infinite swipe). Templates stand in for
// ranked events until the pool exists.
const DECK_TEMPLATES: DeckTemplate[] = [
  { id: 't1', title: 'Sunday run club', when: 'Sunday · 9:00 AM', venue: 'Prospect Park', category: 'sports' },
  { id: 't2', title: 'Pub trivia night', when: 'Tuesday · 7:30 PM', venue: 'Lower East Side', category: 'nightlife' },
  { id: 't3', title: 'Beginner pottery class', when: 'Thursday · 6:30 PM', venue: 'Greenpoint', category: 'art' },
  { id: 't4', title: 'Park cleanup volunteering', when: 'Saturday · 10:00 AM', venue: 'Riverside Park', category: 'volunteer' },
  { id: 't5', title: 'Rooftop yoga', when: 'Wednesday · 6:00 PM', venue: 'Williamsburg', category: 'wellness' },
  { id: 't6', title: 'Author talk + Q&A', when: 'Friday · 7:00 PM', venue: 'NYPL Stavros Niarchos', category: 'talk' },
];

export default function DateScreen() {
  const { session } = useSession();
  const enabled = useDatingModeEnabled(session?.user.id);

  return (
    <SafeAreaView className="flex-1 bg-[#080D16]">
      <AtlasBackground />
      <ScrollView contentContainerClassName="px-6 pt-4 pb-12">
        <Text className="text-2xl font-bold text-[#F2F2F5]">Date</Text>
        {!enabled ? (
          <Text className="mt-3 text-sm leading-relaxed text-[#8E8E98]">
            Turn on Discover Date mode in Profile → Settings to see this deck.
          </Text>
        ) : (
          <>
            {!DISCOVER_DATE_LIVE ? (
              <View className="mt-3 rounded-xl border border-[#3B7DD8]/40 bg-[#3B7DD8]/15 px-3 py-2.5">
                <Text className="text-xs font-semibold text-[#F2F2F5]">Not live yet</Text>
                <Text className="mt-1 text-xs leading-relaxed text-[#C7C7CF]">
                  This is a preview of your deck. Discover Date opens once enough people in NYC have
                  opted in. We&apos;ll let you know.
                </Text>
              </View>
            ) : null}
            <View className="mt-4 gap-3">
              {DECK_TEMPLATES.map((t) => (
                <DateDeckCard key={t.id} template={t} disabled={!DISCOVER_DATE_LIVE} />
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
