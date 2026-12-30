import {
  getAuthInstance,
  initializeFirebase,
  firebaseStatus,
  getDb,
} from './firebase-config.js';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { config } from '../../config/app.config.js';

// Helper function to check if Firebase is available
const checkFirebaseAvailability = () => {
  initializeFirebase();
  if (!firebaseStatus.isInitialized || !firebaseStatus.canUseAuth) {
    const error = 'Firebase is not available. Running in local-only mode.';
    console.warn(error);
    return { available: false, error };
  }
  return { available: true };
};

// Simple in-memory rate limiter
const rateLimitStore = new Map();

function checkRateLimit(email, maxAttempts = 5, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const key = email.toLowerCase().trim();
  const record = rateLimitStore.get(key);

  if (!record) {
    rateLimitStore.set(key, { attempts: 1, firstAttempt: now });
    return { allowed: true };
  }

  if (now - record.firstAttempt > windowMs) {
    // Reset window
    rateLimitStore.set(key, { attempts: 1, firstAttempt: now });
    return { allowed: true };
  }

  if (record.attempts >= maxAttempts) {
    return {
      allowed: false,
      error: 'Too many attempts. Please try again later.',
    };
  }

  record.attempts++;
  return { allowed: true };
}

function clearRateLimit(email) {
  const key = email.toLowerCase().trim();
  rateLimitStore.delete(key);
}

// localStorage key holding the uid of the last signed-in user. It lets
// getUserId() resolve synchronously during the Firebase auth warm-up window
// (which can last seconds, or stall entirely when offline) so local-first
// reads — e.g. tag/label categories filtered by userId — work immediately.
const LAST_UID_KEY = 'last_known_uid';
const GUEST_SESSION_KEY = 'guest_session';

