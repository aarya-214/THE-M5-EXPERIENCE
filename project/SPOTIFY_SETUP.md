# Official Spotify Account & Web Playback SDK Setup Guide

THE M5 EXPERIENCE uses Spotify's official **OAuth 2.0 Authorization Code with PKCE** flow and **Spotify Web Playback SDK** (`THE M5 EXPERIENCE – BMW MEDIA PLAYER`) so there is **no Client Secret** in frontend browser code and no hardcoded credentials.

## 1. Create a Spotify App in Spotify Developer Dashboard
1. Open the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and log in.
2. Click **Create app**.
3. Set **App name** (e.g. `THE M5 EXPERIENCE BMW M5`).
4. Under **Which API/SDKs are you planning to use?**, select both:
   - **Web API**
   - **Web Playback SDK**
5. Under **Redirect URIs**, add your exact local loopback URL:
   ```text
   http://127.0.0.1:5173/
   ```
   > **Important:** Spotify Developer Dashboard no longer accepts `http://localhost:5173/`. Always register and open `http://127.0.0.1:5173/` for local development.
6. Click **Save**, open **Settings**, and copy your **Client ID** (32-character hex string). Never copy or expose the Client Secret in browser files.

## 2. Configure Environment Variables (Recommended)
Create `D:\THE-M5-EXPERIENCE\project\.env` from `.env.example`:
```env
VITE_SPOTIFY_CLIENT_ID=your_public_client_id_here
VITE_SPOTIFY_REDIRECT_URI=http://127.0.0.1:5173/
```
*(Alternatively, you can paste your public Client ID directly inside the **Spotify App Setup (Client ID & Redirect URI)** drawer inside Infotainment -> Spotify -> Connect without rebuilding.)*

## 3. Run Localhost Dev Server on Loopback `127.0.0.1`
```powershell
npm run dev -- --host 127.0.0.1 --port 5173
```
Then open `http://127.0.0.1:5173/` in Chrome/Edge, open **Infotainment -> Media & Spotify -> Spotify**, and click **CONNECT SPOTIFY**.

## 4. Production Deployment
When deploying to a hosted HTTPS domain (for example `https://your-domain.example/`):
1. Add `https://your-domain.example/` to **Redirect URIs** in your Spotify Developer Dashboard app settings.
2. Set `VITE_SPOTIFY_CLIENT_ID` and `VITE_SPOTIFY_REDIRECT_URI=https://your-domain.example/` in your hosting build environment variables.
3. Ensure **Encrypted Media Extensions (DRM)** and standard autoplay/audio permissions are allowed in the browser.

## 5. Required Scopes & Account Eligibility
- **Scopes requested:** `streaming`, `user-read-email`, `user-read-private`, `user-read-playback-state`, `user-modify-playback-state`, `user-read-currently-playing`, `user-read-recently-played`, `playlist-read-private`, `playlist-read-collaborative`, `user-library-read`.
- **Spotify Premium Requirement:** Browsing playlists works on any authorized account, while in-browser playback via Spotify's Web Playback SDK (`THE M5 EXPERIENCE – BMW MEDIA PLAYER`) requires an active **Spotify Premium** subscription per Spotify's platform rules.
- **Audio Separation Compliance:** Local MP3 uploads play through the custom 3D Harman Kardon spatial cabin/door-leakage system, while protected Spotify streams play directly inside Spotify's official encrypted SDK player without audio extraction, modification, or re-routing.
