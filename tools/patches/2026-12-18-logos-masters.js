/* ============================================================================
   2026-12-18 — W-204 (CR-0022): the review's logo.
     - Each built-in logo comes in two forms on a transparent ground (no box):
       a light one (white mark and words) for a dark ground and a dark one
       (black) for a light ground (buildtools/logos/make-logos.mjs makes them;
       buildtools/logos/logos.json holds them). BRAND_LOGO stays the light
       form, BRAND_LOGO_DARK is the dark form; an uploaded picture is both,
       as given.
     - A third built-in logo, "Centricity Global Private Client".
     - In every deck (full, picker, single slide) the logo is an object of the
       slide layout the slide uses, never of the slide, so View > Slide Master
       removes or replaces it once for every slide:
         "Content, dark title band"         the black title band, its gold
                                            rule and the foot band, with the
                                            light form at the right of the band
                                            (every content slide, base());
         "Picture, logo on a dark band"     the light form where the content
                                            slides carry it (the Disclaimer);
         "Picture, logo on a light corner"  the dark form at the upper right,
                                            left of the picture's thin vertical
                                            line (the section dividers).
       A layout is written only when a slide uses it. A full-slide picture
       (divider, Disclaimer) is the slide's background, so the layout's logo
       stands on it; the dividers' logo has no black plate.
     - The sidebar shows the chosen logo in both forms: on light slides and on
       dark title bars.
   Pinned by tools/regression/CR-0022-logos.js.

     node tools/patches/2026-12-18-logos-masters.js
   ========================================================================== */
'use strict';
const path = require('path');
const { applyPatch } = require('../patch-lib.js');

const DIR = path.join(__dirname, '..', '..', 'buildtools', 'logos');
const SRC = require(path.join(DIR, 'sources.json'));
const L = require(path.join(DIR, 'logos.json'));
const by = id => L.logos.find(l => l.id === id);

const OLD_LOGOS = 'var BRAND_LOGOS={invictus:"' + SRC.invictus + '",onedigital:"' + SRC.onedigital + '"};';
const NEW_LOGOS = 'var BRAND_LOGOS={' + ['invictus', 'onedigital', 'gpc'].map(id => id + ':"' + by(id).light + '"')
  .concat(['invictus', 'onedigital', 'gpc'].map(id => id + 'Dark:"' + by(id).dark + '"')).join(',') + '};';

const MASTERS = String.raw`    var W=13.333, Hh=7.5;
    /* W-204 (CR-0022): the logo is an object of the slide layout, never of the slide (View > Slide Master removes or
       replaces it once). BRAND_LOGO is the light form (white, for a dark ground), BRAND_LOGO_DARK the dark form (black,
       for a light ground); an uploaded picture is both, as given. A layout is defined when a slide first uses it.
       A layout's objects lie under the slide's, so the title band is the layout's too, and a full-slide picture is the
       slide's background. The Global Private Client logo, its tagline under its word, stands 0.62 in high on a dark band
       (the title's own margins, 0.14 in, above and below), the others 0.54 in; on the dividers' white corner it stands
       as large (0.62 in, top 0.16 in, right edge 12.15 in), the others 0.42 in. An uploaded picture has one form only, so
       on the dividers' white corner it keeps the black plate it always had; a built-in logo stands there in its dark form. */
    var __LG=(typeof BRAND_LOGO!=="undefined"&&BRAND_LOGO)?BRAND_LOGO:"", __LGD=(typeof BRAND_LOGO_DARK!=="undefined"&&BRAND_LOGO_DARK)?BRAND_LOGO_DARK:__LG, __MS={}, __BH=(typeof BRAND_LOGOS!=="undefined"&&__LG===BRAND_LOGOS.gpc)?0.62:0.54,
      __UP=!!__LG&&!(function(){ if(typeof BRAND_LOGOS==="undefined") return false; for(var k in BRAND_LOGOS){ if(BRAND_LOGOS[k]===__LG) return true; } return false; })();
    function __logoAt(lg, h, mw, right, top){ var ar=__imgAR(lg)||4.815, w=h*ar; if(w>mw){ w=mw; h=w/ar; } return {image:{data:lg,x:right-w,y:top==null?0.45-h/2:top,w:w,h:h}}; }
    function master(kind){
      if(__MS[kind]) return __MS[kind];
      var o=[], name;
      if(kind==="band"){ name="Content, dark title band";
        o.push({rect:{x:0,y:0,w:W,h:0.90,fill:{color:C.black},line:{type:"none"}}});
        o.push({rect:{x:0,y:0.88,w:W,h:0.05,fill:{color:C.gold},line:{type:"none"}}});
        o.push({rect:{x:0,y:7.23,w:W,h:0.27,fill:{color:C.black},line:{type:"none"}}});
        if(__LG) o.push(__logoAt(__LG,__BH,2.6,13.15));
      } else if(kind==="picDark"){ name="Picture, logo on a dark band"; if(__LG) o.push(__logoAt(__LG,__BH,2.6,13.15)); }
      else { name="Picture, logo on a light corner";
        if(__LGD){ var __c=__BH>0.54?__logoAt(__LGD,__BH,2.4,12.15,0.16):__logoAt(__LGD,0.42,2.2,12.15,0.16), __i=__c.image;
          if(__UP) o.push({text:{text:"",options:{shape:pptx.ShapeType.roundRect,x:__i.x-0.13,y:__i.y-0.09,w:__i.w+0.26,h:__i.h+0.18,rectRadius:0.05,fill:{color:"000000"},line:{type:"none"}}}});
          o.push(__c); } }
      pptx.defineSlideMaster({title:name, background:{color:"FFFFFF"}, objects:o});
      return (__MS[kind]=name);
    }
    /* a slide whose whole content is a supplied picture: the picture is the slide's background */
    function picSlide(kind, d){
      var s=pptx.addSlide({masterName:master(kind)});
      if(d) s.background={data:d, path:"picture."+(/^data:image\/jpe?g/i.test(d)?"jpeg":"png")}; else s.background={color:"FFFFFF"};
      return s;
    }
`;

