// Web has no contacts API, so the whole flow is native-only (see the spec).
// Existing as a separate file keeps expo-contacts out of the web bundle.
//
// Props mirror the native component so the two stay swappable.

type Props = {
  myUserId: string;
  onRequestSent?: () => void;
};

export default function FindFriendsFromContacts(_props: Props) {
  return null;
}
