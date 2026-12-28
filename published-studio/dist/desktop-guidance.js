export function desktopGuidance(dialog, english, hindi) {
 if(!dialog||dialog.querySelector('.desktop-guidance'))return;
 const note=document.createElement('aside');
 note.className='desktop-guidance';
 note.setAttribute('role','note');
 const recommended=document.createElement('strong');
 const detail=document.createElement('span');
 const hi=document.documentElement.lang==='hi';
 recommended.textContent=hi?'डेस्कटॉप बेहतर रहेगा':'Desktop recommended';
 detail.textContent=hi?hindi:english;
 note.append(recommended,detail);
 const anchor=dialog.querySelector('header')||dialog.querySelector('h2')||dialog.firstElementChild;
 if(anchor)anchor.after(note);else dialog.append(note)
}