const STAMP_OLD = String.raw`    /* The selected logo on a full-bleed slide. Plated in black because these
       slides are photography and a bare logo disappears into them. Silent when
       no logo is set — the picker allows none. */
    function stampLogo(s){
      try{
        var lg=(typeof BRAND_LOGO!=="undefined"&&BRAND_LOGO)?BRAND_LOGO:"";
        if(!lg) return;
        var ar=__imgAR(lg)||4.815, h=0.42, w=h*ar, mw=2.2;
        if(w>mw){ w=mw; h=w/ar; }
        var x=13.15-w, y=0.16;
        s.addShape(pptx.ShapeType.roundRect,{x:x-0.13,y:y-0.09,w:w+0.26,h:h+0.18,rectRadius:0.05,fill:{color:"000000"},line:{type:"none"}});
        s.addImage({data:lg,x:x,y:y,w:w,h:h});
      }catch(e){}
    }
    function sectionDivider(key){
      var s = pptx.addSlide();
      s.background = {color:"FFFFFF"};
      try{
        var d=(typeof TOPIC_SLIDES!=="undefined")?TOPIC_SLIDES[key]:null;
        if(d) s.addImage({data:d,x:0,y:0,w:W,h:Hh});
      }catch(e){}
      stampLogo(s);
      return s;`;
const STAMP_NEW = String.raw`    /* W-204 (CR-0022): a divider's picture is the slide's background; the logo, dark form on the picture's white
       upper right, left of its thin vertical line, is the layout's ("Picture, logo on a light corner"). */
    function sectionDivider(key){
      var d=(typeof TOPIC_SLIDES!=="undefined")?TOPIC_SLIDES[key]:null;
      var s = picSlide("light", d);
      return s;`;

const divider = k => ({
  label: 'deck: the ' + k + ' divider: picture as background, logo on the layout',
  from: 'var d=(typeof DIVIDERS!=="undefined")?DIVIDERS.' + k + ':""; if(d){ var s=pptx.addSlide(); s.background={color:"FFFFFF"}; s.addImage({data:d,x:0,y:0,w:W,h:Hh,sizing:{type:"contain",w:W,h:Hh}}); stampLogo(s); }',
  to: 'var d=(typeof DIVIDERS!=="undefined")?DIVIDERS.' + k + ':""; if(d){ picSlide("light", d); }',
});

