# LongevityHub mobile (Expo)

One role-based app for every user. Phase 1 covers:

- **Non-Member → Calon Member:** a one-question-per-screen onboarding (nama lengkap → tanggal lahir → jenis kelamin → Hub → nomor HP + email opsional → kata sandi) that signs up and submits the profile. If the profile submit did not go through, the member area shows the profile steps again.
- **Admin Hub = Admin CRM / Hub Lead (Verifikasi tab):** same permissions for both roles and the same features as the web dashboard: verification queue → detail (data, screening status, agreements) → Verifikasi or Tolak.
- **Dokter (Skrining tab):** screening queue with due dates (overdue highlighted) → Form Hasil Skrining (pemeriksaan & hasil, pertimbangan klinis, Hijau/Kuning/Merah + arahan). Only Dokter sees clinical content.
- **Member:** status (menunggu verifikasi → Member ID card → informasi kesehatan awal → hasil skrining).

Stack: Expo SDK 57, Expo Router (`src/app` routes only, screens in `src/screens`), NativeTabs (tabs shown per role), TanStack Query, zustand (session + in-memory onboarding draft), SecureStore, Reanimated (motion follows the animate-expo rules: press feedback, onboarding step fade/slide, native transitions, reduced-motion aware). Visual language follows the Ro iOS onboarding, recoloured with the ILCH logo palette (`src/theme/colors.ts`).

## Run it (development build)

The app uses a **development build**, not Expo Go.

```sh
# backend (repo root)
bun run infra:up && bun run --cwd services/identity-service seed
bun run dev                                  # gateway :8080, identity :8081, member :8082

# app: first time, or after adding a native dependency
bun run --cwd apps/mobile ios                # prebuild + build + install on the iOS simulator, Metro on :8090
# afterwards, JS-only changes just need Metro
bun run --cwd apps/mobile start
```

Metro runs on **8090** because identity-service owns 8081. In development the app calls the gateway on the Metro host, port 8080 (works on the simulator and on a phone on the same Wi-Fi). Override with `EXPO_PUBLIC_API_URL` (Android emulator: `http://10.0.2.2:8080`).

Seeded staff (`bun run seed` prints the TOTP secrets), password `Rahasia-Dev-123` + the 6-digit code from an authenticator app: `admincrm.jkt01@longevityhub.local` and `hublead.jkt01@longevityhub.local` (Verifikasi, also in the dashboard), `dokter.jkt01@longevityhub.local` (Skrining).

## Manual test (Phase 1)

1. **Member:** Welcome → "Daftar sebagai Member" → onboarding (nama, tanggal lahir di kalender, jenis kelamin, hub, nomor HP, kata sandi). Home shows "Menunggu verifikasi".
2. **Admin hub (dashboard, http://localhost:3000):** sign in as `admincrm.jkt01@longevityhub.local` → Verifikasi member → open the member → Verifikasi. The Member ID is issued and the skrining awal opens (due in 2 working days).
3. **Member:** home → "Isi informasi kesehatan" → send.
4. **Dokter:** sign in as `dokter.jkt01@longevityhub.local` → tab Skrining → open the member → record the decision.
5. **Member:** sign in again → home shows the Member ID card and the screening result.

Current TOTP code for a staff account: `bun run --cwd services/identity-service totp <email>`.
