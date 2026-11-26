import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authorized,extension,optionsFor} from '../utils.js';
test('bearer exacto',()=>{assert.equal(authorized('Bearer abc','abc'),true); assert.equal(authorized('Bearer abd','abc'),false); assert.equal(authorized(undefined,'abc'),false);});
test('formatos',()=>{assert.equal(extension('TEST.MP4','video'),'.mp4');assert.throws(()=>extension('test.exe','video'));assert.throws(()=>extension('test.mp3','image'));});
test('video con audio propio',()=>{assert.equal(optionsFor({video:[{path:'video.mp4'}]}).useVideoAudio,true);});
test('imagen más audio',()=>{assert.equal(optionsFor({image:[{path:'x.png'}],audio:[{path:'a.mp3'}]}).audioPath,'a.mp3');});
test('rechaza combinaciones y duración inválidas',()=>{assert.throws(()=>optionsFor({image:[{path:'x.png'}]}));assert.throws(()=>optionsFor({video:[{path:'x.mp4'}]},{duration:11}));assert.throws(()=>optionsFor({}));});
