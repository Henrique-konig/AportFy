// Firebase Admin compartilhado pelas funções do servidor (credencial na variável FIREBASE_SERVICE_ACCOUNT).
import { initializeApp, cert, getApps } from "firebase-admin/app";

export function adminApp() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT não configurada.");
  return initializeApp({ credential: cert(JSON.parse(raw)) });
}
