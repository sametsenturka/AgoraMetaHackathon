/** Turns Firebase error codes into a sentence a person can act on. */
export function friendlyError(e: unknown): string {
  const code = typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
  if (code.startsWith('auth/api-key-not-valid') || code === 'auth/invalid-api-key') {
    return 'The Firebase settings in mobile/.env are invalid. Copy them again from Firebase console → Project settings → Your apps, then restart with npx expo start -c.';
  }
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Wrong email or password.';
    case 'auth/invalid-email':
      return 'That email address doesn\'t look valid.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Sign in.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'This sign-in method is off. Turn it on in Firebase console → Authentication → Sign-in method.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return "Could not reach Firebase. Check your internet connection.";
    case 'permission-denied':
      return 'Firestore rejected the request. Publish firestore.rules in Firebase console → Firestore → Rules.';
    default:
      // A fetch outside services/api.ts: React Native says "Network request failed", browsers "Failed to fetch".
      if (e instanceof TypeError && /network request failed|failed to fetch|load failed/i.test(e.message)) {
        return 'Could not connect. Check your internet connection.';
      }
      return e instanceof Error ? e.message : 'Something went wrong.';
  }
}
