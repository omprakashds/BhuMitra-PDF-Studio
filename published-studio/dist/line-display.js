import {simplify} from './ink-contours.js';

// Older saved projects sometimes only retain the bitmap. Identify the
// characteristic flat WMS palette before enabling the line renderer.
const known=new WeakMap();
export function hasSheetPalette(canvas){
 if(known.has(canvas))return known.get(canvas);
 const c=document.createElement('canvas');
 c.width=c.height=128;
 const ctx=c.getContext("2d");
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(canvas,0,0,128,128);
 const {data}=ctx.getImageData(0,0,128,128);
 let paper=0,other=0;
 for(let i=0;i<data.length;i+=4){
   const r=data[i],g=data[i+1],b=data[i+2];
   if(!data[i+3]||r===g&&g===b)continue;
   if(r===255&&g===228&&b===181)paper++;
   else other++;
 }
 const ok=paper>100&&other<20;
 known.set(canvas,ok);
 return ok
}

// Trace the one-pixel WMS line network. Stop at every junction or end,
// including the crop border. No interpolation across unconnected components.
export function centrePaths({width:w,height:h,ink}){
 const links=new Uint8Array(ink.length), offset=[1,w+1,w,w-1,-1,-w-1,-w,1-w];
 const points=[],ends=[],paths=[];
 function join(i,d){links[i]|=1<<d;links[i+offset[d]]|=1<<(d+4)}
 for(let i=0;i<ink.length;i++)if(ink[i]===2){
   if(points.length>=180000)return null;
   points.push(i);
   const x=i%w;
   const right=x<w-1&&ink[i+1]===2,down=ink[i+w]===2;
   if(right)join(i,0);
   if(down)join(i,2);
   else{
     if(!right&&x<w-1&&ink[i+w+1]===2)join(i,1);
     if(x>0&&ink[i-1]!==2&&ink[i+w-1]===2)join(i,3)
   }
 }
 const terminal=new Uint8Array(ink.length);
 for(const i of points){
   let bits=links[i],n=0;
   while(bits){bits&=bits-1;n++}
   if(n!==2){ends.push(i);terminal[i]=1}
 }
 if(ends.length>18000)return null;
 const xy=i=>[i%w+.5,Math.floor(i/w)+.5];
 function trace(start){
   while(links[start]){
     let i=start;
     const path=[xy(i)];
     do{
       const d=31-Math.clz32(links[i]);
       links[i]^=1<<d;i+=offset[d];links[i]^=1<<(d^4);
       path.push(xy(i))
     }while(!terminal[i]&&links[i]);
     paths.push(simplify(path,.88))
   }
 }
 for(const i of ends){
   if(!links[i]){
     const [x,y]=xy(i);
     if(!offset.some(d=>ink[i+d]===2))paths.push([[x,y],[x+.01,y]])
   }else trace(i)
 }
 for(const i of points)if(links[i])trace(i);
 return paths
}
export function strokeNetwork(ctx,paths,width){
 ctx.lineWidth=width;ctx.strokeStyle="#000";
 ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();
 for(const path of paths){
   ctx.moveTo(...path[0]);
   for(let i=1;i<path.length;i++)ctx.lineTo(...path[i])
 }
 ctx.stroke()
}