export const AuthService = {
  user: null,
  initialized: false,
  // 'unknown' until the first onAuthStateChanged emission resolves.
  // 'authenticated' | 'guest' | 'signed-out' | 'local-only' afterwards.
  authState: 'unknown',
  // Incremented on every identity transition (login, logout, uid change,
  // guest switch). Async cloud work captures it and discards stale results.
  sessionEpoch: 0,
  // Live Firebase User (prototype intact). `user` stays a frozen snapshot
  // for UI consumers; never expose this reference for mutation.
  _firebaseUser: null,

  _signedOutState() {
    if (this.isGuestSession()) return 'guest';
    return config.localMode ? 'local-only' : 'signed-out';
  },

  _applyAuthUser(user) {
    const prevUid = this._firebaseUser?.uid ?? null;
    const nextUid = user?.uid ?? null;
    this._firebaseUser = user;
    // Make user object read-only to prevent manipulation
    this.user = user ? Object.freeze({ ...user }) : null;
    if (prevUid !== nextUid) this.sessionEpoch++;
    this.authState = user ? 'authenticated' : this._signedOutState();
  },

  /**
   * Live UID, only when Firebase has confirmed the current identity.
   * Returns null while authState is 'unknown' and for guest/local/signed-out
   * sessions — safe to gate every cloud call on this.
   */
  getConfirmedUid() {
    if (this.authState !== 'authenticated' || !this.user) return null;
    if (!firebaseStatus.isInitialized) return null;
    try {
      const current = getAuthInstance()?.currentUser;
      return current && current.uid === this.user.uid ? current.uid : null;
    } catch {
      return null;
    }
  },

  async init(onAuthStateChange) {
    // Check Firebase availability first
    const firebaseCheck = checkFirebaseAvailability();
    if (!firebaseCheck.available) {
      console.warn('AuthService initialized in local-only mode');
      this._applyAuthUser(null);
      this.initialized = true;
      if (onAuthStateChange) await onAuthStateChange(null);
      return null;
    }

    return new Promise(resolve => {
      onAuthStateChanged(getAuthInstance(), async user => {
        this._applyAuthUser(user);

        // Persist the uid so local reads keep working while auth is
        // resolving on the next cold start (notably when offline).
        try {
          if (user?.uid) {
            localStorage.setItem(LAST_UID_KEY, user.uid);
          } else if (!localStorage.getItem('auth_hint')) {
            // Signed out for real (no returning-user hint): drop the fallback
            localStorage.removeItem(LAST_UID_KEY);
          }
        } catch (err) {
          console.warn('[AuthService] Failed to persist last known uid:', err);
        }

        this.initialized = true;
        if (onAuthStateChange) await onAuthStateChange(this.user);
        resolve(this.user);
      });
    });
  },

  async _updateUserProfile(user) {
    if (!user) return;

    // Check Firebase availability
    const firebaseCheck = checkFirebaseAvailability();
    if (!firebaseCheck.available) return;

    try {
      const userRef = doc(getDb(), 'users', user.uid);
      await setDoc(
        userRef,
        {
          email: user.email,
          displayName: user.displayName,
          photoURL: user.photoURL,
          lastLogin: serverTimestamp(),
          metadata: {
            creationTime: user.metadata?.creationTime,
            lastSignInTime: user.metadata?.lastSignInTime,
          },
        },
        { merge: true }
      );
    } catch (error) {
      console.warn(
        '[AuthService] Failed to update user profile in Firestore:',
        error
      );
      // Don't throw, just log. This is a background enhancement.
    }
  },

  async login(email, password) {
    // Check Firebase availability first
    const firebaseCheck = checkFirebaseAvailability();
    if (!firebaseCheck.available) {
      return {
        user: null,
        error: firebaseCheck.error,
        localMode: true,
      };
    }

    try {
      // Check rate limit
      const rateLimitStatus = checkRateLimit(email);
      if (!rateLimitStatus.allowed) {
        return {
          success: false,
          error: rateLimitStatus.error,
        };
      }

      const userCredential = await signInWithEmailAndPassword(
        getAuthInstance(),
        email,
        password
      );
      this._applyAuthUser(userCredential.user);
      localStorage.setItem('auth_hint', 'true');

      // Clear rate limit on successful login
      clearRateLimit(email);

      this._updateUserProfile(this.user).catch(error =>
        console.warn('[AuthService] Profile update failed:', error)
      );

      return { user: this.user, error: null };
    } catch (error) {
      // Persist error to localStorage for debugging after page refresh
      localStorage.setItem(
        'last_auth_error',
        JSON.stringify({
          code: error.code,
          timestamp: new Date().toISOString(),
        })
      );

      // Return sanitized error message to user
      let message =
        'Authentication failed. Please check your credentials and try again.';
      if (
        error.code === 'auth/wrong-password' ||
        error.code === 'auth/user-not-found'
      ) {
        message = 'Invalid email or password.';
      } else if (error.code === 'auth/too-many-requests') {
        message = 'Too many failed attempts. Please try again later.';
      } else if (error.code === 'auth/invalid-email') {
        message = 'Please enter a valid email address.';
      } else if (error.code === 'auth/user-disabled') {
        message = 'Account has been disabled. Please contact support.';
      } else {
        // Log unexpected errors for security monitoring
        console.warn('[AuthService] Unexpected login error:', error.code);
      }

      return {
        user: null,
        error: message,
      };
    }
  },

  async signup(email, password) {
    // Check Firebase availability first
    const firebaseCheck = checkFirebaseAvailability();
    if (!firebaseCheck.available) {
      return {
        user: null,
        error: firebaseCheck.error,
        localMode: true,
      };
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(
        getAuthInstance(),
        email,
        password
      );
      this._applyAuthUser(userCredential.user);
      localStorage.setItem('auth_hint', 'true');

      this._updateUserProfile(this.user).catch(error =>
        console.warn('[AuthService] Profile update failed:', error)
      );

      return { user: this.user, error: null };
    } catch (error) {
      // Persist error to localStorage for debugging after page refresh
      localStorage.setItem(
        'last_auth_error',
        JSON.stringify({
          code: error.code,
          timestamp: new Date().toISOString(),
        })
      );

      // Return sanitized error message to user
      let message = 'Account creation failed. Please try again.';
      if (error.code === 'auth/email-already-in-use') {
        message = 'This email address is already in use.';
      } else if (error.code === 'auth/invalid-email') {
        message = 'Please enter a valid email address.';
      } else if (error.code === 'auth/weak-password') {
        message =
          'The password is too weak. Please choose a stronger password.';
      } else if (error.code === 'auth/too-many-requests') {
        message = 'Too many requests. Please try again later.';
      } else if (error.code === 'auth/operation-not-allowed') {
        message =
          'Email/password accounts are not enabled. Please contact support.';
      } else {
        // Log unexpected errors for security monitoring
        console.warn('[AuthService] Unexpected signup error:', error.code);
      }

      return {
        user: null,
        error: message,
      };
    }
  },

  async loginWithGoogle() {
    // Check Firebase availability first
    const firebaseCheck = checkFirebaseAvailability();
    if (!firebaseCheck.available) {
      return {
        user: null,
        error: firebaseCheck.error,
        localMode: true,
      };
    }

    // Additional safety check for auth instance
    if (!getAuthInstance()) {
      const error =
        'Firebase Auth instance is not available. Please refresh the page.';
      console.error('[AuthService] Auth instance is null:', error);
      localStorage.setItem(
        'last_auth_error',
        JSON.stringify({
          code: 'auth/not-initialized',
          timestamp: new Date().toISOString(),
        })
      );
      return { user: null, error };
    }

    try {
      const provider = new GoogleAuthProvider();
      const userCredential = await signInWithPopup(getAuthInstance(), provider);
      this._applyAuthUser(userCredential.user);
      localStorage.setItem('auth_hint', 'true');

      this._updateUserProfile(this.user).catch(error =>
        console.warn('[AuthService] Profile update failed:', error)
      );

      return { user: this.user, error: null };
    } catch (error) {
      // Log full error for debugging but return sanitized message
      console.warn(
        '[AuthService] Google login error:',
        error.code,
        error.message
      );

      // Persist error to localStorage for debugging after page refresh
      localStorage.setItem(
        'last_auth_error',
        JSON.stringify({
          code: error.code,
          timestamp: new Date().toISOString(),
        })
      );

      let message = 'Google authentication failed. Please try again.';
      if (error.code === 'auth/popup-closed-by-user') {
        message = 'Sign-in popup was closed before completion.';
      } else if (error.code === 'auth/popup-blocked') {
        message =
          'Sign-in popup was blocked by the browser. Please allow popups.';
      } else if (error.code === 'auth/cancelled-popup-request') {
        message = 'Sign-in was cancelled.';
      }

      return { user: null, error: message };
    }
  },

  async _resetSession(reason) {
    try {
      const { SessionResetCoordinator } = await import('./session-reset.js');
      await SessionResetCoordinator.reset(reason);
    } catch (error) {
      console.warn('[AuthService] Session reset failed:', error);
    }
  },

  async logout() {
    // Check Firebase availability first
    const firebaseCheck = checkFirebaseAvailability();
    if (!firebaseCheck.available) {
      console.warn('Logout called in local-only mode');
      this._applyAuthUser(null);
      localStorage.removeItem('auth_hint');
      localStorage.removeItem(LAST_UID_KEY);
      await this._resetSession('logout');
      return;
    }

    try {
      await signOut(getAuthInstance());
      this._applyAuthUser(null);
      localStorage.removeItem('auth_hint');
      localStorage.removeItem(LAST_UID_KEY);
      await this._resetSession('logout');
    } catch (error) {
      console.error('Logout failed', error);
    }
  },

  isAuthenticated() {
    return !!this.user;
  },

  startGuestSession() {
    localStorage.setItem(GUEST_SESSION_KEY, 'true');
    localStorage.removeItem('auth_hint');
    localStorage.removeItem(LAST_UID_KEY);
    if (this._firebaseUser) {
      // Switching to guest while signed in must drop the Firebase session —
      // otherwise cloud calls would keep running under the previous uid.
      signOut(getAuthInstance()).catch(error =>
        console.warn('[AuthService] Guest-switch sign-out failed:', error)
      );
      this._applyAuthUser(null);
    } else {
      this.authState = 'guest';
      this.sessionEpoch++;
    }
    // Fire-and-forget; callers that navigate immediately should also await
    // SessionResetCoordinator.reset('guest') first (deduplicated internally).
    void this._resetSession('guest');
  },

  /**
   * Full guest entry: mark the session, then await the deduplicated session
   * reset so callers can navigate without flashing the previous user's data.
   */
  async enterGuestSession() {
    this.startGuestSession();
    await this._resetSession('guest');
  },

  isGuestSession() {
    return localStorage.getItem(GUEST_SESSION_KEY) === 'true';
  },

  clearGuestSession() {
    localStorage.removeItem(GUEST_SESSION_KEY);
  },

  hasAuthHint() {
    return localStorage.getItem('auth_hint') === 'true';
  },

  getUserId() {
    if (this.user) return this.user.uid;

    // Offline / cold-start fallback: while Firebase auth is still resolving
    // (or stalled without network), `this.user` is null and every userId-filtered
    // local read (tag categories, budgets, IDOR checks) would come back empty.
    // Returning the persisted uid keeps local data usable immediately; it is
    // cleared on logout and overwritten whenever a different user signs in.
    try {
      return localStorage.getItem(LAST_UID_KEY) || null;
    } catch {
      return null;
    }
  },

  getUserEmail() {
    return this.user ? this.user.email : null;
  },

  async resetPassword(email) {
    // Check Firebase availability first
    const firebaseCheck = checkFirebaseAvailability();
    if (!firebaseCheck.available) {
      return {
        error: firebaseCheck.error,
        localMode: true,
      };
    }

    try {
      await sendPasswordResetEmail(getAuthInstance(), email);

      return { error: null };
    } catch (error) {
      // Persist error to localStorage for debugging after page refresh
      localStorage.setItem(
        'last_auth_error',
        JSON.stringify({
          code: error.code,
          timestamp: new Date().toISOString(),
        })
      );

      // Return sanitized error message to user
      let message = 'Password reset failed. Please try again.';
      if (error.code === 'auth/invalid-email') {
        message = 'Please enter a valid email address.';
      } else if (error.code === 'auth/user-not-found') {
        message =
          'If an account exists with this email, a password reset link has been sent.';
      } else if (error.code === 'auth/too-many-requests') {
        message = 'Too many requests. Please try again later.';
      } else {
        // Log unexpected errors for security monitoring
        console.warn(
          '[AuthService] Unexpected password reset error:',
          error.code
        );
      }

      return {
        error: message,
      };
    }
  },
};
