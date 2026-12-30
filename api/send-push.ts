import admin from 'firebase-admin';

/**
 * Vercel Serverless Function: POST /api/send-push
 * ---------------------------------------------
 * Sends high-priority Android data-only FCM messages using firebase-admin.
 * Requires Vercel env var: FIREBASE_SERVICE_ACCOUNT_JSON
 *
 * Security:
 * - Verifies caller's Firebase ID token from `Authorization: Bearer <idToken>`.
 * - Reads `users/{targetUid}/privateVault/pushTokens` strictly server-side.
 * - Automatically prunes invalid / unregistered FCM tokens.
 */

function getAdminApp() {
  if (admin.apps.length > 0) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON env var is not configured.');
  }
  const serviceAccount = JSON.parse(raw) as admin.ServiceAccount;
  return admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

interface ReqLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: {
    targetUid?: string;
    type?: 'message' | 'incoming_call' | 'call_cancel' | 'social';
    title?: string;
    body?: string;
    data?: Record<string, string>;
  };
}

interface ResLike {
  setHeader: (k: string, v: string) => void;
  status: (code: number) => ResLike;
  json: (payload: unknown) => void;
  end: () => void;
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    getAdminApp();
    const authHeader = String(req.headers.authorization ?? '');
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Firebase ID token' });
      return;
    }
    const idToken = authHeader.slice(7).trim();
    const decoded = await admin.auth().verifyIdToken(idToken);

    const payload = req.body ?? {};
    const { targetUid, type, title, body, data } = payload;
    if (!targetUid || !type) {
      res.status(400).json({ error: 'targetUid and type are required' });
      return;
    }

    const db = admin.firestore();
    const tokenDocRef = db.doc(`users/${targetUid}/privateVault/pushTokens`);
    const tokenSnap = await tokenDocRef.get();
    const tokens: string[] = tokenSnap.exists
      ? Array.isArray(tokenSnap.data()?.tokens)
        ? (tokenSnap.data()?.tokens as string[])
        : []
      : [];

    if (tokens.length === 0) {
      res.status(200).json({ sent: 0, reason: 'no_tokens' });
      return;
    }

    const stringData: Record<string, string> = {
      type: String(type),
      title: String(title ?? 'Morsiv'),
      body: String(body ?? ''),
      senderUid: decoded.uid,
      ...(data ?? {}),
    };

    const ttlMs = type === 'incoming_call' || type === 'call_cancel' ? 45_000 : 86_400_000;

    const result = await admin.messaging().sendEachForMulticast({
      tokens,
      data: stringData,
      android: {
        priority: 'high',
        ttl: ttlMs,
      },
    });

    // Prune invalid / unregistered tokens automatically
    const badTokens: string[] = [];
    result.responses.forEach((resp, idx) => {
      if (!resp.success) {
        const code = resp.error?.code ?? '';
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token'
        ) {
          badTokens.push(tokens[idx]);
        }
      }
    });

    if (badTokens.length > 0) {
      const remaining = tokens.filter((t) => !badTokens.includes(t));
      await tokenDocRef.set({ tokens: remaining, updatedAt: Date.now() }, { merge: true });
      if (remaining.length === 0) {
        await db.doc(`users/${targetUid}`).set({ hasPushEnabled: false }, { merge: true });
      }
    }

    res.status(200).json({
      sent: result.successCount,
      failed: result.failureCount,
      pruned: badTokens.length,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'Push send failed' });
  }
}
