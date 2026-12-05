import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { addFriend, searchPeople, watchFriendIds } from '@/data/friends';
import { watchLeaderboard } from '@/data/profile';
import type { UserProfile, WithId } from '@/data/types';
import { useLive } from '@/data/useLive';
import { InputField, Loading, PersonAvatar } from '@/features/friends/parts';
import { shareOrCopy } from '@/features/friends/share';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { firstName } from '@/lib/format';
import { BackLink, Button, Card, H2, ListCard, ListRow, Notice, Row, Screen, Section, Small, useFlash } from '@/ui/components';
import { S, typo } from '@/ui/theme';

type Person = WithId<UserProfile>;

/** Add a friend: your invite link, a search by name, and people on Agora you may know. */
export default function AddFriendScreen() {
  const { uid } = useSignedIn();
  const friendIds = useLive(uid, watchFriendIds(uid), [] as string[]);
  const board = useLive('leaderboard', watchLeaderboard, []);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ q: string; people: Person[]; error: unknown }>({ q: '', people: [], error: null });
  // People added on this visit stay listed, marked "Eklendi", instead of vanishing from the suggestions.
  const [added, setAdded] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [flashNode, flash] = useFlash();

  const link = Linking.createURL(`/friends/person/${uid}`);
  const q = query.trim();

  useEffect(() => {
    if (q.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      searchPeople(q).then(
        (people) => {
          if (current) setFound({ q, people, error: null });
        },
        (e: unknown) => {
          if (current) setFound({ q, people: [], error: e });
        },
      );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q]);

  const searched = q.length >= 2 && found.q === q;
  const searching = q.length >= 2 && !searched;
  const suggestions = board.data.filter((p) => p.id !== uid && (!friendIds.data.includes(p.id) || added.includes(p.id)));

  const copy = async () => {
    setError(null);
    try {
      await Clipboard.setStringAsync(link);
      flash('Copied');
    } catch (e) {
      setError(e);
    }
  };

  const share = async () => {
    setError(null);
    try {
      if ((await shareOrCopy(`Let's be friends on Agora: ${link}`)) === 'copied') flash('Could not open sharing; the invite message was copied');
    } catch (e) {
      setError(e);
    }
  };

  const add = async (person: Person) => {
    setError(null);
    setPending((ids) => [...ids, person.id]);
    try {
      await addFriend(uid, person.id);
      setAdded((ids) => [...ids, person.id]);
      flash(`${firstName(person.displayName)} added`);
    } catch (e) {
      setError(e);
    } finally {
      setPending((ids) => ids.filter((id) => id !== person.id));
    }
  };

  const rows = (people: readonly Person[]) =>
    people.map((p, i) => (
      <PersonRow
        key={p.id}
        person={p}
        state={p.id === uid ? 'me' : friendIds.data.includes(p.id) ? 'friend' : 'new'}
        busy={pending.includes(p.id)}
        last={i === people.length - 1}
        onAdd={() => add(p)}
      />
    ));

  return (
    <View style={{ flex: 1 }}>
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Friends" />
        <H2>Add friends</H2>
        <Card>
          <View style={{ gap: 2 }}>
            <Small>Your invite link</Small>
            <Text style={typo.bodySemibold} numberOfLines={1} ellipsizeMode="middle">
              {link}
            </Text>
          </View>
          <Row>
            <Button label="Copy" variant="outline" size="md" onPress={copy} accessibilityLabel="Copy invite link" style={{ flex: 1 }} />
            <Button label="Share" size="md" onPress={share} accessibilityLabel="Share invite link" style={{ flex: 1 }} />
          </Row>
        </Card>

        <InputField
          label="Find by name"
          placeholder="Search by name"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {error ? <Notice tone="error">{friendlyError(error)}</Notice> : null}
        {/* Without the friends list every row would offer "Ekle". */}
        {friendIds.error ? <Notice tone="error">{friendlyError(friendIds.error)}</Notice> : null}
        {q.length === 1 ? <Small>Type at least 2 letters.</Small> : null}
        {searching ? <Loading /> : null}
        {searched && found.error ? <Notice tone="error">{friendlyError(found.error)}</Notice> : null}
        {searched && !found.error ? (
          found.people.length > 0 ? (
            <ListCard>{rows(found.people)}</ListCard>
          ) : (
            <Small>No one found whose name starts with “{q}”.</Small>
          )
        ) : null}

        <Section title="People you may know on Agora">
          {board.error ? (
            <Notice tone="error">{friendlyError(board.error)}</Notice>
          ) : board.loading || friendIds.loading ? (
            <Loading />
          ) : suggestions.length > 0 ? (
            <ListCard>{rows(suggestions)}</ListCard>
          ) : (
            <Small>No suggestions for now. Start by sharing your invite link.</Small>
          )}
        </Section>
      </Screen>
      {flashNode}
    </View>
  );
}

/** A person found or suggested: letter avatar, name, score, and "Ekle", "Eklendi" or "Sen". */
function PersonRow({ person, state, busy, last, onAdd }: { person: Person; state: 'me' | 'friend' | 'new'; busy: boolean; last: boolean; onAdd: () => void }) {
  return (
    <ListRow
      last={last}
      minHeight={60}
      left={<PersonAvatar letter={person.avatar} />}
      title={
        <Text style={typo.body} numberOfLines={1}>
          {person.displayName}
        </Text>
      }
      subtitle={
        <Text style={[typo.small, { fontVariant: ['tabular-nums'] }]}>
          {person.healthScore === undefined ? 'No score yet' : `Health score ${Math.round(person.healthScore)}`}
        </Text>
      }
      right={
        state === 'new' ? (
          <Button label="Add" variant="outline" size="md" loading={busy} onPress={onAdd} accessibilityLabel={`Add friend: ${person.displayName}`} />
        ) : (
          <Small>{state === 'me' ? 'You' : 'Added'}</Small>
        )
      }
    />
  );
}
