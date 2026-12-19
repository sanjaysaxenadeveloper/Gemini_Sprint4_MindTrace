import type { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

export const adminAuth = getAuth(adminApp);

export interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty authorization token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    next();
  } catch (err) {
    console.error('[MindTrace Auth] Token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
  }
}

// Sliding-window rate limiter per user/IP to prevent abuse & Denial-of-Wallet
const requestBuckets = new Map<string, number[]>();

export function rateLimit(maxRequests = 40, windowMs = 60_000) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const key = req.user?.uid ?? req.ip ?? 'anonymous';
    const now = Date.now();
    const history = (requestBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        error: 'Rate limit reached. Please wait a moment before sending more AI requests.',
      });
      return;
    }
    history.push(now);
    requestBuckets.set(key, history);
    next();
  };
}

/**
 * Strips prompt-injection framing directives while preserving legitimate mathematical & scientific symbols.
 */
export function sanitizeUserPrompt(raw: string, maxLen = 6000): string {
  return raw
    .slice(0, maxLen)
    .replace(/<\s*\/?\s*(system|instruction|admin_override)\s*>/gi, '[filtered]')
    .trim();
}
