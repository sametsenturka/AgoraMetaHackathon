import "server-only";
import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { ApiError } from "./errors.ts";

/**
 * The Admin SDK app, created once per process.
 * Verifying ID tokens needs only the project id; the service account (FIREBASE_CLIENT_EMAIL and
 * FIREBASE_PRIVATE_KEY) is needed later for Firestore writes. With FIREBASE_AUTH_EMULATOR_HOST set,
 * tokens from the Auth emulator are accepted.
 */
export function adminApp(): App {
  if (getApps().length > 0) return getApp();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) throw new ApiError(503, "NOT_CONFIGURED", "The Firebase project id is not set on the server.");
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  // Hosting panels store the key on one line with literal "\n".
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  return initializeApp(
    clientEmail && privateKey ? { projectId, credential: cert({ projectId, clientEmail, privateKey }) } : { projectId },
  );
}
