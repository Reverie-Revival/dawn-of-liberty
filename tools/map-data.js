// HOW TO RE-RUN THIS (it makes src/ne-geo.js from Natural Earth files; only needed if the map data is ever refreshed):
//   1. Make an EMPTY folder and download these files from github.com/nvkelso/natural-earth-vector (the geojson/ folder) into it:
//        ne_10m_land.geojson, ne_10m_lakes.geojson, ne_10m_lakes_north_america.geojson, ne_10m_rivers_north_america.geojson
//      (check their git blob SHA-1s against src/MAP-DATA.md before using them).
//   2. Run:  /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc tools/map-data.js -- <that folder> src/ne-geo.js
//   Note: it reads all four files (ne_10m_lakes.geojson holds the large lakes such as the Great Lakes). It reads them as plain JSON only.
// ----------------------------------------------------------------------------------------------------------------------------
// Cuts the East Coast out of Natural Earth data, simplifies it and writes a small JS data file.
// Reads the files only as JSON; keeps coordinates and English names, nothing else.
var dir = arguments[0], out = arguments[1];
var W=-90, E=-50, S=24.3, N=50, TOL=0.004;
function clipRing(ring){ // Sutherland-Hodgman against the box
  var edges=[[function(p){return p[0]>=W},function(a,b){var t=(W-a[0])/(b[0]-a[0]);return [W,a[1]+t*(b[1]-a[1])]}],
             [function(p){return p[0]<=E},function(a,b){var t=(E-a[0])/(b[0]-a[0]);return [E,a[1]+t*(b[1]-a[1])]}],
             [function(p){return p[1]>=S},function(a,b){var t=(S-a[1])/(b[1]-a[1]);return [a[0]+t*(b[0]-a[0]),S]}],
             [function(p){return p[1]<=N},function(a,b){var t=(N-a[1])/(b[1]-a[1]);return [a[0]+t*(b[0]-a[0]),N]}]];
  var pts=ring;
  edges.forEach(function(e){ var inside=e[0], cut=e[1], res=[];
    for(var i=0;i<pts.length;i++){ var cur=pts[i], prev=pts[(i+pts.length-1)%pts.length];
      if(inside(cur)){ if(!inside(prev)) res.push(cut(prev,cur)); res.push(cur); }
      else if(inside(prev)) res.push(cut(prev,cur)); }
    pts=res; });
  return pts;
}
function dp(pts,tol){ if(pts.length<3) return pts; var keep=new Array(pts.length); keep[0]=keep[pts.length-1]=true;
  var stack=[[0,pts.length-1]]; while(stack.length){ var s=stack.pop(), a=pts[s[0]], b=pts[s[1]], best=-1, bi=-1;
    for(var i=s[0]+1;i<s[1];i++){ var p=pts[i], dx=b[0]-a[0], dy=b[1]-a[1], L=dx*dx+dy*dy, d;
      if(L===0) d=Math.hypot(p[0]-a[0],p[1]-a[1]); else { var t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L)); d=Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy); }
      if(d>best){best=d;bi=i;} }
    if(best>tol){ keep[bi]=true; stack.push([s[0],bi],[bi,s[1]]); } }
  return pts.filter(function(_,i){return keep[i];}); }
function r(p){ return [Math.round(p[0]*1000)/1000, Math.round(p[1]*1000)/1000]; }
function polys(geom){ if(!geom) return []; return geom.type==="Polygon"?[geom.coordinates]:geom.type==="MultiPolygon"?geom.coordinates:[]; }
function lines(geom){ if(!geom) return []; return geom.type==="LineString"?[geom.coordinates]:geom.type==="MultiLineString"?geom.coordinates:[]; }
function load(n){ return JSON.parse(read(dir+"/"+n+".geojson")).features; }
var land=[]; load("ne_10m_land").forEach(function(f){ polys(f.geometry).forEach(function(poly){
  var ring=clipRing(poly[0]); if(ring.length<4) return; ring=dp(ring,TOL).map(r); if(ring.length>=4) land.push(ring); }); });
var lakes=[]; load("ne_10m_lakes_north_america").concat(load("ne_10m_lakes").filter(function(f){return f.properties&&f.properties.scalerank<=3;})).forEach(function(f){ polys(f.geometry).forEach(function(poly){
  var ring=clipRing(poly[0]); if(ring.length<4) return; ring=dp(ring,TOL).map(r); if(ring.length<4) return;
  var minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9; ring.forEach(function(p){minx=Math.min(minx,p[0]);maxx=Math.max(maxx,p[0]);miny=Math.min(miny,p[1]);maxy=Math.max(maxy,p[1]);});
  if((maxx-minx)*(maxy-miny)<0.002) return; // drop tiny ponds
  lakes.push({name:String((f.properties&&(f.properties.name_en||f.properties.name))||"").replace(/[^A-Za-z .'-]/g,""), ring:ring}); }); });
var rivers=[]; load("ne_10m_rivers_north_america").forEach(function(f){ lines(f.geometry).forEach(function(l){
  var seg=[], segs=[]; l.forEach(function(p){ if(p[0]>=W&&p[0]<=E&&p[1]>=S&&p[1]<=N) seg.push(p); else { if(seg.length>1) segs.push(seg); seg=[]; } }); if(seg.length>1) segs.push(seg);
  segs.forEach(function(s){ s=dp(s,TOL).map(r); if(s.length>1) rivers.push({name:String((f.properties&&(f.properties.name_en||f.properties.name))||"").replace(/[^A-Za-z .'-]/g,""), rank:(f.properties&&f.properties.scalerank)|0, line:s}); }); }); });
var head="// Natural Earth map data (public domain, https://www.naturalearthdata.com), cut to the East Coast and simplified.\n"+
"// Source: github.com/nvkelso/natural-earth-vector geojson/ (version 5.2.0-pre), files ne_10m_land, ne_10m_lakes (large lakes only),\n"+
"// ne_10m_lakes_north_america, ne_10m_rivers_north_america. Converted 2026-12-24. See src/MAP-DATA.md.\n"+
"// Box: longitude "+W+" to "+E+", latitude "+S+" to "+N+". Points are [longitude, latitude].\n";
var body="var NE_GEO = "+JSON.stringify({box:[W,S,E,N],land:land,lakes:lakes,rivers:rivers})+";\n";
writeFile(out, head+body);
print("land rings "+land.length+", lakes "+lakes.length+", rivers "+rivers.length+", chars "+(head+body).length);
