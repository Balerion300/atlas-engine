const atlasStyle={
  "schema": 1,
  "id": "glass-ink",
  "version": "1.0.0",
  "world": "glass-coast",
  "worldVersion": "1.0.0",
  "defaults": {
    "port": "port",
    "tower": "tower",
    "fort": "fort",
    "village": "village"
  }
};
if(typeof module!=="undefined"&&module.exports)module.exports=atlasStyle;
const palettes={
 'Sea glass':['#88b6b5','#efe5bd','#203d39','#fffcdf','#ad4828','#f1f5d6','#81946a','#a44224'],
 Sepia:['#b8a47a','#f7eed2','#453022','#fff6db','#935427','#fff1ce','#aa895a','#9a3319'],
 'Blue hour':['#122f45','#284b5e','#f2d9a8','#16354c','#e29a62','#93b8c5','#6a9096','#ffab5d']
};
const colourKeys=['ocean','land','ink','paper','accent','wave','wood','route'];
const icons={
 Illustrated:{
 port:['M-30-8Q-12 0 0-5T30-10 M-19-10L-27-15H-5L-11-10Z M-17-15V-35L-25-18H-17 M-14-31L-8-18H-14Z M1-6V-19H8V-30H18V-22H26V-8Z','M-1-18L5-27 12-18Z M6-29L13-38 20-29Z M13-20L21-28 29-20Z M3-6V-13H6V-7M17-8V-15H22V-8Z'],
 tower:['M-22-6L-11-10-9-28H10L12-9 22-6Z M-11-25H12','M-15-28L0-39 15-28Z M-3-7V-14Q0-19 3-14V-7Z M-3-24V-20M3-24V-20'],
 fort:['M-24-6V-28H-27V-34H-21V-31H-18V-34H-12V-28H-14V-22H-9V-35H9V-22H14V-28H12V-34H18V-31H21V-34H27V-28H24V-6Z M-14-22V-6M14-22V-6 M-24-27H-14M24-27H14','M-5-6V-13Q0-20 5-13V-6Z M-12-34L0-40 12-34Z M-3-30V-25M3-30V-25 M-19-22V-15M19-22V-15'],
 village:['M-25-6V-17H-14V-22H-6V-28H9V-20H16V-16H25V-6Z M-11-17V-6 M6-18V-6','M-29-16L-20-26-10-16Z M-12-25L0-37 12-25Z M4-16L15-26 28-16Z M-5-7V-14H0V-7M14-8V-12H17V-8']
 },
 'Survey marks':{port:['M-12-18H12V-6H-12Z','M-4-18L0-27 4-18Z'],tower:['M0-26L12-6H-12Z','M0-18L4-10H-4Z'],fort:['M-12-28H12V-6H-12Z','M-6-22H6V-12H-6Z'],village:['M0-26L10-16 0-6-10-16Z','M0-20L4-16 0-12-4-16Z']},
 'Plain dots':Object.fromEntries(Object.keys(atlasStyle.defaults).map(kind=>[kind,['','']]))
};
// The standalone study reads the variables above directly. The reader build
// reuses the same symbols and colour swatches without changing the saved pack.
if(typeof module!=='undefined'&&module.exports)Object.defineProperties(atlasStyle,{
 colours:{value:Object.fromEntries(colourKeys.map((k,i)=>[k,palettes['Sea glass'][i]]))},
 illustrations:{value:icons.Illustrated}
});
