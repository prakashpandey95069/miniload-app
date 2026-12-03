# MiniLoad Android & iOS Packaging Guide

MiniLoad works immediately on both **Android** and **iOS** as an installable standalone app (PWA) directly from Chrome or Safari via the **Get App / Install App** button in the top bar.

If you also want to publish native binaries to the **Google Play Store (`.aab` / `.apk`)** and **Apple App Store (`.ipa`)**, this project includes `capacitor.config.json` ready for Capacitor:

## 1. Point the frontend to your live backend URL

Set `VITE_API_URL` (e.g., `https://your-miniload-domain.com`) before building the frontend bundle:

```bash
VITE_API_URL=https://your-miniload-domain.com npm run build
```

## 2. Add Android & iOS native projects (on your local machine)

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap add ios
npx cap sync
```

## 3. Build & ship

- **Android (Google Play)**: `npx cap open android` → Build signed `.aab` / `.apk` in Android Studio.
- **iOS (App Store / TestFlight)**: `npx cap open ios` → Configure signing & Archive in Xcode (macOS required).
