// No pre-indexed survey sheets in the public distribution. Use image detection.
export function sheetTraces(){return null}
export function traceLabels(list){
 return list.map(({text,x,y})=>({text,x,y,w:text.length*6,h:8,exactInk:true,traceId:text}))
}
export function traceHit(){return null}
export const matchingViews=[];
