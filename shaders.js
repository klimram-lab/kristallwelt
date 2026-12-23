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
  c+=smoothstep(.26,.17,abs(e.x))*smoothstep(1.3,.7,abs(e.y))*step(0.,z)*(i<4?1.9:.65)*(.22+.78*pow(clamp(.5+.5*e.y/1.3,0.,1.),1.7))*(.75+.25*smoothstep(-.1,.1,sin(e.y*13.+f)));}
 for(int i=0;i<60;i++){float f=float(i);vec3 k=normalize(h33(vec3(f*1.7+.3,f*2.3+4.,f+11.))-.5);float big=i<7?1.:0.,r=mix(.006+.009*h11(f),.020+.018*h11(f+9.),big),x=acos(clamp(dot(d,k),-1.,1.));c+=smoothstep(r,r*.5,x)*mix(90.,110.,big);}
 for(int l=0;l<2;l++){float g=l==0?10.:21.;vec3 p=d*g+float(l)*7.,i=floor(p),h=h33(i+float(l)*31.);float on=step(l==0?.80:.88,h13(i+2.)),x=length(fract(p)-.3-.4*h);c+=on*smoothstep(.15,.06,x)*(3.+30.*h.y*h.y*h.y);}
 o=enc(c);}`;

export const TRACE = HEAD + `out vec4 o;
uniform vec2 uR,uJ;uniform float uPx,uBev,uTan,uD,uZ,uTime;uniform int uSteps,uIn,uBounce,uFi;
const int NS=6;
uniform mat4 uA[NS],uF[NS],uF2[NS];uniform vec4 uO[NS],uG[NS],uP[NS],uT[NS]; // je Schale eine eigene Gestalt
// uP: Skalierung, Tracht, Groesse, zweite Stufe   uT: Stufenbau aussen, Stufengruben, Stufenhoehe, Skelettbreite
uniform vec4 uH;uniform vec3 uC;  // uH: Streckung (Nadel/Blaettchen) und groesster Faktor   uC: Kappungen der Ecken und Kanten
uniform float uB;uniform vec4 uM;uniform vec4 uK;                        // uM: Brechungsindex, Dispersion, Filmdicke, Druck   uK: Absorption, Kernlicht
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
float gTrap;bool gFine=true; // nach der zweiten Brechung genuegt die Grundgestalt: feinere Flaechen waeren dort nur Rauschen
// Treppe aus Netzebenen: Vereinigung achsparalleler Stufen, deren Ecken auf der Ebene .62x+.7846z=c liegen
float stair(float x,float z,float c,float dz){float dx=1.2655*dz,x0=c/.62,n=max(floor((z-x+x0)/(dx+dz)),0.);
 return min(max(x-x0+n*dx,z-n*dz),max(x-x0+(n+1.)*dx,z-(n+1.)*dz));}
