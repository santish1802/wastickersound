import express from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WhatsApp } from './whatsapp.js';
import { authorized, extension, optionsFor } from './utils.js';
const token=process.env.API_TOKEN || '';
if (token.length < 32) throw new Error('Configura API_TOKEN con al menos 32 caracteres aleatorios en .env');
const host=process.env.HOST || '127.0.0.1';
const port=Number(process.env.PORT || 3000);
const temp=await mkdtemp(join(tmpdir(),'sound-api-'));
const wa=new WhatsApp(process.env.SESSION_DIR || './session');
const app=express();
app.disable('x-powered-by');
// Railway debe poder comprobar el HTTP aun antes de vincular WhatsApp.
app.get('/health',(req,res)=>res.set('Cache-Control','no-store').json({ok:true}));
app.use((req,res,next)=>{
  res.set('Cache-Control','no-store');
  res.set('X-Content-Type-Options','nosniff');
  if (!authorized(req.get('Authorization'),token)) return res.status(401).json({error:'Token inválido'});
  next();
});
app.get('/status',(req,res)=>res.json({status:wa.status,connected:wa.status==='connected'}));
app.get('/qr',async(req,res)=>{
  if (!wa.qr) return res.status(409).json({error:'QR no disponible',status:wa.status});
  res.type('png').send(await QRCode.toBuffer(wa.qr,{width:360,margin:2}));
});
const upload=multer({storage:multer.diskStorage({
  destination:(req,file,cb)=>cb(null,req.uploadDir),
  filename:(req,file,cb)=>{ try {cb(null,randomUUID()+extension(file.originalname,file.fieldname));} catch(e){cb(e);} }
}),limits:{fileSize:20*1024*1024,files:2,fields:2,parts:4,fieldSize:128}}).fields([{name:'video',maxCount:1},{name:'image',maxCount:1},{name:'audio',maxCount:1}]);
let busy=false;
app.post('/sticker',async(req,res)=>{
  if (wa.status!=='connected') return res.status(503).json({error:'WhatsApp no conectado'});
  if (busy) return res.status(429).json({error:'Hay otra conversión en curso'});
  busy=true;
  try {
    req.uploadDir=join(temp,randomUUID());
    await mkdir(req.uploadDir,{mode:0o700});
    await new Promise((resolve,reject)=>upload(req,res,e=>e?reject(e):resolve()));
    let options;
    try { options=optionsFor(req.files || {},req.body); }
    catch(e){ return res.status(400).json({error:e.message}); }
    const result=await wa.send(options);
    if (!result.hasAudio) return res.status(502).json({error:'La librería no generó audio; podría haberse enviado un sticker silencioso',messageId:result.messageId});
    res.json({ok:true,status:'submitted',...result});
  } catch(e) {
    console.error('Error de sticker:',e.name);
    if (e instanceof multer.MulterError) return res.status(e.code==='LIMIT_FILE_SIZE'?413:400).json({error:'Subida inválida o supera el límite',code:e.code});
    if (e.message==='Formato de archivo no admitido') return res.status(400).json({error:e.message});
    res.status(502).json({error:'Falló la conversión o el envío; verifica que el archivo tenga audio y revisa el chat antes de reintentar'});
  } finally {
    try { if(req.uploadDir) await rm(req.uploadDir,{recursive:true,force:true}); } finally { busy=false; }
  }
});
app.use((err,req,res,next)=>{ console.error(err.name); if(!res.headersSent) res.status(500).json({error:'Error interno'}); else next(err); });
const server=app.listen(port,host,()=>console.log(`API en http://${host}:${port}`));
server.requestTimeout=120000;
server.headersTimeout=15000;
wa.start().catch(()=>{ console.error('Error al conectar WhatsApp'); wa.schedule(); });
let stopping=false;
async function stop(){ if(stopping)return; stopping=true; wa.stop(); server.close(async()=>{await rm(temp,{recursive:true,force:true}); process.exit(0);}); setTimeout(()=>process.exit(1),10000).unref(); }
process.on('SIGINT',stop);process.on('SIGTERM',stop);
