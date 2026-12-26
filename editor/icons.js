'use strict';
// Each icon has a visible label or a title and an accessible name.
const penIcon=(()=>{
 const paths={
  select:'M5 3l15 10-7 1-3 7z M13 14l5 6',
  pan:'M7 12V6a1.6 1.6 0 0 1 3.2 0v5-7a1.6 1.6 0 0 1 3.2 0v7-5.8a1.6 1.6 0 0 1 3.2 0V12 8a1.6 1.6 0 0 1 3.2 0v6c0 5-2.8 7.5-6.8 7.5-3 0-5-1.6-6.5-4L3.1 12a1.8 1.8 0 0 1 2.8-2L7 12',
  terrain:'M2 19L10 4l5 9 2-4 5 10z M6 12l3-1 2 2 2-3M12 19l3-6',
  place:'M3 20V8H2V3h3v2h2V3h3v5H9v4h6V8h-1V3h3v2h2V3h3v5h-1v12z M3 9h6m6 0h6M10 20v-3a2 2 0 0 1 4 0v3M6 13v2m12-2v2',
  road:'M4 21l6-18m10 18L14 3M12 6v2m0 4v2m0 4v2',
  river:'M8 3C0 10 16 11 8 21M15 3C8 11 24 11 16 21M3 13q3 0 3 3m12-9 3-2',
  sea:'M3 15h18l-3 4H6z M12 2v13M12 3L4 12h8M15 6l5 6h-5z M3 21q2-1 4 0t4 0 4 0 4 0 3 0',
  label:'M4 7V4h16v3M12 4v16m-4 0h8M8 6h6',
  measure:'M3 16L16 3l5 5L8 21zM7 13l2 2m1-5 3 3m0-6 2 2m1-5 3 3',
  reference:'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  save:'M4 3h12l4 4v14H4z M8 3v6h8V3M8 21v-7h8v7',
  new:'M6 3h8l5 5v13H6z M14 3v6h5 M9 15h7m-3.5-3.5v7',
  folder:'M2 7V5h7l3 3h9v3M2 7v12h17l3-8H6L2 19',
  download:'M4 16v4h16v-4M12 3v12m-5-5 5 5 5-5',
  undo:'M9 5L4 10l5 5M4 10h10q6 0 6 6v2',
  redo:'M15 5l5 5-5 5m5-5H10q-6 0-6 6v2',
  pencil:'M4 16L16 4q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',
  erase:'M3 13L13 3l8 8-10 10H8l-5-5q-1-2 0-3z M7 9l8 8m-7 4h13',
  hide:'M3 3l18 18 M10 6q6-1 12 6l-3 3M6 7l-4 5q6 8 14 5',
  show:'M2 12Q12-1 22 12 12 25 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  close:'M6 6l12 12M6 18L18 6',
  grid:'M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18',
  layers:'M2 8l10-5 10 5-10 5z M2 12l10 5 10-5M2 16l10 5 10-5',
  snap:'M4 4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 0 1-16 0zM4 9h5m6 0h5',
  find:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.2',
  panel:'M2 4h20v16H2zM9 4v16M5 9h1m-1 4h1',
  collapse:'M5 5v14m13-13-6 6 6 6',
  fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  up:'M5 14l7-7 7 7',down:'M5 10l7 7 7-7',
  locked:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  unlocked:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0M12 14v3',
  delete:'M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-8 5v6m4-6v6',
  copy:'M8 8h12v13H8z M4 17V4h12',
  check:'M4 12l6 6L20 6',
  convert:'M4 10V4h6M4 4l7 7m9 3v6h-6m6 0-7-7',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.4'
 };
 function icon(key){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('icon');
  p.setAttribute('d',paths[key]||paths.info);svg.append(p);return svg
 }
 for(const el of document.querySelectorAll('[data-icon]'))el.prepend(icon(el.dataset.icon));
 return icon
})();
