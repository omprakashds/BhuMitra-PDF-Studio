// Column bit masks measured on Bihar CS 06 WMS output. No nearest-neighbour
// guesses. Require every column to match, including the taller 6 glyph.
export const masks=[
 [60,231,129,129,102,60],[129,255],[193,161,145,142,64],
 [129,129,141,114],[48,40,36,255,32,32],[128,134,133,141,121],
 [48,252,274,266,433,96],[2,1,193,57,7],[247,137,153,247],[12,27,145,81,62]
];
export function fixedDigits(frame,g){
 const {ink,width}=frame;
 const height=g.y1-g.y0+1;
 if(height!==8&&height!==9)return "";
 // A digit touching a boundary can be part of the line component.
 // Never accept the surviving prefix or suffix on its own.
 if(g.x0<6||g.x1>=width-6)return "";
 for(let y=g.y0;y<=g.y1;y++)for(let k=1;k<=5;k++)
   if(ink[y*width+g.x0-k]||ink[y*width+g.x1+k])return "";
 return displayDigits(frame,g)
}

// Display-only transcription of the isolated ink. A nearby boundary may
// preclude indexing but must not break a clearly printed digit on screen.
export function displayDigits({ink,width},g){
 const height=g.y1-g.y0+1;
 if(height!==8&&height!==9)return "";
 const cols=[];
 for(let x=g.x0;x<=g.x1;x++){
   let col=0;
   for(let y=g.y0;y<=g.y1;y++){
     const pixel=ink[y*width+x];
     if(pixel===2)return "";
     if(pixel===3)col|=1<<(y-g.y0)
   }
   cols.push(col)
 }
 let text="",prev=-1;
 for(let x=0;x<cols.length;){
   if(!cols[x]){x++;continue}
   const digit=masks.findIndex((mask,d)=>mask.every((v,j)=>cols[x+j]===(height===9&&d!==6?v*2:v)));
   if(digit<0||prev>=0&&(x-prev<4||x-prev>8))return "";
   prev=x;text+=digit;x+=masks[digit].length;
 }
 return text.length<=6?text:""
}
export function numberIndex(frame){
 const hits=[];
 for(const g of frame.groups){
   const text=fixedDigits(frame,g);
   if(text)hits.push({text,x:(g.x0+g.x1+1)/2,y:(g.y0+g.y1+1)/2,w:g.x1-g.x0+1,h:g.y1-g.y0+1,exactInk:true})
 }
 return hits
}

// A single point of contact can join an entire digit to a long plot edge.
// Recover exact, upright glyphs on a display copy only. Leave crossing
// strokes intact. Never pass this copy to search, OCR, or area measurement.
export function separateTouchingDigits(frame){
 const {width:w,height:h,ink}=frame;
 if(w<8||h<12)return frame;
 const byFirst=new Map(masks.map((m,d)=>[d===6?m[0]>>1:m[0],d]));
 const cols=new Uint16Array(w),extra=[];
 let copy;
 for(let y=0;y<h;y++){
   const idx=y*w;
   for(let x=0;x<w;x++)cols[x]=((cols[x]>>1)|(ink[idx+x]?256:0));
   if(y<9)continue;
   for(let x=1;x<w-2;x++){
     const d=byFirst.get(cols[x]>>1);
     if(d===undefined)continue;
     const m=masks[d],len=m.length;
     if(x+len>=w)continue;
     let ok=true;
     for(let k=0;k<len;k++){
       if((d===6?cols[x+k]:cols[x+k]>>1)!==m[k]){ok=false;break}
     }
     if(!ok)continue;
     const top=y-(d===6?8:7);
     // Only accept a complete original glyph from the line component.
     let contacts=0;
     for(let j=top;j<=y&&ok;j++){
       for(let k=0;k<len;k++){
         const i=j*w+x+k;
         if(!ink[i])continue;
         if((copy||ink)[i]!==2){ok=false;break}
         if((k===0&&ink[i-1])||(k===len-1&&ink[i+1])||
            (j===top&&ink[i-w])||(j===y&&ink[i+w]))contacts++;
       }
     }
     if(!ok||contacts>1)continue;
     // The two-column 1 resembles a post. Require another printed digit.
     if(d===1){
       let adjacent=false;
       for(let dx=-7;dx<=7;dx++){
         if(!dx||x+dx<0||x+dx>=w)continue;
         const digit=byFirst.get(cols[x+dx]>>1);
         if(digit===undefined)continue;
         if(masks[digit].every((v,j)=>(digit===6?cols[x+dx+j]:cols[x+dx+j]>>1)===v))adjacent=true
       }
       if(!adjacent)continue
     }
     copy??=ink.slice();
     for(let j=top;j<=y;j++)for(let k=0;k<len;k++){
       const i=j*w+x+k;
       if(ink[i])copy[i]=3
     }
     extra.push({x0:x,x1:x+len-1,y0:top,y1:y});
     x+=len-1
   }
 }
 if(!copy)return frame;
 const groups=[];
 for(const g of [...frame.groups,...extra].sort((a,b)=>a.x0-b.x0)){
   const p=groups.at(-1);
   if(p&&g.x0>p.x1&&g.x0<=p.x1+5&&g.y1===p.y1&&Math.abs(g.y0-p.y0)<=1&&g.x1-p.x0<42){
     p.x1=g.x1;p.y0=Math.min(p.y0,g.y0)
   }else groups.push({...g})
 }
 return {...frame,ink:copy,groups}
}