const DISC_OLD = String.raw`      var s=pptx.addSlide(); s.background={color:'FFFFFF'};
      try{ var d=(typeof TOPIC_SLIDES!=='undefined')?TOPIC_SLIDES.disc:null; if(d) s.addImage({data:d,x:0,y:0,w:W,h:Hh}); }catch(e){}
      try{ var __lg=(typeof BRAND_LOGO!=='undefined'&&BRAND_LOGO)?BRAND_LOGO:'';
           if(__lg){ var __ar=__imgAR(__lg)||4.815, __h=0.54, __w=__h*__ar, __mw=2.6;
                     if(__w>__mw){ __w=__mw; __h=__w/__ar; }
                     s.addImage({data:__lg,x:13.15-__w,y:0.45-__h/2,w:__w,h:__h}); } }catch(e){}
`;
const DISC_NEW = String.raw`      /* W-204 (CR-0022): the picture is the slide's background; the logo (light form, on its black band) is the layout's */
      picSlide("picDark", (typeof TOPIC_SLIDES!=='undefined'&&TOPIC_SLIDES.disc)?TOPIC_SLIDES.disc:null);
`;

const BOOT_OLD = 'function setLogo(d,which){ BRAND_LOGO=d; var p=document.getElementById("logoPrev"); if(p)p.src=d; var bi=document.getElementById("logoInv"),bo=document.getElementById("logoOne"); if(bi&&bo){ bi.style.background=which==="inv"?"#BD9568":"#fff"; bi.style.color=which==="inv"?"#fff":"#000"; bo.style.background=which==="one"?"#BD9568":"#fff"; bo.style.color=which==="one"?"#fff":"#000"; } }\n';
const BOOT_NEW = 'function setLogo(d,which,dk){ /* W-204 (CR-0022): a built-in logo has a light form (BRAND_LOGO, for dark grounds) and a dark form (BRAND_LOGO_DARK, for light ones); an upload is both, as given. The sidebar shows both. */ BRAND_LOGO=d; BRAND_LOGO_DARK=dk||d; var p=document.getElementById("logoPrev"); if(p)p.src=d; var pd=document.getElementById("logoPrevDark"); if(pd)pd.src=BRAND_LOGO_DARK; [["logoInv","inv"],["logoOne","one"],["logoGpc","gpc"]].forEach(function(b){ var e=document.getElementById(b[0]); if(e){ e.style.background=which===b[1]?"#BD9568":"#fff"; e.style.color=which===b[1]?"#fff":"#000"; e.setAttribute("aria-pressed",which===b[1]?"true":"false"); } }); }\n';

