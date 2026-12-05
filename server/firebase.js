import { applicationDefault, cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const encodedAccount = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
const credential = encodedAccount
  ? cert(JSON.parse(Buffer.from(encodedAccount, 'base64').toString('utf8').replace(/^\uFEFF/, '')))
  : applicationDefault();

const app = initializeApp({ credential, projectId: process.env.FIREBASE_PROJECT_ID });

export const auth = getAuth(app);
export const db = getFirestore(app);
