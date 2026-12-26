// Keep the active control visible when Safari resizes its visual viewport.
const viewport=window.visualViewport;
if(viewport){
  let frame;
  function revealField(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      const field=document.activeElement;
      if(!field?.matches("input,textarea,select")||viewport.scale!==1||
         !matchMedia("(max-width:900px), (max-height:520px) and (pointer:coarse)").matches)return;
      const panel=field.closest(".control-panel,.result-panel,.sheet,.sat-picker,.google-panel");
      if(!panel)return;
      const box=field.getBoundingClientRect(), top=viewport.offsetTop;
      if(box.bottom>top+viewport.height-10||box.top<top+10)
        field.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
    });
  }
  viewport.addEventListener("resize",revealField);
  document.addEventListener("focusin",revealField);
}