float map(vec3 y){
 vec3 H=hex(uQ*y);float g=max(H.x,.62*H.x+.7846*H.z);
 float k=floor(log(max(g,1e-6)/uZ)/LL),sc=uZ*exp(k*LL);int j=int(clamp(1.-k,0.,float(NS-1)));H/=sc;g/=sc;
 vec4 P=uP[j],T=uT[j];vec4 q=fold(uA[j]*vec4(H*uH.xyz*uB,0));
 float s=P.x,m=s;q=fold(uF[j]*(q-uG[j])*s-uO[j]*(s-1.));gTrap=q.w/s*4.;
 if(gFine&&P.w>.01){s=1.+.85*P.w;m*=s;q=fold(uF2[j]*q*s-uO[j].yxzw*(s-1.)*.9);gTrap=min(gTrap,q.w/m*4.+.02);}
 float sz=P.z,f2=(q.x+q.y)*.70710678,u=mix(q.x,f2,P.y),f3=(q.x+q.y+q.z)*.57735;
 float d=max(max(u-sz,f3-sz*uC.x),(q.x+q.y+q.z+q.w)*.5-sz*uC.y);
 if(gFine&&T.y>.01){ // Trichterkristall: Flaechen wachsen vom Rand her und sinken zur Mitte in Stufen ein
  float v=max(q.y,(q.y+q.z)*.70710678),a=T.z,b=a*1.3,n=clamp(floor((sz-a-u-v+.62)/(a+b)),0.,3.),n2=min(n+1.,3.);
  float pit=min(max(sz-(n+1.)*a-u,v-.62+n*b),max(sz-(n2+1.)*a-u,v-.62+n2*b));d=mix(d,max(d,-pit),T.y);}
 d/=m*uB*uH.w;
 float cap=g-2.42,inn=1.05-g;
 if(T.x>.01){float so=max(stair(H.x,H.z,2.46,T.z*1.9),H.x-2.40),si=stair(H.x,H.z,1.17,T.z*1.1);cap=mix(cap,so,T.x);inn=mix(inn,-si,T.x);
  float rib=max(max(so,-so-.30),(.57735*H.x-H.y)*.8660254-T.w);d=max(min(d,rib+(1.-T.x)*.4),max(cap,inn));}
 else d=max(d,max(cap,inn));
 return min(d,min(g-1.,LAM-g)+.03)*sc;}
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
 float dep=0.,px=uPx,tot=0.,lod=0.;bool in_=false;float n1=uM.x,dn=uM.y;
 float t=max(0.,uD-3.4);P+=D*t;tot=t;
 for(int b=0;b<uBounce;b++){
  // Sphaerenverfolgung; innen auf dem Betrag desselben Feldes
  float s=0.,h=0.;bool hit=false;int M=b==0?uSteps:uIn;float mx=b==0?7.:4.,cone=b<1?.6:1.6*float(b);
  gFine=b<uFi;bool ins=!in_;float om=1.45,pr=0.,st=0.,sl=0.; // weiter Schritt mit Rueckversicherung: ueberlappen sich die freien Kugeln nicht, zurueck
  for(int i=0;i<M;i++){h=map(P+D*s);ins=ins||h<0.;float a=!ins?h+2e-3:in_?-h:h;if(om>1.&&pr+abs(a)<st){s-=st-pr;st=pr;om=1.;continue;}if(st>0.)sl=(pr-a)/st;
   if(a<max(px*(tot+s)*cone,1.5e-4)){hit=true;break;}pr=a;st=a*om;s+=st;if(s>mx||(!in_&&dot(P+D*s,P+D*s)>14.&&dot(P+D*s,D)>0.))break;}
  if(!hit&&s<mx&&(in_||(b==0&&pr<.06))){hit=true;s-=st;if(sl>.01)s+=min(pr/sl,.6);if(b==0&&abs(map(P+D*s))>.008)hit=false;} // Schrittvorrat erschoepft: auf ebenen Flaechen trifft die Gerade exakt
  vec3 g=uK.w*vec3(1.,.97,.93)*glow(P,D,min(s,6.),.045);
  if(in_){col+=w*cw*min(g*.045,vec3(3.));w*=exp(-uK.rgb*s);}else col+=w*cw*g*.012;
  P+=D*s;tot+=s;if(b==0)dep=hit?tot:uD;
  if(!hit){col+=b==0?env(D,0.)*.0+vec3(.0006,.0008,.0014):w*fire(normalize(R),D,normalize(B),cw,lod);w=vec3(0);break;}
  float ep=max(px*tot*(b<2?1.:1.5),3e-4);vec3 n=nrm(P,ep*(b==0?uBev:.6));if(dot(n,n)<.5)n=-D;float tr=gTrap;
  if(in_)n=-n;float c=-dot(n,D);if(c<.02){n=normalize(n-D*(.02-c+.01));c=.02;}
  float e=in_?n1:1./n1,F=fres(c,e);
  // hauchduenne Schicht auf jeder Netzebene: Dicke folgt der Faltung, nicht einer Farbtabelle
  vec3 fl=film(c,uM.z*(.6+.35*sin(tr*5.+length(P)*1.3)));
  vec3 L=normalize(-P);vec3 H=normalize(L-D);float sp=pow(max(dot(n,H),0.),700.)*9.+pow(max(dot(n,H),0.),60.)*.35;
  if(!in_){
   vec3 rf=reflect(D,n);col+=w*cw*(F*mix(vec3(1),fl*1.7,.5)*env(rf,b==0?0.:1.)+uK.w*sp*(.3+fl)*.5);w*=1.-F;
   R=refract(normalize(R),n,1./(n1-dn));B=refract(normalize(B),n,1./(n1+dn));D=refract(D,n,e);P-=n*ep*2.;in_=true;
  }else if(F>.999){R=reflect(R,n);B=reflect(B,n);D=reflect(D,n);col+=w*cw*uK.w*sp*.12;P+=n*ep*2.;}
  else{
   vec3 r0=normalize(R),b0=normalize(B),T=refract(D,n,e),Tr=refract(r0,n,n1-dn),Tb=refract(b0,n,n1+dn),k=cw;if(dot(Tr,Tr)<.1){Tr=T;k.r*=.15;}if(dot(Tb,Tb)<.1){Tb=T;k.b*=.15;}
   if(F>.45){col+=w*(1.-F)*fire(Tr,T,Tb,k,lod);w*=F;R=reflect(R,n);B=reflect(B,n);D=reflect(D,n);P+=n*ep*2.;}
   else{col+=w*cw*F*fl*uK.w*sp*.4;w*=1.-F;cw=k;R=Tr;B=Tb;D=normalize(T);P-=n*ep*2.;in_=false;}
  }
  lod=min(lod+(b<1?.0:.4),2.2);if(max(w.r,max(w.g,w.b))<.03)break;
 }
 if(max(w.r,max(w.g,w.b))>.02)col+=w*fire(normalize(R),D,normalize(B),cw,2.5)*.8;
 if(any(isnan(col))||any(isinf(col)))col=vec3(0);
 o=vec4(enc(col).rgb,dep*.125);}`; // Alpha: Tiefe des ersten Treffers, fuer die Rueckverfolgung

// Zeitliche Rekonstruktion in voller Bildschirmaufloesung. Jeder Strahl trifft eine andere Stelle
// zwischen den Bildpunkten; die Treffer werden dort abgelegt, wo sie wirklich liegen. Die Eigendrehung
// des Kristalls wird mitgefuehrt (auch die raeumliche, ueber die Tiefe). Alpha = gesammeltes Gewicht.
export const TAA = HEAD + `out vec4 o;uniform sampler2D uA,uH;uniform vec2 uR,uJ;uniform vec4 uK;uniform float uS;uniform mat3 uW;uniform vec4 uV; // uW: Drehung seit dem letzten Bild   uV: Kameraabstand, Oeffnung, Stuelpmass, letzter Abstand   uK: Hoechstgewicht, Klemme, cos, sin   uS: Ruhe
vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));} vec3 it(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-3);}
void main(){vec2 rt=vec2(textureSize(uA,0)),x=gl_FragCoord.xy/uR*rt,z=uR/rt;ivec2 c0=ivec2(floor(x-uJ)),mx=ivec2(rt)-1;
 vec3 n=vec3(0),b=vec3(0),m=vec3(0),v=vec3(0),S9[9];float wn=0.,wb=0.;float xx=0.,yy=0.,xy=0.;
 for(int i=0;i<9;i++){vec3 c=tm(dec(texelFetch(uA,clamp(c0+ivec2(i%3-1,i/3-1),ivec2(0),mx),0).rgb));S9[i]=c;m+=c;v+=c*c;}
 // Kantenrichtung aus dem Strukturtensor: quer zur Kante scharf, laengs geglaettet
 for(int i=0;i<4;i++){int k=i+i/2;vec3 q=vec3(.3,.5,.2);float gx=dot(S9[k+1]-S9[k]+S9[k+4]-S9[k+3],q),gy=dot(S9[k+3]-S9[k]+S9[k+4]-S9[k+1],q);xx+=gx*gx;yy+=gy*gy;xy+=gx*gy;}
 float df=xx-yy,l=sqrt(df*df+4.*xy*xy),co=l/(xx+yy+1e-4);vec2 dir=l>1e-6?normalize(vec2(df+l,2.*xy)+vec2(1e-6,0)):vec2(1,0);if(df<0.&&abs(xy)<1e-6)dir=vec2(0,1);float so=mix(uK.w,1.,uS),ka=mix(2.2,4.2,co)*so,kb=mix(2.2,.75,co)*so;
 for(int i=0;i<9;i++){vec2 d=vec2(c0+ivec2(i%3-1,i/3-1))+.5+uJ-x,e=d*z;float a=exp(-dot(e,e)*1.9),dx=dot(d,dir),dy=dot(d,vec2(-dir.y,dir.x)),w=exp(-dx*dx*ka-dy*dy*kb);vec3 u=S9[i]-m/9.;w/=1.+(1.-uS)*uK.z*dot(u,u);n+=S9[i]*a;wn+=a;b+=S9[i]*w;wb+=w;}
 b/=wb;m/=9.;v=sqrt(max(v/9.-m*m,0.));
 float zd=9.;for(int i=0;i<9;i++)zd=min(zd,texelFetch(uA,clamp(c0+ivec2(i%3-1,i/3-1),ivec2(0),mx),0).a);
 float mr=min(uR.x,uR.y)*.5;vec3 Pw=vec3(0,0,uV.x)+normalize(vec3((gl_FragCoord.xy-.5*uR)/mr*uV.y,-1))*zd*8.;Pw=uW*Pw*uV.z; // wo lag dieser Punkt der Oberflaeche im letzten Bild
 vec2 h=Pw.xy/((uV.w-Pw.z)*uV.y)*mr+.5*uR;vec4 H=vec4(b,0);
 if(uK.x>0.&&all(greaterThan(h,vec2(1)))&&all(lessThan(h,uR-1.))){ // Catmull-Rom: dreht die Vorgeschichte ohne Weichzeichnen
  vec2 p=floor(h-.5)+.5,f=h-p,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,t0=(p-1.)/uR,t3=(p+2.)/uR,t12=(p+w2/w12)/uR;
  vec4 S=textureLod(uH,vec2(t12.x,t0.y),0.)*w12.x*w0.y+textureLod(uH,vec2(t0.x,t12.y),0.)*w0.x*w12.y+textureLod(uH,t12,0.)*w12.x*w12.y+textureLod(uH,vec2(t3.x,t12.y),0.)*w3.x*w12.y+textureLod(uH,vec2(t12.x,t3.y),0.)*w12.x*w3.y;
  float sw=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y;H=max(S/sw,0.);H.a=textureLod(uH,h/uR,0.).a*64.;H.rgb=min(H.rgb,.9985);
  vec3 cl=clamp(H.rgb,min(m-v*uK.y,b),max(m+v*uK.y,b));H.a=min(H.a,uK.x)*mix(1.,.45,min(1.,length(cl-H.rgb)*4.));H.rgb=cl;}
 n*=uS;wn*=uS;float g=mix(.55,.05,uS);o=vec4((H.rgb*H.a+n+b*g)/(H.a+wn+g),min(H.a+wn+g,63.)/64.);}`;
const ITM = `vec3 it(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),1e-3);}
`;
export const DOWN = HEAD + ITM + `out vec4 o;uniform sampler2D uA;uniform vec2 uR;uniform float uF;
void main(){vec2 p=1./vec2(textureSize(uA,0)),u=gl_FragCoord.xy/uR;vec3 c=vec3(0);float s=0.;
 for(int i=0;i<4;i++){vec3 e=textureLod(uA,u+p*vec2(i&1,i>>1)*2.-p,0.).rgb;e=uF>0.?it(e):dec(e);float l=max(e.r,max(e.g,e.b));if(uF>0.)e*=max(l-.75,0.)/(l+1e-4);float w=uF>0.?1./(1.+l*.12):1.;c+=e*w;s+=w;}o=enc(c/s);}`;
export const UP = HEAD + `out vec4 o;uniform sampler2D uA,uH;uniform vec2 uR;uniform float uK;
void main(){vec2 p=1./vec2(textureSize(uA,0)),u=gl_FragCoord.xy/uR;vec3 c=dec(textureLod(uA,u,0.).rgb)*4.;
 for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;c+=dec(textureLod(uA,u+p*k,0.).rgb);c+=dec(textureLod(uA,u+p*(i<2?vec2(k.x,0):vec2(0,k.x))*1.5,0.).rgb)*2.;}
 o=enc(c/16.*uK+dec(textureLod(uH,u,0.).rgb));}`;
// Belichtung: folgt traege der mittleren Helligkeit, damit jede Gestalt gleich strahlt
export const EXPO = HEAD + ITM + `out vec4 o;uniform sampler2D uA,uH;uniform float uK;
void main(){float s=0.;for(int i=0;i<100;i++){vec2 u=.14+.72*(vec2(i%10,i/10)+.5)/10.;s+=log(dot(it(textureLod(uA,u,0.).rgb),vec3(.2126,.7152,.0722))+.004);}
 float e=clamp(.135/exp(s/100.),.75,3.2);o=vec4(vec3(mix(texelFetch(uH,ivec2(0),0).r,e*.25,uK)),1);}`;
export const FINAL = HEAD + ITM + `out vec4 o;uniform sampler2D uA,uB;uniform vec2 uR;uniform float uT,uFade;uniform sampler2D uE;
vec3 S(vec2 u){return textureLod(uA,u,0.).rgb;}
vec3 aces(vec3 x){x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
void main(){vec2 u=gl_FragCoord.xy/uR,p=1./vec2(textureSize(uA,0));vec3 c=S(u);
 vec3 j=(S(u+vec2(p.x,0))+S(u-vec2(p.x,0))+S(u+vec2(0,p.y))+S(u-vec2(0,p.y)))*.25;c=it(clamp(c+(c-j)*.5,0.,.9985));
 c+=dec(textureLod(uB,u,0.).rgb)*.055;vec2 v=u-.5;c*=1.-dot(v,v)*.35;
 float Y=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(Y),c,1.22),0.);c=aces(c*4.*texelFetch(uE,ivec2(0),0).r*uFade);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.45);c+=(h12(gl_FragCoord.xy+fract(uT)*91.)-.5)/180.;o=vec4(c,1);}`;
