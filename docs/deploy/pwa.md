# Deploying the app (installable web app)

The family installs Recetario from the browser; there are no app stores ([ADR-012](../adr/ADR-012-deployment-hosting-and-distribution.md)).
The API must be deployed first ([railway.md](railway.md)).

## What the repo provides

| Piece             | Where                        | What it does                                                                        |
| ----------------- | ---------------------------- | ----------------------------------------------------------------------------------- |
| Web build + nginx | `apps/app/Dockerfile`        | `expo export --platform web`, served by nginx with SPA fallback                     |
| Manifest + icons  | `apps/app/public/`           | Name, colours, standalone display, 192/512/maskable/Apple icons                     |
| HTML head         | `apps/app/public/index.html` | Links the manifest, theme colour and Apple home-screen tags                         |
| Update path       | `apps/app/nginx.conf`        | `index.html` and `manifest.json` are `no-cache`: a deploy shows up on the next open |

## Build from scratch (Railway)

1. In the Railway project of the API: New → GitHub repo → `edcrove/recetario`, a second service.
2. Settings → Build: Dockerfile path `apps/app/Dockerfile`, root directory = repo root.
3. Variables: `EXPO_PUBLIC_API_URL` = the API's public URL (it is baked in at build time;
   without it the build points at `http://localhost:3000` and nothing works on a phone).
4. Networking → Generate Domain. Put that URL in the API's `CORS_ORIGIN` and redeploy the API.
5. Open the URL on a phone: the login screen loads over HTTPS.

## Instructions for the family (Spanish, to send as they are)

**Android (Chrome):** abrí el link, tocá los tres puntitos ⋮ y elegí **Instalar app**.
Aparece el ícono de la olla en tu pantalla de inicio.

**iPhone (Safari):** abrí el link en Safari, tocá **Compartir** (el cuadrado con la flecha) y
elegí **Agregar a inicio**.

**Guardar una receta de internet:** en Android, desde el navegador tocá **Compartir → Recetario**.
En iPhone, copiá el link y pegalo en **Nueva receta → Importala con el link**.

**Sin señal:** las recetas, el menú y la lista que ya abriste se siguen viendo; arriba aparece
"Sin conexión".

**Actualizaciones:** no hay que hacer nada. Cuando haya una versión nueva, se carga sola la
próxima vez que abras Recetario.

## Done when

A family member other than the author installs it from these steps alone, logs in and sees
the shared household (the story's verification criterion).
