// Eine einzige zusammenhaengende Materie: der 3D-Schnitt durch ein 4D-Spiegelfraktal.
// Jede Faltung ist eine Spiegelung (Isometrie), jede Stufe eine Aehnlichkeit. Das
// Abstandsmass bleibt dadurch 1-Lipschitz und alle Flaechen bleiben eben wie Kristallflaechen.
export const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
#define PI 3.14159265
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
#ifdef LDR
vec4 enc(vec3 c){return vec4(sqrt(clamp(c/24.,0.,1.)),1);} vec3 dec(vec3 c){return c*c*24.;}
#else
vec4 enc(vec3 c){return vec4(min(c,vec3(600)),1);} vec3 dec(vec3 c){return c;}
#endif
`;
// Nur farbloses Licht vor Schwarz. Jede Farbe im Bild entsteht erst durch Brechung und Interferenz.
export const ENV = HEAD + `out vec4 o;uniform vec2 uR;
void main(){vec2 u=gl_FragCoord.xy/uR;float a=(u.x-.5)*2.*PI,b=(u.y-.5)*PI;vec3 d=vec3(cos(b)*sin(a),sin(b),-cos(b)*cos(a));
 vec3 c=vec3(.0015,.0018,.0024);
 for(int i=0;i<7;i++){float f=float(i);vec3 k=normalize(h33(vec3(f*3.1+2.,f+5.,9.))-.5),t=normalize(cross(k,vec3(.2,.9,.4))),w=cross(k,t);float z=dot(d,k);vec2 e=vec2(dot(d,t),dot(d,w))/max(z,.01);
  c+=smoothstep(.30,.02,abs(e.x))*smoothstep(1.5,.1,abs(e.y))*step(0.,z)*(i<3?.75:.30);}
 for(int i=0;i<60;i++){float f=float(i);vec3 k=normalize(h33(vec3(f*1.7+.3,f*2.3+4.,f+11.))-.5);float big=i<7?1.:0.,r=mix(.006+.009*h11(f),.020+.018*h11(f+9.),big),x=acos(clamp(dot(d,k),-1.,1.));c+=smoothstep(r,r*.5,x)*mix(90.,110.,big);}
 for(int l=0;l<2;l++){float g=l==0?10.:21.;vec3 p=d*g+float(l)*7.,i=floor(p),h=h33(i+float(l)*31.);float on=step(l==0?.80:.88,h13(i+2.)),x=length(fract(p)-.3-.4*h);c+=on*smoothstep(.15,.06,x)*(3.+30.*h.y*h.y*h.y);}
 o=enc(c);}`;

export const TRACE = HEAD + `out vec4 o;
uniform vec2 uR,uJ;uniform float uTan,uD,uZ,uTime;uniform int uSteps,uIn,uBounce,uIter;
uniform mat4 uA,uF;uniform vec4 uO,uG;uniform vec4 uP; // uP: innere Skalierung, Tracht, Groesse, Schalenbereich
uniform float uB;uniform vec2 uFar;uniform vec4 uM;uniform vec4 uK;                        // uM: Brechungsindex, Dispersion, Filmdicke, Druck   uK: Absorption, Kernlicht
uniform sampler2D uEnv;uniform mat3 uQ;
const float LAM=2.6;const float LL=.95551145;
// Spiegelgruppe F4: 1152 Kammern des 24-Zells. Ihre 3D-Schnitte sind Wuerfel, Oktaeder,
// Rhombendodekaeder und Sechskantprismen, also genau die Trachten natuerlicher Kristalle.
vec4 srt(vec4 p){p=abs(p);p.xy=p.x<p.y?p.yx:p.xy;p.zw=p.z<p.w?p.wz:p.zw;p.xz=p.x<p.z?p.zx:p.xz;p.yw=p.y<p.w?p.wy:p.yw;p.yz=p.y<p.z?p.zy:p.yz;return p;}
vec4 fold(vec4 p){p=srt(p);float t=.5*(p.x-p.y-p.z-p.w);if(t<0.){p-=t*vec4(1,-1,-1,-1);p=srt(p);}return p;}
// Aeussere Symmetrie 6/mmm: das Molekuelgitter von Eis und Quarz. Sie haelt das Kaleidoskop
// geordnet, waehrend sich der 4D-Schnitt in seiner Grundkammer frei verwandelt.
vec3 hex(vec3 p){p=abs(p);float t=p.x*.5-p.y*.8660254;if(t<0.){p.x-=t;p.y+=t*1.7320508;}t=p.y;if(t<0.)p.y=-p.y;
 return p;}