applyPatch('W-204 logos: two forms, slide layouts, a third logo', [
  { label: 'data: the three built-in logos, each in a light and a dark form', from: OLD_LOGOS, to: NEW_LOGOS },
  { label: 'data: the dark form of the logo in use', from: '\nvar BRAND_LOGO=BRAND_LOGOS.invictus;\n', to: '\nvar BRAND_LOGO=BRAND_LOGOS.invictus;\nvar BRAND_LOGO_DARK=BRAND_LOGOS.invictusDark;\n' },
  { label: 'deck: the slide layouts that carry the logo', from: '    var W=13.333, Hh=7.5;\n', to: MASTERS },
  {
    label: 'deck: base() slides use the "Content, dark title band" layout',
    from: '      var s = pptx.addSlide();\n      s.background = {color:"FFFFFF"};\n      s.addShape(pptx.ShapeType.rect,{x:0,y:0,w:W,h:0.90,fill:{color:C.black},line:{type:"none"}});\n      s.addShape(pptx.ShapeType.rect,{x:0,y:0.88,w:W,h:0.05,fill:{color:C.gold},line:{type:"none"}});\n',
    to: '      var s = pptx.addSlide({masterName:master("band")});\n      s.background = {color:"FFFFFF"};\n',
  },
  {
    label: 'deck: base() places no logo and no foot band on the slide',
    from: '      try{ var __lg=(typeof BRAND_LOGO!=="undefined"&&BRAND_LOGO)?BRAND_LOGO:""; if(__lg){ var __ar=__imgAR(__lg)||4.815, __h=0.54, __w=__h*__ar, __mw=2.6; if(__w>__mw){ __w=__mw; __h=__w/__ar; } var __rx=13.15, __x=__rx-__w, __y=0.45-__h/2; s.addImage({data:__lg,x:__x,y:__y,w:__w,h:__h}); } }catch(e){}\n      s.addShape(pptx.ShapeType.rect,{x:0,y:7.23,w:W,h:0.27,fill:{color:C.black},line:{type:"none"}});\n',
    to: '      /* W-204 (CR-0022): the logo and the foot band are objects of the layout ("Content, dark title band") */\n',
  },
  { label: 'deck: section dividers (holdings, rebalancing)', from: STAMP_OLD, to: STAMP_NEW },
  divider('market'), divider('portfolio'), divider('annexure'),
  { label: 'deck: the Disclaimer', from: DISC_OLD, to: DISC_NEW },
  { label: 'boot: setLogo takes both forms', from: BOOT_OLD, to: BOOT_NEW },
  {
    label: 'boot: the three built-in logos',
    from: 'var bi=document.getElementById("logoInv"); if(bi) bi.onclick=function(){ setLogo(BRAND_LOGOS.invictus,"inv"); };\nvar bo=document.getElementById("logoOne"); if(bo) bo.onclick=function(){ setLogo(BRAND_LOGOS.onedigital,"one"); };\n',
    to: 'var bi=document.getElementById("logoInv"); if(bi) bi.onclick=function(){ setLogo(BRAND_LOGOS.invictus,"inv",BRAND_LOGOS.invictusDark); };\nvar bo=document.getElementById("logoOne"); if(bo) bo.onclick=function(){ setLogo(BRAND_LOGOS.onedigital,"one",BRAND_LOGOS.onedigitalDark); };\nvar bg=document.getElementById("logoGpc"); if(bg) bg.onclick=function(){ setLogo(BRAND_LOGOS.gpc,"gpc",BRAND_LOGOS.gpcDark); };\n',
  },
  {
    label: 'boot: the sidebar preview shows both forms at load',
    from: 'var pv=document.getElementById("logoPrev"); if(pv) pv.src=BRAND_LOGO;\n',
    to: 'var pv=document.getElementById("logoPrev"); if(pv) pv.src=BRAND_LOGO;\nvar pvd=document.getElementById("logoPrevDark"); if(pvd) pvd.src=BRAND_LOGO_DARK;\n',
  },
  {
    label: 'sidebar: the third logo and the preview in both forms',
    from: '          <label class="logobtn" style="padding:4px 8px;border:1px solid #BD9568;border-radius:4px;background:#fff;color:#000;cursor:pointer;font-family:Cambria;font-size:11.5px;">Upload&#8230;<input type="file" id="logoUp" accept="image/*" hidden></label>\n          <img id="logoPrev" alt="" style="height:26px;background:#000;border-radius:3px;padding:2px 4px;vertical-align:middle;margin-top:4px;">\n        </div>\n',
    to: '          <button type="button" id="logoGpc" class="logobtn" style="padding:4px 8px;border:1px solid #BD9568;border-radius:4px;background:#fff;color:#000;cursor:pointer;font-family:Cambria;font-size:11.5px;">Centricity Global Private Client</button>\n' +
      '          <label class="logobtn" style="padding:4px 8px;border:1px solid #BD9568;border-radius:4px;background:#fff;color:#000;cursor:pointer;font-family:Cambria;font-size:11.5px;">Upload&#8230;<input type="file" id="logoUp" accept="image/*" hidden></label>\n        </div>\n' +
      '        <div class="sb-logo-prev">\n          <figure><img id="logoPrevDark" alt="The chosen logo on light slides"><figcaption>on light slides</figcaption></figure>\n' +
      '          <figure class="dk"><img id="logoPrev" alt="The chosen logo on dark title bars"><figcaption>on dark title bars</figcaption></figure>\n        </div>\n',
  },
  {
    label: 'styles: the logo preview',
    from: '.sb-logo-row .logobtn{padding:4px 8px;border:1px solid #BD9568;border-radius:4px;font-family:Cambria;font-size:11.5px;cursor:pointer;}\n',
    to: '.sb-logo-row .logobtn{padding:4px 8px;border:1px solid #BD9568;border-radius:4px;font-family:Cambria;font-size:11.5px;cursor:pointer;}\n' +
      '.sb-logo-prev{display:flex;flex-direction:column;gap:6px;margin-top:8px;}\n.sb-logo-prev figure{margin:0;padding:6px 8px;border:1px solid #D9D9D9;border-radius:4px;background:#fff;}\n' +
      '.sb-logo-prev figure.dk{background:#000;border-color:#000;}\n.sb-logo-prev img{display:block;height:30px;width:auto;max-width:100%;object-fit:contain;}\n' +
      '.sb-logo-prev figcaption{font-family:Cambria;font-size:10.5px;color:#555;margin-top:3px;}\n.sb-logo-prev figure.dk figcaption{color:#DBC8B2;}\n',
  },
]);
