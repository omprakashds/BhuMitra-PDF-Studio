// Display paths only. Trace the outside AND inside of filled ink (e.g. 0, 8).
// Treat diagonal contacts as separate faces at a shared vertex.
export function outlines(w,h,filled,limit=220000){
 const stride=w+1, directions=[1,stride,-1,-stride], edges=new Map();
 let count=0;
 function add(i,d){edges.set(i,(edges.get(i)||0)|(1<<d));count++}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const p=y*w+x;
   if(!filled(p))continue;
   const i=p+y;
   if(!y||!filled(p-w))add(i,0);
   if(x===w-1||!filled(p+1))add(i+1,1);
   if(y===h-1||!filled(p+w))add(i+stride+1,2);
   if(!x||!filled(p-1))add(i+stride,3);
   if(count>limit)return null;
 }
 const paths=[];
 for(const start of edges.keys()){
   while(edges.get(start)){
     let p=start,d=31-Math.clz32(edges.get(p));
     const path=[];
     do{
       path.push([p%stride,Math.floor(p/stride)]);
       edges.set(p,edges.get(p)&~(1<<d));
       p+=directions[d];
       if(p===start)break;
       const next=edges.get(p);
       if(!next)return null;
       d=(d+1)%4;
       while(!(next&(1<<d)))d=(d+3)%4;
     }while(true);
     path.push(path[0]);paths.push(path);
   }
 }
 return paths
}

// Iterative Douglas-Peucker simplification. The tolerance is in source pixels.
export function simplify(path,tolerance){
 const end=path.length-1,keep=new Uint8Array(end+1),stack=[0,end];
 keep[0]=keep[end]=1;
 let budget=path.length*60;
 while(stack.length){
   const b=stack.pop(),a=stack.pop(),[x,y]=path[a],dx=path[b][0]-x,dy=path[b][1]-y;
   const norm=dx*dx+dy*dy||1;
   let far=-1,max=tolerance*tolerance;
   for(let i=a+1;i<b;i++){
     if(--budget<0)return path;
     const u=path[i][0]-x,v=path[i][1]-y,t=Math.min(1,Math.max(0,(u*dx+v*dy)/norm));
     const dist=(u-t*dx)**2+(v-t*dy)**2;
     if(dist>max){max=dist;far=i}
   }
   if(far>=0){keep[far]=1;stack.push(a,far,far,b)}
 }
 const result=path.filter((_,i)=>keep[i]);
 const closed=path[0][0]===path[end][0]&&path[0][1]===path[end][1];
 return closed&&result.length<4?path:result
}
export function paint(ctx,paths,glyph=false,tolerance=.91){
 ctx.beginPath();
 for(const path of paths){
   const line=simplify(path,glyph ? .47 : tolerance);
   if(glyph){
     const last=line.length-1;
     for(let i=0;i<last;i++){
       const [x,y]=line[i],[a,b]=line[i+1];
       if(!i)ctx.moveTo((x+line[last-1][0])/2,(y+line[last-1][1])/2);
       ctx.quadraticCurveTo(x,y,(x+a)/2,(y+b)/2)
     }
   }else{
     ctx.moveTo(...line[0]);
     for(let i=1;i<line.length;i++)ctx.lineTo(...line[i])
   }
   ctx.closePath()
 }
 ctx.fillStyle="#000";ctx.fill("evenodd")
}
