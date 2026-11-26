# Sound Sticker API — Railway / Docker

Servidor Node.js, Baileys 7 y wa-sound-sticker. Envía al chat propio de la cuenta vinculada; no hay bot que responda mensajes entrantes ni envío masivo. No requiere navegador. La librería usa el formato de sticker con audio de WhatsApp y un adaptador del códec protobuf en memoria.


## Desplegar en Railway (recomendado)

1. Descomprime el proyecto y sube **el contenido de esta carpeta** a un repositorio privado de GitHub (el `Dockerfile` debe quedar en la raíz). No subas archivos `.env`, tokens, QR ni sesiones.
2. En Railway crea un proyecto y un servicio desde ese repositorio. Railway detecta el `Dockerfile` automáticamente. Si tienes que elegir el builder, selecciona Dockerfile. No configures un Build Command o Start Command adicional.
3. Antes de desplegar, añade un volumen al servicio con **Mount Path `/app/session`**. Usa una sola réplica. El contenedor se negará a iniciar en Railway si falta ese volumen para evitar perder la sesión.
4. Genera un token privado con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. En Variables agrega los valores de `railway.env.example` y sustituye el token de ejemplo por el generado. No declares `PORT`: el servidor usa el puerto inyectado por Railway (3000 como fallback local). `RAILWAY_RUN_UID=0` permite que el entrypoint ajuste los permisos del volumen y después ejecute Node como usuario no root.
5. En Settings → Deploy configura Healthcheck Path: `/health` (timeout 300 s). Mantén Restart Policy On Failure o Always si tu plan lo permite. Desactiva Serverless/App Sleeping si aparece para mantener la sesión conectada. Aplica los cambios y despliega.
6. En Settings → Networking → Public Networking selecciona Generate Domain. Usa la URL HTTPS generada; si pide target port, usa el puerto que muestra el log de inicio (el valor de `PORT`).
7. Vincula WhatsApp usando un número de pruebas y el QR. No compartas el QR, el token o el volumen.

### Vincular y enviar desde Railway

PowerShell (Windows):

```powershell
$base = 'https://TU-SERVICIO.up.railway.app'
$token = 'TU_TOKEN_GENERADO'
curl.exe -f -H "Authorization: Bearer $token" "$base/qr" -o qr.png
Start-Process qr.png
curl.exe -H "Authorization: Bearer $token" "$base/status"
curl.exe -H "Authorization: Bearer $token" -F "video=@meme.mp4" "$base/sticker"
```

Linux/macOS:

```bash
BASE='https://TU-SERVICIO.up.railway.app'
TOKEN='TU_TOKEN_GENERADO'
curl -f -H "Authorization: Bearer $TOKEN" "$BASE/qr" -o qr.png
curl -H "Authorization: Bearer $TOKEN" "$BASE/status"
curl -H "Authorization: Bearer $TOKEN" -F 'video=@meme.mp4' "$BASE/sticker"
```

Escanea `qr.png` desde WhatsApp → Dispositivos vinculados. Si caduca, solicita otro QR. Si `/status` indica `connected`, ya puedes enviar. Tras un redeploy con el mismo volumen, normalmente no necesitas vincular de nuevo. Si la sesión queda inválida, desvincula el dispositivo y elimina únicamente el contenido de la sesión usando la gestión del volumen de Railway antes de reiniciar.

`GET /health` es público y solo confirma que el proceso HTTP responde; `GET /status` requiere token y confirma el estado de WhatsApp. Los envíos siguen limitados a tu propio chat, 20 MiB por archivo y 10 segundos. Evita reintentar automáticamente tras un timeout: revisa el chat primero.

Documentación oficial: https://docs.railway.com/builds/dockerfiles · https://docs.railway.com/volumes · https://docs.railway.com/deployments/healthchecks · https://docs.railway.com/networking/public-networking

## Arranque local

Requisitos: Node.js 22+, FFmpeg y ffprobe en PATH, Git.

