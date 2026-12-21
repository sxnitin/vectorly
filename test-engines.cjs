const assert = require('node:assert/strict');
const fs = require('node:fs');
const { Canvas } = require('@napi-rs/canvas');
const { Resvg } = require('@resvg/resvg-js');
global.OffscreenCanvas = Canvas;
const html = fs.readFileSync('dist/ui.html','utf8');
for (const script of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) new Function(script[1]);
new Function(html.split('<script id="tracer">')[1].split('</script>')[0])();
const ctx = new Canvas(400,240).getContext('2d');
function paint(bg,fg) {
  ctx.clearRect(0,0,400,240);
  ctx.fillStyle=bg;
  ctx.fillRect(0,0,400,240);
  ctx.fillStyle=fg;
  ctx.beginPath();
  ctx.arc(200,82,60,0,Math.PI*2);
  ctx.arc(200,82,30,0,Math.PI*2,true);
  ctx.fill();
}
function check(preset,options={}) {
  const out=VectorlyEngine.trace(ctx.getImageData(0,0,400,240),{preset,remove:true,...options});
  console.log(preset,out.engine,out.mode,out.paths,out.lines.map(l=>l.wording));
  assert(!/NaN|Infinity|<image/.test(out.svg));
  const pixels=new Resvg(out.svg).render().pixels;
  out.pixel=(x,y)=>Array.from(pixels.subarray((y*400+x)*4,(y*400+x)*4+4));
  return out;
}
paint('white','black');
const logo=check('logo');
assert.equal(logo.engine,'Geometry');
assert(Math.abs(logo.shapes[0].stroke-30)<1);
assert.equal(logo.pixel(200,82)[3],0);
assert.equal(logo.pixel(200,40)[3],255);
assert.equal(check('auto').mode,'logo');
paint('transparent','#2855ff');
assert.deepEqual(check('logo').pixel(200,40),[40,85,255,255]);
paint('black','white');
assert.deepEqual(check('sketch',{mono:true}).pixel(200,40),[255,255,255,255]);
paint('white','#999999');
ctx.fillStyle='black';
ctx.fillRect(20,20,25,25);
assert.equal(check('sketch',{mono:true,threshold:100}).pixel(200,40)[3],0);
const bw=check('sketch',{mono:true,threshold:170});
assert(bw.shapes.some(s=>s.kind==='rect'));
assert.equal(bw.pixel(200,40)[3],255);
paint('#d3ff00','black');
ctx.font='48px Arial';
ctx.fillText('Higgsfield',96,207);
const text=check('text',{text:true,colors:8});
assert.equal(text.lines[0]?.wording,'Higgsfield');
assert.equal(text.engine,'Geometry + lettering');
assert.equal(text.pixel(200,40)[3],255);
for(let x=0;x<400;x++) assert.equal(text.pixel(x,192)[3],0);
const art=check('art',{remove:false,colors:48,smooth:72,detail:96,despeckle:false});
assert.equal(art.engine,'Bézier + strokes');
const gradient=ctx.createLinearGradient(0,0,400,240);
gradient.addColorStop(0,'red');
gradient.addColorStop(.5,'blue');
gradient.addColorStop(1,'lime');
ctx.fillStyle=gradient;
ctx.fillRect(0,0,400,240);
assert.equal(check('auto',{remove:false}).engine,'VTracer stacked');
assert.equal(check('art',{remove:false}).engine,'VTracer + strokes');
assert(!html.includes('value="screen"'));
paint('white','black');
ctx.beginPath();
ctx.roundRect(290,40,80,40,10);
ctx.fill();
ctx.fillRect(30,20,2,80);
ctx.fillRect(50,180,300,2);
ctx.beginPath();
ctx.ellipse(64,132,28,15,0,0,Math.PI*2);
ctx.fill();
const artwork=check('art',{remove:false,colors:48,smooth:72,detail:96,despeckle:false});
assert.equal(artwork.paths,0);
assert(artwork.shapes.some(s=>s.width===80 && Math.abs(s.radius-10)<2));
assert(artwork.shapes.some(s=>s.kind==='ellipse' && s.width===56));
assert.equal(artwork.shapes.filter(s=>s.kind==='line').length,2);
assert.equal(artwork.pixel(200,82)[0],255);
assert.equal(artwork.pixel(200,40)[0],0);
assert.equal(artwork.pixel(30,50)[0],0);
paint('white','black');
ctx.fillStyle='white';
ctx.fillRect(195,14,10,44);
assert.equal(check('logo').pixel(200,40)[3],0);
ctx.fillStyle='black';
ctx.fillRect(130,170,100,50);
ctx.fillStyle='white';
ctx.fillRect(145,175,13,20);
const mixed=check('logo');
assert.equal(mixed.engine,'VTracer logo');
assert.equal(mixed.pixel(149,185)[3],0);
assert.equal(check('sketch',{mono:true}).engine,'VTracer B/W');
const wasm=global.WebAssembly;
global.WebAssembly=undefined;
assert.equal(check('logo').engine,'Contours');
global.WebAssembly=wasm;
// Exercise native Figma insertion with a test double for the scene tree.
function makeNode(type) {
  return {type,children:[],width:400,height:240,x:0,y:0,
    absoluteTransform:[[1,0,0],[0,1,0]],
    resize(w,h){this.width=w;this.height=h;},
    appendChild(n){this.children.push(n);},
    remove(){}};
}
const figma={
  ui:{postMessage(m){figma.last=m;}},
  currentPage:{id:'page'}, viewport:{center:{x:0,y:0},scrollAndZoomIntoView(){}},
  on(){}, showUI(){}, async loadFontAsync(){},
  createNodeFromSvg(svg){assert(!/<rect|<ellipse/.test(svg));return makeNode('FRAME');},
  createLine:()=>makeNode('LINE'),createFrame:()=>makeNode('FRAME'),createRectangle:()=>makeNode('RECTANGLE'),
  createEllipse:()=>makeNode('ELLIPSE'),createText:()=>makeNode('TEXT')
};
new Function('figma','__html__',fs.readFileSync('code.js','utf8'))(figma,html);
(async()=>{
  await figma.ui.onmessage({type:'insert',...artwork,name:'Artwork'});
  assert.equal(figma.last.type,'inserted',figma.last.message);
  const layers=figma.currentPage.selection[0].children;
  assert(layers.some(n=>n.type==='ELLIPSE' && n.strokeAlign==='INSIDE'));
  assert(layers.some(n=>n.type==='RECTANGLE' && n.cornerRadius>0));
  assert.equal(layers.filter(n=>n.type==='LINE').length,2);
  await figma.ui.onmessage({type:'insert',...text,name:'Wordmark'});
  assert.equal(figma.last.type,'inserted',figma.last.message);
  assert(figma.currentPage.selection[0].children.some(n=>n.type==='TEXT' && n.characters==='Higgsfield'));
  console.log('All engine and layer checks passed');
})();
