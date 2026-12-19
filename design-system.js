(function attachBobikDesign(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.BobikDesign=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 const MODES=Object.freeze({
  dark:Object.freeze({bg:'#263744',surface:'#2C3D4B',elevated:'#344958',text:'#F0F5F8',text2:'#AFC0CB',text3:'#B4C2CC',accent:'#5B94FF',glass:'rgba(166,207,229,.18)'}),
  light:Object.freeze({bg:'#F2F7FA',surface:'#FBFDFF',elevated:'#EDF4F8',text:'#1B303E',text2:'#496173',text3:'#495F70',accent:'#2F6BFF',glass:'rgba(255,255,255,.62)'})
 });
 const COLOR_THEMES=Object.freeze({
  classic:Object.freeze({name:'Классика',accent:'#5B94FF',outgoing:['#2E6AFF','#6A4CF0'],tint:'#5B94FF'}),
  ocean:Object.freeze({name:'Океан',accent:'#2CC4E0',outgoing:['#0B7EA3','#2563EB'],tint:'#2CC4E0'}),
  graphite:Object.freeze({name:'Графит',accent:'#AEB8C8',outgoing:['#5B6578','#3C4556'],tint:null}),
  amber:Object.freeze({name:'Янтарь',accent:'#FFB020',outgoing:['#FFB020','#FF8A00'],tint:'#FFB020'}),
  sakura:Object.freeze({name:'Сакура',accent:'#FF7AB6',outgoing:['#C72E78','#8E3FCB'],tint:'#FF7AB6'}),
  emerald:Object.freeze({name:'Изумруд',accent:'#2DD4A0',outgoing:['#0B7A5F','#0E6B8A'],tint:'#2DD4A0'}),
  sunset:Object.freeze({name:'Закат',accent:'#FF7A59',outgoing:['#CC3D17','#B8286E'],tint:'#FF7A59'}),
  midnight:Object.freeze({name:'Полночь',accent:'#7C8CFF',outgoing:['#4F5BD5','#7B3FE4'],tint:null,oled:true})
 });
 const WALLPAPERS=Object.freeze({
  bobik:Object.freeze({name:'Бобик',emoji:['🐶','🐾'],dark:['#263744','#304958'],light:['#f2f7fa','#e2edf3'],intensity:.12}),
  gorilla:Object.freeze({name:'Горилла и банан',emoji:['🦍','🍌'],dark:['#17251d','#2a3d2d'],light:['#eef4e8','#dce9d3'],intensity:.1}),
  hedgehog:Object.freeze({name:'Ёжики и яблоки',emoji:['🦔','🍎'],dark:['#2c211d','#4a3427'],light:['#f8efe3','#eadac7'],intensity:.1}),
  raccoon:Object.freeze({name:'Еноты и мусор',emoji:['🦝','🗑️'],dark:['#151d29','#263242'],light:['#edf1f6','#dce3eb'],intensity:.1}),
  snake:Object.freeze({name:'Змейки и растения',emoji:['🐍','🌿','🍃','🌱'],dark:['#10251f','#173a30'],light:['#eaf5ee','#d7ecdf'],intensity:.11}),
  dawn:Object.freeze({name:'Рассвет',emoji:[],dark:['#2a1a2c','#493143'],light:['#fff0e6','#f3d9d1'],intensity:0}),
  depth:Object.freeze({name:'Глубина',emoji:[],dark:['#071827','#12364d'],light:['#e8f3fa','#d1e4f0'],intensity:0}),
  mist:Object.freeze({name:'Туман',emoji:[],dark:['#202633','#353d4d'],light:['#f2f3f5','#e0e5e9'],intensity:0}),
  ink:Object.freeze({name:'Чернила',emoji:[],dark:['#090b10','#11151d'],light:['#ebeef3','#d8dfe9'],intensity:0}),
  custom:Object.freeze({name:'Своё фото',emoji:[],dark:['#10151d','#202a38'],light:['#eef1f5','#dfe6ee'],intensity:0})
 });
 const STATUS=Object.freeze({success:'#34D399',warning:'#FBBF24',danger:'#FF5D6C'});
 const MOTION=Object.freeze({duration:Object.freeze({fast:120,standard:200,slow:320,emphasis:500}),spring:Object.freeze({snappy:'cubic-bezier(.2,.85,.25,1)',soft:'cubic-bezier(.22,.61,.36,1)',bouncy:'cubic-bezier(.2,1.25,.35,1)'})});
 const SPACE=Object.freeze([0,4,8,12,16,24,32,40,48]);
 const tileCache=new Map();
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 function rgb(hex){const s=String(hex).replace('#','');return [0,2,4].map(i=>parseInt(s.slice(i,i+2),16))}
 function hex([r,g,b]){return '#'+[r,g,b].map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase()}
 function mix(a,b,amount){const x=rgb(a),y=rgb(b);return hex(x.map((v,i)=>v*(1-amount)+y[i]*amount))}
 function luminance(color){return rgb(color).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)}
 function contrastRatio(foreground,background){const a=luminance(foreground),b=luminance(background);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}
 function bestContrastText(backgrounds){return ['#FFFFFF','#111318'].map(color=>({color,score:Math.min(...backgrounds.map(bg=>contrastRatio(color,bg)))})).sort((a,b)=>b.score-a.score)[0].color}
 function accessibleAccent(color,backgrounds){if(Math.min(...backgrounds.map(bg=>contrastRatio(color,bg)))>=4.5)return color;const target=luminance(backgrounds[0])>.5?'#000000':'#FFFFFF';for(let amount=.08;amount<=.96;amount+=.04){const candidate=mix(color,target,amount);if(Math.min(...backgrounds.map(bg=>contrastRatio(candidate,bg)))>=4.5)return candidate}return bestContrastText(backgrounds)}
 function resolveTheme(mode='dark',themeId='classic'){
  const base=MODES[mode==='light'?'light':'dark'],theme=COLOR_THEMES[themeId]||COLOR_THEMES.classic,fade=theme.tint?0.055:0;
  const bg=theme.oled&&mode!=='light'?'#000000':fade?mix(base.bg,theme.tint,fade):base.bg;
  const surface=theme.oled&&mode!=='light'?'#090B12':fade?mix(base.surface,theme.tint,fade*.75):base.surface;
  const elevated=theme.oled&&mode!=='light'?'#121626':fade?mix(base.elevated,theme.tint,fade*.55):base.elevated;
  const accent=theme.accent,wallpaperBackgrounds=Object.values(WALLPAPERS).flatMap(wallpaper=>wallpaper[mode==='light'?'light':'dark']),accentText=accessibleAccent(accent,[bg,surface,elevated,...wallpaperBackgrounds]);
  return Object.freeze({mode,theme:themeId,name:theme.name,bg,surface,elevated,text:base.text,text2:base.text2,text3:base.text3,accent,accentText,outgoingStart:theme.outgoing[0],outgoingEnd:theme.outgoing[1],outgoingText:bestContrastText(theme.outgoing),incomingText:base.text,glass:base.glass,status:STATUS,oled:!!theme.oled});
 }
 function wallpaperGradient(id,mode){const wp=WALLPAPERS[id]||WALLPAPERS.bobik,colors=wp[mode==='light'?'light':'dark'];return 'linear-gradient(145deg,'+colors[0]+','+colors[1]+')'}
 const positions=Object.freeze([
  [10,10,22,-14],[108,48,30,-14],[211,53,23,11],[307,71,21,-7],[54,139,19,-7],
  [154,149,21,18],[258,158,30,-12],[24,234,23,13],[116,254,22,8],[211,257,28,-18],[310,310,20,16]
 ]);
 function wallpaperTile(id,mode='dark',dpr=1,intensity){
  const wp=WALLPAPERS[id]||WALLPAPERS.bobik;if(!wp.emoji.length)return '';
  const ratio=Math.min(2,Math.max(1,Number(dpr)||1)),alpha=clamp(Number.isFinite(Number(intensity))?Number(intensity):wp.intensity,0,.22),key=[id,mode,ratio,alpha.toFixed(3)].join(':');
  if(tileCache.has(key))return tileCache.get(key);
  if(Math.abs(alpha-wp.intensity)<.001){const stored=readWallpaperTileCache(id,mode,ratio);if(stored){tileCache.set(key,stored);return stored}}
  const glyphs=positions.flatMap((pos,i)=>{
   const emoji=wp.emoji[i%wp.emoji.length],[x,y,size,rot]=pos,glyph=offsetX=>offsetY=>'<text text-anchor="middle" dominant-baseline="central" x="'+(x+offsetX)+'" y="'+(y+offsetY)+'" font-size="'+size+'" transform="rotate('+rot+' '+(x+offsetX)+' '+(y+offsetY)+')">'+emoji+'</text>';
   const xs=x<size?[-320,0]:x>320-size?[0,320]:[0],ys=y<size?[-320,0]:y>320-size?[0,320]:[0];return xs.flatMap(offsetX=>ys.map(glyph(offsetX)));
  }).join('');
  const px=320*ratio,svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+px+'" height="'+px+'" viewBox="0 0 320 320"><g font-family="Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif" opacity="'+alpha.toFixed(3)+'">'+glyphs+'</g></svg>';
  const uri='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';tileCache.set(key,uri);
  if(tileCache.size>24)tileCache.delete(tileCache.keys().next().value);
  if(Math.abs(alpha-wp.intensity)<.001){try{localStorage.setItem('bg-wallpaper-tile-v1:'+id+':'+mode+':'+ratio,uri)}catch(_){}}
  return uri;
 }
 function readWallpaperTileCache(id,mode,dpr=1){const key='bg-wallpaper-tile-v1:'+id+':'+mode+':'+Math.min(2,Math.max(1,Number(dpr)||1));try{return localStorage.getItem(key)||''}catch(_){return ''}}
 return Object.freeze({MODES,COLOR_THEMES,WALLPAPERS,STATUS,MOTION,SPACE,contrastRatio,bestContrastText,accessibleAccent,resolveTheme,wallpaperGradient,wallpaperTile,readWallpaperTileCache,mix});
});
