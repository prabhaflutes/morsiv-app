import admin from 'firebase-admin';

/**
 * Vercel Serverless Function: POST /api/call-ack
 * --------------------------------------------
 * Called by native Android MorsivFirebaseMessagingService the moment a background
 * incoming_call FCM wake arrives, flipping calls/{callId} from `calling` -> `ringing`
 * and stamping `calleeAckAt` even while the app UI was killed.
 */

function getAdminApp() {
  if (admin.apps.length > 0) return admin.app();
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON env var is not configured.');
  return admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(raw) as admin.ServiceAccount),
  });
}

interface ReqLike {
  method?: string;
  body?: { callId?: string; calleeUid?: string };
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
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    getAdminApp();
    const { callId, calleeUid } = req.body ?? {};
    if (!callId) {
      res.status(400).json({ error: 'callId required' });
      return;
    }

    const db = admin.firestore();
    const ref = db.doc(`calls/${callId}`);
    const snap = await ref.get();
    if (!snap.exists) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    const data = snap.data();
    if (calleeUid && data?.calleeId && data.calleeId !== calleeUid) {
      res.status(403).json({ error: 'Callee mismatch' });
      return;
    }
    if (data?.status === 'calling') {
      await ref.update({
        status: 'ringing',
        calleeAckAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
    res.status(200).json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error)?.message || 'Ack failed' });
  }
}