float gTrap;
float map(vec3 y){
 vec3 H=hex(uQ*y);float g=max(H.x,.62*H.x+.7846*H.z);vec4 q=uA*vec4(H,0);
 float k=floor(log(max(g,1e-6)/uZ)/LL),sc=uZ*exp(k*LL);q=fold(q*uB/sc);g/=sc;
 float far=smoothstep(uFar.x,uFar.y,sc),sz=uP.z*(1.-far)-far*.35; // aussen loest sich die Schale zu Splittern auf
 float s=uP.x,m=1.;gTrap=1e9;
 for(int i=0;i<uIter;i++){q-=uG;q=uF*q;q=q*s-uO*(s-1.);m*=s;q=fold(q);gTrap=min(gTrap,q.w/m*4.+.02*float(i));}
 float d=max(mix(q.x,(q.x+q.y)*.70710678,uP.y)-sz,(q.x+q.y+q.z)*.57735-sz*1.22)/(m*uB);
 d=max(d,max(1.05-g,g-uP.w));
 float b=min(g-1.,LAM-g)+.03;
 return min(d,b)*sc;}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));}
vec3 env(vec3 d,float lod){d=hex(uQ*d);return dec(textureLod(uEnv,vec2(atan(d.x,-d.z)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5),lod).rgb);}
vec3 fire(vec3 r,vec3 g,vec3 b,vec3 w,float lod){float s=length(r-b);if(s<.002)return env(g,lod)*w;
 float l=max(lod,log2(s*55.+1.)-.6);vec3 c=env(r,l)*vec3(.40,.02,.0)*w.r;c+=env(mix(r,g,.33),l)*vec3(.34,.08,.0)*w.r;c+=env(mix(r,g,.67),l)*vec3(.20,.24,.01)*w;
 c+=env(g,l)*vec3(.06,.33,.05)*w.g;c+=env(mix(g,b,.33),l)*vec3(.0,.24,.17)*w;c+=env(mix(g,b,.67),l)*vec3(.0,.08,.34)*w.b;c+=env(b,l)*vec3(.0,.01,.43)*w.b;return c;}
