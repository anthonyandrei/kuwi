# Use Expo for the PWA client

Superseded: 2026-12-12 for the online replacement by
[ADR-0009](0009-build-the-online-replacement-with-nextjs.md). The shipped local
app remains Expo-based during the staged migration.

Accepted: 2026-11-07

Use Expo, React Native Web, Expo Router, and Reanimated for Kuwi's PWA. Anthony
accepted this stack because it matches Tarsi's shipped web client and can
express the recovered layout and motion rules. PWA installation, offline
startup, and browser storage still require explicit implementation. This does
not commit to native delivery or establish permission to reuse Tarsi's code.
