# Privacy Policy — Morsiv

**Effective date:** December 29, 2026  
**App name:** Morsiv (`app.morsiv.android`)  
**Website:** https://morsiv-app.vercel.app

## 1. Overview
Morsiv is a messaging, live Co-Scroll feed, and shareable Dual-Mode Virtual Library app designed around **phone-number-free public identity**. This Privacy Policy explains what information Morsiv collects, how it is used, and how you can delete your account and data.

## 2. Information We Collect
- **Authentication Credentials (Private):** When you sign in using **Continue with Google** or **Email & Password**, Firebase Authentication processes your email address, Google profile name, and authentication tokens solely to verify your identity and keep you signed in.
- **Zero Phone Numbers:** Morsiv does not collect, require, or store mobile phone numbers.
- **Public Morsiv Profile:** During onboarding, you choose a display name, unique `@username`, optional short bio, and optional avatar image (compressed on-device before upload). Morsiv generates a random 6-digit `#ID`. Your email address is **never** written into public Firestore documents (`users/{uid}`) or shown to other users.
- **User Content:** Messages, voice-note metadata, friend requests, shared shelves, synced library groups, open library submissions, feed posts (marked `public` or `private`), likes, and comments are stored in Google Cloud Firestore so your devices and invited collaborators stay synced.

## 3. How We Use Information
- To authenticate your account and protect access with Firestore Security Rules.
- To let friends discover you by display name, `@username`, or 6-digit `#ID`.
- To deliver real-time messaging, multi-person library sync, open libraries, and live Co-Scroll sessions.
- To enforce privacy controls (for example, automatically hiding `private` posts during shared Co-Scroll sessions).

## 4. Third-Party Services
Morsiv uses:
- **Google Firebase Authentication** (Google Sign-In and Email/Password authentication).
- **Google Cloud Firestore** (real-time database hosting).

Morsiv does **not** sell your personal data, display third-party advertising networks, or share your email address with other users.

## 5. Data Retention & Account Deletion
You can permanently delete your account directly inside the Morsiv app at any time:
1. Open the **Chats** or **Search** tab and tap your **My Morsiv ID** / QR card.
2. Tap **Delete Account** and confirm.

Deleting your account removes your Firebase Authentication account, your public `users/{uid}` profile document, and releases your reserved `usernames/{handle}` entry immediately.

## 6. Children's Privacy
Morsiv is not directed toward children under 13, and we do not knowingly collect personal information from children under 13.

## 7. Security
All network communication uses HTTPS/TLS. Android mixed content (`http://` inside WebView) is disabled. Firestore Security Rules restrict access so authenticated users can only modify their own profiles, shelves, and authorized shared spaces.

## 8. Changes & Contact
We may update this Privacy Policy as Morsiv evolves (such as when adding WebRTC voice/video signaling). Updates will be posted in this repository and at https://morsiv-app.vercel.app.

For privacy or data-deletion questions, open an issue at https://github.com/prabhaflutes/morsiv-app/issues.
