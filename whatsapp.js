import * as baileys from '@whiskeysockets/baileys';
import { installSoundStickerCodec, sendSoundSticker } from 'wa-sound-sticker';
import pino from 'pino';
import { mkdir } from 'node:fs/promises';
const logger = pino({level:'debug'});
export class WhatsApp {
  constructor(dir) { this.dir = dir; this.status = 'starting'; this.qr = null; this.sock = null; this.timer = null; this.stopping = false; }
  async start() {
    if (this.stopping) return;
    this.status = 'connecting';
    await mkdir(this.dir,{recursive:true,mode:0o700});
    installSoundStickerCodec(baileys.proto);
    const {state,saveCreds} = await baileys.useMultiFileAuthState(this.dir);
    const sock = baileys.default({auth:state, logger, markOnlineOnConnect:false, syncFullHistory:false});
    this.sock = sock;
    sock.ev.on('creds.update', () => { saveCreds().catch(() => console.error('No se pudieron guardar las credenciales')); });
    sock.ev.on('connection.update', ({connection,qr,lastDisconnect}) => {
      if (this.sock !== sock || this.stopping) return;
      if (qr) { this.qr = qr; this.status = 'waiting_qr'; console.log('QR listo: GET /qr con token'); }
      if (connection === 'open') { this.status='connected'; this.qr=null; console.log('WhatsApp conectado'); }
      if (connection === 'close') {
        this.qr=null;
        this.sock=null;
        console.error('WhatsApp desconectado:', {
    code,
    message: lastDisconnect?.error?.message
});
        if (code === baileys.DisconnectReason.loggedOut || code === baileys.DisconnectReason.connectionReplaced || code === baileys.DisconnectReason.badSession) {
          this.status='relink_required'; console.log('Sesión cerrada o reemplazada. Revisa dispositivos vinculados.'); return;
        }
        this.status='reconnecting';
        this.schedule(code === baileys.DisconnectReason.restartRequired ? 500 : 5000);
      }
    });
  }
  schedule(ms=5000) {
    if (this.stopping || this.timer) return;
    this.timer=setTimeout(()=>{ this.timer=null; this.start().catch(()=>{ this.status='reconnecting'; this.schedule(); }); },ms);
  }
  async send(options) {
    const sock=this.sock;
    if (this.status !== 'connected' || !sock?.user?.id) throw new Error('WhatsApp no conectado');
    // Uso personal: siempre al propio chat de la cuenta vinculada.
    const jid=baileys.jidNormalizedUser(sock.user.id);
    const result=await sendSoundSticker(sock,jid,{...options, baileys, mediaUploadTimeoutMs:45000, packName:process.env.PACK_NAME || 'Mis stickers', publisher:process.env.PUBLISHER || 'Personal'});
    return {messageId:result.messageId,hasAudio:result.hasAudio,webpBytes:result.webpBytes,audioBytes:result.audioBytes,audioSeconds:result.audioSeconds};
  }
  stop() { this.stopping=true; clearTimeout(this.timer); this.sock?.end(undefined); }
}