float fres(float c,float e){float k=1.-e*e*(1.-c*c);if(k<=0.)return 1.;k=sqrt(k);float a=(e*c-k)/(e*c+k),b=(c-e*k)/(c+e*k);return .5*(a*a+b*b);}
vec3 film(float c,float th){float n=1.33,ct=sqrt(1.-(1.-c*c)/(n*n));vec3 ph=4.*PI*n*th*ct/vec3(.64,.54,.45);return .5-.5*cos(ph);}
float glow(vec3 o,vec3 d,float t,float r){float s=-dot(o,d),q=sqrt(max(dot(o,o)-s*s,0.)+r*r);return (atan((t-s)/q)+atan(s/q))/q;}
void main(){
 vec2 uv=(gl_FragCoord.xy+uJ-.5*uR)/min(uR.x,uR.y)*2.;
 vec3 P=vec3(0,0,uD),D=normalize(vec3(uv*uTan,-1)),R=D,B=D,col=vec3(0),w=vec3(1),cw=vec3(1);
 float px=uTan*2./min(uR.x,uR.y),tot=0.,lod=0.;bool in_=false;float n1=uM.x,dn=uM.y;
 float t=max(0.,uD-3.4);P+=D*t;tot=t;
 for(int b=0;b<uBounce;b++){
  // Sphaerenverfolgung; innen auf dem Betrag desselben Feldes
  float s=0.,h=0.;bool hit=false;int M=b==0?uSteps:uIn;float mx=b==0?7.:4.;
  for(int i=0;i<M;i++){h=map(P+D*s);float a=in_?-h:h;float ep=max(px*(tot+s)*.6,2e-4);if(a<ep){hit=true;break;}s+=a*(b==0?.97:1.);if(s>mx||(!in_&&dot(P+D*s,P+D*s)>14.&&dot(P+D*s,D)>0.))break;}
  if(b>0&&!hit&&s<mx&&in_)hit=true; // Schrittvorrat erschoepft: an der engsten Stelle austreten
  vec3 g=uK.w*vec3(1.,.97,.93)*glow(P,D,min(s,6.),.045);
  if(in_){col+=w*cw*g*.18;w*=exp(-uK.rgb*s);}else col+=w*cw*g*.045;
  P+=D*s;tot+=s;
  if(!hit){col+=b==0?env(D,0.)*.0+vec3(.0016,.002,.003):w*fire(normalize(R),D,normalize(B),cw,lod);w=vec3(0);break;}
  float ep=max(px*tot,3e-4);vec3 n=nrm(P,ep*.8);if(dot(n,n)<.5)n=-D;float tr=gTrap;
  if(in_)n=-n;float c=-dot(n,D);if(c<.02){n=normalize(n-D*(.02-c+.01));c=.02;}
  float e=in_?n1:1./n1,F=fres(c,e);
  // hauchduenne Schicht auf jeder Netzebene: Dicke folgt der Faltung, nicht einer Farbtabelle
  vec3 fl=film(c,uM.z*(.6+.35*sin(tr*5.+length(P)*1.3)));
  vec3 L=normalize(-P);vec3 H=normalize(L-D);float sp=pow(max(dot(n,H),0.),700.)*9.+pow(max(dot(n,H),0.),60.)*.35;
  if(!in_){
   vec3 rf=reflect(D,n);col+=w*cw*(F*env(rf,b==0?0.:1.5)+(.035+F)*mix(vec3(.4),fl,.72)*env(rf,3.5)*1.4+uK.w*sp*(.3+fl)*.5);w*=1.-F;
   R=refract(normalize(R),n,1./(n1-dn));B=refract(normalize(B),n,1./(n1+dn));D=refract(D,n,e);P-=n*ep*2.;in_=true;
  }else if(F>.999){R=reflect(R,n);B=reflect(B,n);D=reflect(D,n);col+=w*cw*uK.w*sp*.12;P+=n*ep*2.;}
  else{
   vec3 r0=normalize(R),b0=normalize(B),T=refract(D,n,e),Tr=refract(r0,n,n1-dn),Tb=refract(b0,n,n1+dn),k=cw;if(dot(Tr,Tr)<.1){Tr=T;k.r*=.15;}if(dot(Tb,Tb)<.1){Tb=T;k.b*=.15;}
   if(F>.45){col+=w*(1.-F)*fire(Tr,T,Tb,k,lod);w*=F;R=reflect(R,n);B=reflect(B,n);D=reflect(D,n);P+=n*ep*2.;}
   else{col+=w*cw*F*fl*uK.w*sp*.4;w*=1.-F;cw=k;R=Tr;B=Tb;D=normalize(T);P-=n*ep*2.;in_=false;}
  }
  lod=min(lod+.4,3.);if(max(w.r,max(w.g,w.b))<.02)break;
 }
 if(max(w.r,max(w.g,w.b))>.02)col+=w*fire(normalize(R),D,normalize(B),cw,3.)*.6;
 if(any(isnan(col))||any(isinf(col)))col=vec3(0);
 o=enc(col);}`;

// Zeitliche Glaettung mit Nachbarschaftsklemme: kein Nachziehen, kein Flimmern
export const TAA = HEAD + `out vec4 o;uniform sampler2D uA,uH;uniform float uK;
void main(){ivec2 p=ivec2(gl_FragCoord.xy),z=textureSize(uA,0)-1;vec3 c=dec(texelFetch(uA,p,0).rgb),a=c,b=c,m=c;
 for(int i=0;i<4;i++){ivec2 q=clamp(p+ivec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0),ivec2(0),z);vec3 e=dec(texelFetch(uA,q,0).rgb);a=min(a,e);b=max(b,e);m+=e;}m/=5.;
 vec3 h=clamp(dec(texelFetch(uH,p,0).rgb),mix(m,a,1.25),mix(m,b,1.25));
 float wc=uK/(1.+max(c.r,max(c.g,c.b))),wh=(1.-uK)/(1.+max(h.r,max(h.g,h.b)));o=enc(max((c*wc+h*wh)/(wc+wh),0.));}`;
export const DOWN = HEAD + `out vec4 o;uniform sampler2D uA;uniform vec2 uR;uniform float uF;
void main(){vec2 p=1./vec2(textureSize(uA,0)),u=gl_FragCoord.xy/uR;vec3 c=vec3(0);float s=0.;
 for(int i=0;i<4;i++){vec3 e=dec(textureLod(uA,u+p*vec2(i&1,i>>1)*2.-p,0.).rgb);float l=max(e.r,max(e.g,e.b));if(uF>0.)e*=max(l-.75,0.)/(l+1e-4);float w=uF>0.?1./(1.+l*.12):1.;c+=e*w;s+=w;}o=enc(c/s);}`;
export const UP = HEAD + `out vec4 o;uniform sampler2D uA,uH;uniform vec2 uR;uniform float uK;
void main(){vec2 p=1./vec2(textureSize(uA,0)),u=gl_FragCoord.xy/uR;vec3 c=dec(textureLod(uA,u,0.).rgb)*4.;
 for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;c+=dec(textureLod(uA,u+p*k,0.).rgb);c+=dec(textureLod(uA,u+p*(i<2?vec2(k.x,0):vec2(0,k.x))*1.5,0.).rgb)*2.;}
 o=enc(c/16.*uK+dec(textureLod(uH,u,0.).rgb));}`;
export const FINAL = HEAD + `out vec4 o;uniform sampler2D uA,uB;uniform vec2 uR;uniform float uT,uFade;
vec3 S(vec2 u){return dec(textureLod(uA,u,0.).rgb);}
vec3 aces(vec3 x){x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
void main(){vec2 u=gl_FragCoord.xy/uR,p=1./vec2(textureSize(uA,0));vec3 c=S(u);
 vec3 n=(S(u+vec2(p.x,0))+S(u-vec2(p.x,0))+S(u+vec2(0,p.y))+S(u-vec2(0,p.y)))*.25;
 vec3 k=c/(1.+c),j=n/(1.+n);k=clamp(k+(k-j)*.35,0.,.9985);c=k/(1.-k);
 c+=dec(textureLod(uB,u,0.).rgb)*.10;vec2 v=u-.5;c*=1.-dot(v,v)*.55;
 c=aces(c*1.25*uFade);c=pow(c,vec3(1./2.2));c+=(h12(gl_FragCoord.xy+fract(uT)*91.)-.5)/180.;o=vec4(c,1);}`;
