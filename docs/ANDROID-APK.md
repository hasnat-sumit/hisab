# Android APK (Capacitor)

This project has a Capacitor Android shell that opens the live HISAB site:
`https://hisab-psi-seven.vercel.app`.

The Android app does **not** bundle the Next.js server. It is a native WebView
that loads the deployed site, so the same database, authentication, and API
routes are used. The app needs an internet connection.

## What was added

| Path | Purpose |
| --- | --- |
| `capacitor.config.ts` | App id, app name, live URL, and offline fallback |
| `capacitor/www/` | Launch screen and offline fallback packaged with the app |
| `android/` | Generated Android Studio project |
| `assets/logo.png` | Source image for the Android icon and splash screen |
| `package.json` scripts | `android:sync`, `android:open`, `android:apk` |

Android package name: `app.hisab`  
App name: `হিসাব-Hisab`

## Requirements

- **Node.js 24 or newer** (Capacitor 9 requires Node 24)
- **Android Studio 2026.1.4 or newer**
- **Android SDK** with an API 37 platform
- Internet access for the app to load the live site

Android Studio installs its own JDK. You do not need a separate Java install.

## Build a debug APK

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy the latest local fallback files into the Android project:

   ```sh
   npm run android:sync
   ```

3. Build in one of these ways:

   - Open Android Studio and run the app:

     ```sh
     npm run android:open
     ```

   - Or build a debug APK from the terminal on Windows:

     ```sh
     npm run android:apk
     ```

     On macOS/Linux, run `./gradlew assembleDebug` inside `android/` instead.

4. The debug APK is written to:

   ```text
   android/app/build/outputs/apk/debug/app-debug.apk
   ```

## Build a signed APK for sharing or Google Play

1. Open the Android project with `npm run android:open`.
2. In Android Studio, choose **Build → Generate Signed App Bundle or APK**.
3. Choose **APK**, create or select a keystore, and finish the wizard.
4. Keep the keystore and its passwords safe. You need the same keystore for
   every future update to the app.

The package name `app.hisab` is permanent once the app is published.

## Change the live URL

Edit `server.url` in `capacitor.config.ts`, then run:

```sh
npm run android:sync
```

Rebuild the APK after changing it.

## Offline fallback

`capacitor/www/offline.html` is shown when the live site cannot load. It is
copied into the app by `npm run android:sync`. The app still cannot show money
records offline, because those come from the server.

## Icons and splash screen

The icon and splash images were generated from `assets/logo.png`. To regenerate
them after changing the logo:

```sh
npx capacitor-assets generate --android \
  --iconBackgroundColor '#000000' \
  --iconBackgroundColorDark '#000000' \
  --splashBackgroundColor '#000000' \
  --splashBackgroundColorDark '#000000'
```

## Known limitations

- **Google sign-in:** Google may block OAuth inside an embedded WebView. Email
  and password sign-in works. If Google sign-in is required, open the OAuth
  flow in an external browser or use a Trusted Web Activity instead.
- **Internet required:** the Android shell loads the deployed website. It is
  not an offline copy of the app.
- **Test on a real device:** check login, file upload, keyboard behaviour, and
  the Android back button before sharing the APK.

## Verification

The web project checks pass:

```sh
npm run typecheck
npm test
```

The APK itself was not built in this environment because Java and the Android
SDK are not installed here.
