# Ghostiee Android — v1.1.0

Android-first Expo / React Native application for Ghostiee.net.

## Included in this source build
- Dark Ghostiee branded UI and navigation
- Home, chat threads, local chat history, search and delete
- Normal, Auto, Image, Video, Deep Research and Voice task modes
- Create Studio and locally saved prompt library
- File and image picker entry points
- Plugin Store with 12 on-device utilities
- Public no-login connector catalogue
- Small Node.js backend scaffold with server-side provider adapter registry

## Important current limitations
- AI provider adapters are intentionally unconfigured. Chat does not fabricate assistant answers.
- Image/video generation, voice, deep-research orchestration, authentication, subscriptions, cloud sync and live connector execution still require implementation and/or service configuration.
- The public connector catalogue is informational in this build; it does not claim that every listed endpoint is already wired into the UI.
- No APK has been built or device-tested in this environment.

## Build requirements
- Node.js 22+
- Android SDK (platform-tools, build-tools and Android platform)
- Expo SDK 54 dependencies installed

Install dependencies with `npm install`, then run `npx expo prebuild --platform android` and `npx expo run:android`.

For a signed release APK, configure Android release signing and run `cd android && ./gradlew assembleRelease`.

## Backend
Run `cd server && npm start`. Set provider secrets only as server environment variables. Never embed provider API keys in the Android app.
