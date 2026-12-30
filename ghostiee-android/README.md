# Ghostiee Android — v1.2.0

Android-first Expo / React Native application for Ghostiee.ai.

## Mobile app
- Dark branded Android interface with Home, Chat, Create, Library and Settings.
- Task modes: Auto, Normal, Image, Video, Voice and Deep Research.
- Local chat history and saved prompt library using AsyncStorage.
- API-aware chat client. It sends requests to the secure Ghostiee API only when an API base URL is configured.
- Provider names and provider credentials are not exposed in the mobile UI.

## Build a debug APK
Requirements: Node.js 22+, Java 17, Android SDK.

```bash
npm install
npx expo config --type public
npx tsc --noEmit
npx expo prebuild --platform android --clean
cd android
./gradlew assembleDebug
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

GitHub Actions runs the same validation and build sequence on pushes to the Android app or workflow. Download the APK from the successful workflow's Artifacts section.

## Configure live AI
Set `EXPO_PUBLIC_API_BASE_URL` at build time to the HTTPS base URL of the Ghostiee API. The app calls `POST /v1/chat` with `{ "message": "...", "mode": "Auto" }`.

The included Node API is only a scaffold. Provider adapters in `server/src/providers/registry.mjs` are currently unconfigured, so live AI generation, image/video generation, voice processing, deep-research orchestration, authentication, subscriptions, cloud sync and live connector execution are not yet available. Do not place provider API keys in the Android app.

## Verification status
An APK is not considered complete until the workflow produces a non-empty APK artifact. A successful JavaScript check alone is not proof of a successful Android build or device test.
