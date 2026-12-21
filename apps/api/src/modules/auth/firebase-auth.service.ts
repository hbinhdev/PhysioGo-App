import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  provider: 'GOOGLE' | 'EMAIL_OTP' | 'FIREBASE';
}

@Injectable()
export class FirebaseAuthService {
  private app: App | null = null;

  constructor(private config: ConfigService) {}

  private getApp(): App {
    if (this.app) return this.app;

    const existing = getApps()[0];
    if (existing) {
      this.app = existing;
      return existing;
    }

    const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
    const clientEmail = this.config.get<string>('FIREBASE_CLIENT_EMAIL');
    const rawKey = this.config.get<string>('FIREBASE_PRIVATE_KEY');

    if (!projectId || !clientEmail || !rawKey) {
      throw new ServiceUnavailableException(
        'Firebase Auth is not configured on the server',
      );
    }

    this.app = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey: rawKey.replace(/\\n/g, '\n'),
      }),
    });
    return this.app;
  }

  async verifyIdToken(idToken: string): Promise<VerifiedFirebaseIdentity> {
    const app = this.getApp();
    let decoded: DecodedIdToken;
    try {
      decoded = await getAuth(app).verifyIdToken(idToken, true);
    } catch {
      throw new UnauthorizedException('Invalid or expired Firebase ID token');
    }

    if (!decoded.email || decoded.email_verified !== true) {
      throw new UnauthorizedException(
        'Firebase account must include a verified email address',
      );
    }

    const signInProvider = decoded.firebase?.sign_in_provider ?? '';
    const provider: VerifiedFirebaseIdentity['provider'] =
      signInProvider === 'google.com'
        ? 'GOOGLE'
        : signInProvider === 'password' || signInProvider === 'emailLink'
          ? 'EMAIL_OTP'
          : 'FIREBASE';

    return {
      uid: decoded.uid,
      email: decoded.email.toLowerCase().trim(),
      provider,
    };
  }
}

