# Receipt Repository MVP

Stage 1 sets up the Expo + TypeScript foundation for a mobile-first receipt repository app. It includes Expo Router navigation, auth and tab screen scaffolds, typed domain models, and a Supabase client setup pattern.

## Run the app

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`.
3. Fill in `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
4. Start the app with `npm start`.
5. Open the Expo QR flow for iOS/Android, or run `npm run web` if needed for quick local inspection.

## Stage 1 scope

- Expo Router app shell
- auth screen scaffold
- tab scaffold
- Supabase client setup
- receipt and profile domain types

Stage 2 should implement real authentication flow, protected routing, receipt create/upload flow, and first persistence paths.

## Stage 2 setup notes

- Enable email auth in Supabase.
- Create a private `receipts` storage bucket.
- Create a `receipts` table with row level security enabled.
- Restrict both table rows and storage objects to the current authenticated user.

Expected receipt table fields:

- `id`
- `user_id`
- `merchant_name`
- `purchase_date`
- `total_amount`
- `currency`
- `category`
- `notes`
- `source_type`
- `file_path`
- `thumbnail_path`
- `is_favorite`
- `created_at`
- `updated_at`
