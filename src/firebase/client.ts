import { initializeApp, type FirebaseApp } from 'firebase/app'
import {
  CustomProvider,
  initializeAppCheck,
  ReCaptchaV3Provider,
} from 'firebase/app-check'
import type { AppCheckMode } from '../types'

const env = import.meta.env

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID,
}

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
)

export const firebaseApp: FirebaseApp | null = isFirebaseConfigured
  ? initializeApp(firebaseConfig)
  : null

export const cloudModel =
  env.VITE_CLOUD_MODEL?.trim() || 'gemini-3.8-flash'

type AppCheckGlobal = {
  FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string
  __clearledgerAppCheckMode?: AppCheckMode
}

const globalScope = globalThis as unknown as AppCheckGlobal
// The SDK reads self.FIREBASE_APPCHECK_DEBUG_TOKEN (same object as globalThis
// in the side panel and on the web).
const debugScope = (
  typeof self !== 'undefined' ? self : globalThis
) as unknown as AppCheckGlobal
const isExtensionRuntime =
  typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id)

let appCheckMode: AppCheckMode = isFirebaseConfigured ? 'off' : 'not-configured'

export function initAppCheck(): AppCheckMode {
  if (globalScope.__clearledgerAppCheckMode) {
    appCheckMode = globalScope.__clearledgerAppCheckMode
    return appCheckMode
  }

  if (!firebaseApp) {
    appCheckMode = 'not-configured'
    globalScope.__clearledgerAppCheckMode = appCheckMode
    return appCheckMode
  }

  const siteKey = env.VITE_RECAPTCHA_SITE_KEY?.trim()
  const debugToken = env.VITE_APPCHECK_DEBUG_TOKEN?.trim()

  // In debug mode the SDK exchanges the debug token itself and never calls the
  // configured provider. A throwing CustomProvider makes that contract explicit
  // and avoids loading reCAPTCHA's remote script inside a Manifest V3 extension.
  const debugOnlyProvider = new CustomProvider({
    getToken: async () => {
      throw new Error(
        'App Check is in debug mode but the debug provider was called. Set VITE_APPCHECK_DEBUG_TOKEN or a reCAPTCHA v3 site key.',
      )
    },
  })

  const useDebugToken = isExtensionRuntime
    ? Boolean(debugToken)
    : import.meta.env.DEV

  if (useDebugToken) {
    // Set the debug token before initializeAppCheck(). The SDK exchanges it
    // instead of running reCAPTCHA.
    debugScope.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken || true
    initializeAppCheck(firebaseApp, {
      provider: debugOnlyProvider,
      isTokenAutoRefreshEnabled: true,
    })
    appCheckMode = 'debug'
  } else if (!isExtensionRuntime && siteKey) {
    // reCAPTCHA v3 cannot load in a Manifest V3 extension, so the extension
    // only uses the debug provider (configured above).
    initializeAppCheck(firebaseApp, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    })
    appCheckMode = 'recaptcha'
  } else {
    appCheckMode = 'off'
  }

  globalScope.__clearledgerAppCheckMode = appCheckMode
  return appCheckMode
}

export function getAppCheckMode(): AppCheckMode {
  return appCheckMode
}

initAppCheck()
