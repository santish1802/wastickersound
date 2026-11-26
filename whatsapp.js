import * as baileys from '@whiskeysockets/baileys';
import {
    installSoundStickerCodec,
    sendSoundSticker
} from 'wa-sound-sticker';

import pino from 'pino';
import { mkdir } from 'node:fs/promises';

const logger = pino({
    level: process.env.LOG_LEVEL || 'warn'
});

export class WhatsApp {

    constructor(dir) {
        this.dir = dir;
        this.status = 'starting';
        this.qr = null;
        this.sock = null;
        this.timer = null;
        this.stopping = false;
    }

    async start() {
        if (this.stopping) return;

        this.status = 'connecting';

        console.log('Iniciando conexión con WhatsApp...');

        await mkdir(this.dir, {
            recursive: true,
            mode: 0o700
        });

        installSoundStickerCodec(baileys.proto);

        const { state, saveCreds } =
            await baileys.useMultiFileAuthState(this.dir);

const getVersion =
    baileys.fetchLatestWaWebVersion ??
    baileys.fetchLatestBaileysVersion;

const { version, isLatest } = await getVersion();

console.log('Versión WhatsApp Web:', version);
console.log('Versión actualizada:', isLatest);

const sock = baileys.default({
    version,
    auth: state,
    logger,
    markOnlineOnConnect: false,
    syncFullHistory: false
});

        this.sock = sock;

        sock.ev.on('creds.update', () => {
            saveCreds().catch(error => {
                console.error(
                    'Error guardando credenciales:',
                    error.message
                );
            });
        });

        sock.ev.on('connection.update', update => {

            if (this.sock !== sock || this.stopping) return;

            const {
                connection,
                qr,
                lastDisconnect
            } = update;

            if (connection) {
                console.log('Estado de conexión:', connection);
            }

            if (qr) {
                this.qr = qr;
                this.status = 'waiting_qr';

                console.log('QR disponible: GET /qr');
            }

            if (connection === 'open') {
                this.status = 'connected';
                this.qr = null;

                console.log('WhatsApp conectado correctamente');
            }

            if (connection === 'close') {

                this.qr = null;
                this.sock = null;

                const error = lastDisconnect?.error;
                const code = error?.output?.statusCode;

                console.error('WhatsApp desconectado:', {
                    code: code ?? 'desconocido',
                    message: error?.message ?? 'Sin mensaje',
                    reason: error?.output?.payload?.error
                });

                const reason = baileys.DisconnectReason;

                if (
                    code === reason.loggedOut ||
                    code === reason.connectionReplaced ||
                    code === reason.badSession
                ) {
                    this.status = 'relink_required';

                    console.error(
                        'Sesión inválida o reemplazada. ' +
                        'Revisa los dispositivos vinculados.'
                    );

                    return;
                }

                this.status = 'reconnecting';

                const delay =
                    code === reason.restartRequired
                        ? 500
                        : 5000;

                console.log(
                    `Reconectando en ${delay} ms...`
                );

                this.schedule(delay);
            }
        });
    }

    schedule(ms = 5000) {

        if (this.stopping || this.timer) return;

        this.timer = setTimeout(() => {

            this.timer = null;

            this.start().catch(error => {

                console.error(
                    'Error de reconexión:',
                    error.message
                );

                this.status = 'reconnecting';
                this.schedule();

            });

        }, ms);
    }

    async send(options) {

        const sock = this.sock;

        if (
            this.status !== 'connected' ||
            !sock?.user?.id
        ) {
            throw new Error('WhatsApp no conectado');
        }

        // Enviar al propio chat de WhatsApp.
        const jid = baileys.jidNormalizedUser(sock.user.id);

        const result = await sendSoundSticker(sock, jid, {
            ...options,
            baileys,
            mediaUploadTimeoutMs: 45000,
            packName: process.env.PACK_NAME || 'Mis stickers',
            publisher: process.env.PUBLISHER || 'Personal'
        });

        return {
            messageId: result.messageId,
            hasAudio: result.hasAudio,
            webpBytes: result.webpBytes,
            audioBytes: result.audioBytes,
            audioSeconds: result.audioSeconds
        };
    }

    stop() {
        this.stopping = true;
        clearTimeout(this.timer);
        this.timer = null;
        this.sock?.end(undefined);
    }
}
