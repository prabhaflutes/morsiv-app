/**
 * Centralized human-friendly Firebase Auth & Firestore error formatter.
 * Ensures users never see raw `Firebase: Error (auth/...)` strings.
 */
export function formatFirebaseError(err: unknown): string {
  if (!err) return 'Something went wrong. Please try again.';

  const maybeObj = err as { code?: string; message?: string };
  const code = (maybeObj.code || '').toLowerCase();
  const rawMessage = (maybeObj.message || (typeof err === 'string' ? err : '')).trim();
  const lowerMsg = rawMessage.toLowerCase();

  // Auth error codes
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please double-check and try again.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Please use at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts right now. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error — please check your internet connection and retry.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Allow popups and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was canceled before finishing.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Console → Authentication → Authorized domains.';
    case 'auth/requires-recent-login':
      return 'For security, please sign out, sign back in, and retry this action.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Authentication yet.';
    case 'auth/missing-password':
      return 'Please enter your password.';
    case 'auth/invalid-api-key':
      return 'Firebase configuration looks invalid. Check your environment keys.';
    case 'permission-denied':
      return 'You do not have permission to make this change.';
    case 'unavailable':
      return 'Service temporarily unavailable. Check your connection and try again.';
    case 'resource-exhausted':
      return 'Request limit reached. Please try again in a moment.';
    case 'not-found':
      return 'The requested item could not be found.';
    case 'already-exists':
      return 'That entry already exists.';
    case 'failed-precondition':
      return 'This action could not be completed right now. Please refresh and retry.';
    default:
      break;
  }

  // Native Google Sign-In & Credential Manager common debug build issues
  if (
    lowerMsg.includes('10:') ||
    lowerMsg.includes('developer_error') ||
    lowerMsg.includes('default_web_client_id') ||
    lowerMsg.includes('id token') ||
    lowerMsg.includes('google-services') ||
    lowerMsg.includes('no credentials available')
  ) {
    return 'Native Google Sign-In is not configured for this debug build yet. Use Email & Password, or add google-services.json and your SHA-1 fingerprint in Firebase Console.';
  }

  if (lowerMsg.includes('network') || lowerMsg.includes('offline')) {
    return 'You appear to be offline. Please check your internet connection.';
  }

  if (lowerMsg.includes('firebase: error')) {
    const match = rawMessage.match(/\((auth\/[a-z-]+)\)/i);
    if (match?.[1]) {
      return formatFirebaseError({ code: match[1] });
    }
    return 'Authentication error. Please try again.';
  }

  if (lowerMsg.includes('cancel')) {
    return 'Action canceled.';
  }

  return rawMessage || 'Something went wrong. Please try again.';
}