1. Copia `.env.example` a `.env` (PowerShell: `Copy-Item .env.example .env`; Linux/macOS: `cp .env.example .env`).
2. Ejecuta `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` y pega el valor en `API_TOKEN` dentro de `.env`.
3. Ejecuta `npm install` y `npm start`.
4. Cuando aparezca «QR listo», usa los comandos de abajo para descargar el QR, abre la imagen y vincula desde WhatsApp > Dispositivos vinculados. Si caduca, descarga de nuevo. Nunca compartas QR, token ni la carpeta session.

### PowerShell (Windows)

```powershell
$token = 'PEGA_TU_TOKEN'
curl.exe -H "Authorization: Bearer $token" http://127.0.0.1:3000/qr -o qr.png
Start-Process qr.png
curl.exe -H "Authorization: Bearer $token" http://127.0.0.1:3000/status
curl.exe -H "Authorization: Bearer $token" -F "video=@meme.mp4" http://127.0.0.1:3000/sticker
```

### Linux/macOS

```bash
TOKEN='PEGA_TU_TOKEN'
curl -f -H "Authorization: Bearer $TOKEN" http://127.0.0.1:3000/qr -o qr.png
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:3000/status
curl -H "Authorization: Bearer $TOKEN" -F 'video=@meme.mp4' http://127.0.0.1:3000/sticker
```

### Python (pip install requests)

```python
import requests
with open('meme.mp4','rb') as f:
    r = requests.post('http://127.0.0.1:3000/sticker',
        headers={'Authorization':'Bearer TU_TOKEN'},
        files={'video': f}, timeout=180)
    print(r.status_code, r.json())
```

## Endpoints

Todos requieren `Authorization: Bearer TOKEN`, excepto `/health` (comprobación HTTP pública sin datos de la sesión).

- GET `/health`: disponibilidad del servidor HTTP.

- GET `/status`: estado de conexión.
- GET `/qr`: PNG de vinculación cuando hay QR activo.
- POST `/sticker`: multipart/form-data con `video`, o `image` + `audio`. Opcional: `duration` (0.5–10 segundos, por defecto 10) y `fit` (`contain` o `cover`). Video puede incluir audio externo. Máximo 20 MiB por archivo y una conversión a la vez. Un video sin pista de audio debe rechazarse o producir un error; no se garantiza que la librería no haya enviado un sticker silencioso antes de detectarlo.

El resultado `submitted` significa que la biblioteca terminó el envío, no que WhatsApp lo haya entregado o reproducido. Verifica el chat antes de repetir ante un fallo.

## Docker / VPS

Configura `.env` como arriba y ejecuta `docker compose up -d --build`. El puerto se publica únicamente en localhost. La sesión se guarda en un volumen persistente. Para acceder desde fuera, configura un proxy HTTPS autenticado o una VPN privada; no expongas el puerto directo ni envíes tokens por HTTP público. Para la primera vinculación remota, usa un túnel SSH local al puerto 3000. Para desvincular, elimina el dispositivo desde WhatsApp. Si la sesión queda inválida, detén el servicio y elimina solo el estado de la sesión para volver a vincular; `docker compose down -v` borra el volumen de sesión de este proyecto.

## Alcance y pruebas

`npm test` ejecuta pruebas unitarias sin conectar a WhatsApp. Esta entrega no incluye `node_modules` ni un lockfile generado, porque el entorno de preparación no tiene acceso a npm. La dependencia wa-sound-sticker apunta a su repositorio público; revisa su código y fija una revisión concreta antes de un despliegue estable. Se seleccionó Baileys rc13 porque la biblioteca lo declara como dependencia de desarrollo. La instalación, la vinculación, la conversión integrada y la reproducción real están pendientes de prueba en tu equipo. Usa una cuenta de pruebas: ambas bibliotecas son no oficiales y pueden romperse o causar restricciones. No compartas datos sensibles con servidores ajenos.

Referencias: https://github.com/alkhrzmy/wa-sound-sticker y https://github.com/WhiskeySockets/Baileys
