import type { Timestamp } from 'firebase/firestore';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { deletePost, setLiked, watchLiked } from '@/data/posts';
import type { PostDoc, WithId } from '@/data/types';
import { useLive } from '@/data/useLive';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { recordActivity } from '@/services/scoring';
import { Avatar, Body, Card, Ghost, Icon, Row, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

function timeAgo(ts: Timestamp | undefined): string {
  if (!ts) return '';
  const s = (Date.now() - ts.toMillis()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function PostCard({ post }: { post: WithId<PostDoc> }) {
  const { uid, profile } = useSignedIn();
  const liked = useLive(`${post.id}/${uid}`, watchLiked(post.id, uid), false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleLike = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = !liked.data;
      await setLiked(post.id, uid, next);
      if (next) await recordActivity(uid, { type: 'post_liked', meta: { postId: post.id } }, profile?.badges ?? []);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    try {
      await deletePost(post.id);
    } catch (e) {
      setError(friendlyError(e));
      setConfirming(false);
    }
  };

  return (
    <Card>
      <Row gap={S.md}>
        <Avatar letter={post.authorAvatar} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{post.authorName}</Text>
          <Small>{timeAgo(post.createdAt)}</Small>
        </View>
        {post.authorId === uid && <Ghost small label={confirming ? 'Tap to delete' : 'Delete'} onPress={remove} />}
      </Row>
      {post.text ? <Body>{post.text}</Body> : null}
      {post.image && <Image source={{ uri: post.image }} style={styles.image} resizeMode="cover" />}
      {error && <Small style={{ color: C.acc }}>{error}</Small>}
      <Pressable onPress={toggleLike} disabled={busy} accessibilityRole="button" accessibilityLabel={liked.data ? 'Unlike' : 'Like'} style={styles.like}>
        <Icon
          name={liked.data ? { ios: 'heart.fill', android: 'favorite', web: 'favorite' } : { ios: 'heart', android: 'favorite_border', web: 'favorite_border' }}
          color={liked.data ? C.acc : C.ink}
          size={20}
        />
        <Text style={styles.likes}>{post.likeCount}</Text>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 15, color: C.ink, fontWeight: '500' },
  image: { width: '100%', aspectRatio: 4 / 3, borderRadius: 6, backgroundColor: C.soft },
  like: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
  likes: { fontSize: 14, color: C.ink, fontVariant: ['tabular-nums'] },
});
