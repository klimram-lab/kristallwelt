// Optik. Kristalle sind konvexe Polyeder; Strahl gegen Ebenen ist exakt, also bleiben
// Kanten bei jeder Vergroesserung scharf und jede Totalreflexion trifft die wahre Flaeche.
export const VERT = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
#define PI 3.14159265
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
#ifdef LDR
vec4 enc(vec3 c){return vec4(sqrt(clamp(c/24.,0.,1.)),1);} vec3 dec(vec3 c){return c*c*24.;}
#else
vec4 enc(vec3 c){return vec4(min(c,vec3(600)),1);} vec3 dec(vec3 c){return c;}
#endif
`;

// Umgebung: fast schwarz, dafuer kleine, sehr helle Lichter. Nur so entsteht Feuer.
export const ENV = HEAD + `out vec4 o;uniform vec2 uR;uniform float uBg;
void main(){vec2 u=gl_FragCoord.xy/uR;float a=(u.x-.5)*2.*PI,b=(u.y-.5)*PI;
 vec3 d=vec3(cos(b)*sin(a),sin(b),-cos(b)*cos(a));
 vec3 c=mix(vec3(.004,.006,.013),vec3(.010,.014,.030),smoothstep(-.6,.9,d.y));
 float n=0.,s=.5;vec3 q=d*2.1+7.;for(int i=0;i<6;i++){n+=s*vn(q);q=q*2.07+3.1;s*=.5;}
 float m=0.;s=.5;q=d*1.4+31.;for(int i=0;i<5;i++){m+=s*vn(q);q=q*2.1+1.7;s*=.5;}
 float band=exp(-pow(dot(d,normalize(vec3(.35,.8,.25)))*2.3+(m-.5)*1.4,2.));
 c+=band*pow(n,3.2)*mix(vec3(.16,.20,.42),vec3(.42,.20,.30),smoothstep(.35,.65,m))*.75;
 if(uBg<.5){
 // weiche Lichtflaechen: geben dem Glas lesbare Reflexe
 for(int i=0;i<5;i++){float f=float(i);vec3 k=normalize(h33(vec3(f*3.1+2.,f+5.,9.))-.5);
  vec3 t=normalize(cross(k,vec3(.2,.9,.4))),w=cross(k,t);float z=dot(d,k);vec2 e=vec2(dot(d,t),dot(d,w))/max(z,.01);
  float r=smoothstep(.55,.12,abs(e.x))*smoothstep(1.2,.2,abs(e.y))*step(0.,z);
  c+=r*mix(vec3(.55,.72,1.),vec3(1.,.80,.60),h11(f+3.))*(i<2?.55:.22);}
 // Punktlichter
 for(int i=0;i<120;i++){float f=float(i);vec3 k=normalize(h33(vec3(f*1.7+.3,f*2.3+4.,f+11.))-.5);
  float big=i<8?1.:0.,r=mix(.005+.008*h11(f),.018+.016*h11(f+9.),big),x=acos(clamp(dot(d,k),-1.,1.));
  vec3 t=mix(vec3(1.,.70,.45),vec3(.58,.76,1.),h11(f+20.));
  c+=t*smoothstep(r,r*.55,x)*mix(110.,120.,big)+t*exp(-x*x/(r*r*5.))*.5;}
 // Feuerfeld: viele kleine Quellen, die man nur durch den Kristall hindurch sieht
 for(int l=0;l<2;l++){float g=l==0?9.:19.;vec3 p=d*g+float(l)*7.,i=floor(p);vec3 h=h33(i+float(l)*31.);float on=step(l==0?.62:.70,h13(i+2.)),x=length(fract(p)-.3-.4*h);
  c+=on*smoothstep(.16,.07,x)*mix(vec3(1.,.72,.48),vec3(.60,.78,1.),h.z)*(4.+34.*h.y*h.y*h.y);}
 }
 o=enc(c);}`;

export const TRACE = HEAD + `out vec4 o;
uniform vec2 uR,uJ;uniform vec3 uCam;uniform float uTan,uTime;uniform int uN,uSteps;
uniform sampler2D uC,uEnv,uSky;uniform mat3 uER;
uniform vec4 uL[6];uniform vec3 uLc[6];uniform vec4 uM[7];uniform vec4 uE[7];
struct Cr{vec3 c;float b;vec3 z;float r;vec3 x;float ty;vec4 cut;float h,glow,seed,mat;};
vec4 tx(int i,int k){return texelFetch(uC,ivec2(k,i),0);}
Cr get(int i,vec4 a){vec4 b=tx(i,1),c=tx(i,2),e=tx(i,4);return Cr(a.xyz,a.w,b.xyz,b.w,c.xyz,c.w,tx(i,3),e.x,e.y,e.z,e.w);}
const float S3=.8660254;
// Paar paralleler Ebenen; e2 merkt den zweitspaetesten Eintritt fuer die Fasen
struct Iv{float a,b,a2;vec3 na,nb,na2;};
void slab(inout Iv v,vec3 o,vec3 d,vec3 n,float lo,float hi){float q=dot(n,d),p=dot(n,o);q=abs(q)<1e-7?1e-7:q;float s=sign(q);
 float t1=((s>0.?lo:hi)-p)/q,t2=((s>0.?hi:lo)-p)/q;
 if(t1>v.a){v.a2=v.a;v.na2=v.na;v.a=t1;v.na=-s*n;}else if(t1>v.a2){v.a2=t1;v.na2=-s*n;}
 if(t2<v.b){v.b=t2;v.nb=s*n;}}
float ins(vec3 o,vec3 n,float lo,float hi){float p=dot(n,o);return max(lo-p,p-hi);}
vec2 obl(float m){return m<3.?vec2(.786,.618):m==5.?vec2(.62,.785):vec2(.875,.485);}
#define FACES(OP) \\
 OP(vec3(c.cut.zw,1),c.cut.x,c.cut.y) \\
 if(c.ty<.5){float w=.10*(c.seed-.5);OP(vec3(1,0,0),-c.r,c.r*(1.+w))OP(vec3(.5,S3,0),-c.r*(1.-w),c.r*(1.+.8*w))OP(vec3(-.5,S3,0),-c.r*(1.+w*1.4),c.r) \\
  vec2 s=obl(c.mat);float H=c.h*s.y,G=(c.h-c.r*(.20+.35*c.seed))*s.y; \\
  OP(vec3(s.x,0,s.y),-G,H)OP(vec3(.5*s.x,S3*s.x,s.y),-H,G)OP(vec3(-.5*s.x,S3*s.x,s.y),-G,H) \\
  OP(vec3(-s.x,0,s.y),-H,G)OP(vec3(-.5*s.x,-S3*s.x,s.y),-G,H)OP(vec3(.5*s.x,-S3*s.x,s.y),-H,G)} \\
 else if(c.ty<1.5){OP(vec3(1,0,0),-c.r,c.r)OP(vec3(0,1,0),-c.r,c.r)} \\
 else if(c.ty<2.5){OP(vec3(1,1,1),-c.h,c.h)OP(vec3(-1,1,1),-c.h,c.h)OP(vec3(1,-1,1),-c.h,c.h)OP(vec3(-1,-1,1),-c.h,c.h)} \\
 else{float e=c.h*.86,w=1.-.16*c.seed;OP(vec3(0,.8507,.5257),-e,e*w)OP(vec3(0,.8507,-.5257),-e*w,e)OP(vec3(.8507,.5257,0),-e,e)OP(vec3(.8507,-.5257,0),-e*w,e*w)OP(vec3(.5257,0,.8507),-e,e*w)OP(vec3(-.5257,0,.8507),-e*w,e)}
#define HIT(n,a,b) slab(v,lo,ld,n,a,b);
#define INS(n,a,b) m=max(m,ins(q,n,a,b));
mat3 fr(Cr c){return mat3(c.x,cross(c.z,c.x),c.z);}
Iv hit(Cr c,vec3 o,vec3 d){mat3 F=fr(c);vec3 lo=(o-c.c)*F,ld=d*F;Iv v=Iv(-1e9,1e9,-1e9,vec3(0),vec3(0),vec3(0));FACES(HIT)
 v.na=normalize(F*v.na);v.nb=normalize(F*v.nb);v.na2=normalize(F*v.na2+1e-9);return v;}
float inside(Cr c,vec3 p){vec3 q=(p-c.c)*fr(c);float m=-1e9;FACES(INS) return m;}
int medium(vec3 p){int r=-1;for(int i=0;i<uN;i++){vec4 a=tx(i,0);vec3 e=p-a.xyz;if(dot(e,e)<a.w*a.w){if(inside(get(i,a),p)<0.)r=i;}}return r;}

vec3 env(vec3 d,float lod){d=uER*d;return dec(textureLod(uEnv,vec2(atan(d.x,-d.z)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5),lod).rgb);}
// Sterne direkt gerechnet: bleiben Punkte, egal wie gross der Schirm ist
vec3 star(vec3 d,float g,float th){vec3 p=d*g,i=floor(p),h=h33(i);float on=step(th,h13(i+5.));vec3 q=normalize(i+.3+.4*h);
 float x=length(d-q)/(uTan*2./min(uR.x,uR.y));float r=.8+1.1*h.y*h.y*h.y;return on*exp(-x*x/(r*r))*mix(vec3(1.,.8,.62),vec3(.66,.82,1.),h.x)*(.05+2.8*pow(h.z,9.));}
vec3 sky(vec3 d){d=uER*d;return dec(textureLod(uSky,vec2(atan(d.x,-d.z)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5),0.).rgb)
 +star(d,60.,.978)+star(d,150.,.984)*.7;}
// Drei gefuehrte Strahlen (rot, gruen, blau) spannen den Faecher auf; sieben Wellenlaengen fuellen ihn
vec3 fire(vec3 r,vec3 g,vec3 b,vec3 w,float lod){
 float s=length(r-b);if(s<.002)return env(g,lod)*w;
 float l=max(lod,log2(s*55.+1.)-.6);vec3 c=vec3(0);
 c+=env(r,l)*vec3(.40,.02,.0)*w.r;c+=env(mix(r,g,.33),l)*vec3(.34,.08,.0)*w.r;c+=env(mix(r,g,.67),l)*vec3(.20,.24,.01)*w;
 c+=env(g,l)*vec3(.06,.33,.05)*w.g;c+=env(mix(g,b,.33),l)*vec3(.0,.24,.17)*w;c+=env(mix(g,b,.67),l)*vec3(.0,.08,.34)*w.b;c+=env(b,l)*vec3(.0,.01,.43)*w.b;return c;}
vec3 spec(float l){return max(vec3(0),vec3(exp(-pow((l-.615)/.045,2.))+.25*exp(-pow((l-.44)/.02,2.)),exp(-pow((l-.54)/.04,2.)),exp(-pow((l-.455)/.03,2.))));}
float fres(float c,float e,out float ct){float k=1.-e*e*(1.-c*c);if(k<=0.){ct=0.;return 1.;}ct=sqrt(k);
 float a=(e*c-ct)/(e*c+ct),b=(c-e*ct)/(c+e*ct);return .5*(a*a+b*b);}
// Licht aus dem Inneren: geschlossenes Integral einer weichen Punktquelle entlang des Strahls
vec3 glow(vec3 o,vec3 d,float t){vec3 c=vec3(0);for(int i=0;i<6;i++){if(uL[i].w<=0.)continue;vec3 e=uL[i].xyz-o;float s=dot(e,d),q=sqrt(max(dot(e,e)-s*s,0.)+uL[i].w*uL[i].w);
  c+=uLc[i]*(atan((t-s)/q)+atan(s/q))/q;}return c;}
vec3 cell(vec3 p,out float edge){vec3 i=floor(p),f=fract(p),bi=i;float b=9.,b2=9.;for(int k=0;k<8;k++){vec3 g=vec3(k&1,(k>>1)&1,(k>>2)&1);g=mix(-g,g,step(.5,f));vec3 r=g+.15+.7*h33(i+g)-f;float x=dot(r,r);if(x<b){b2=b;b=x;bi=i+g;}else b2=min(b2,x);}edge=b2-b;return h33(bi+17.);}
// Opal: Bragg-Beugung an Domaenen dichtgepackter Kieselkugeln, lambda = 2 d n sin(theta)
vec3 opal(vec3 p,vec3 d,float s){vec3 c=vec3(0);for(int k=0;k<2;k++){vec3 q=(p+d*s*float(k)*.22)/s;float e;vec3 h=cell(q*4.2+q.yzx*.9,e);
  vec3 g=normalize(h-.5);float x=abs(dot(g,d));float l=.40+.30*fract(h.x*3.7+h.y)*.0+2.*.225*1.45*x*(.82+.42*h.z);c+=spec(l)*(.35+x)*smoothstep(0.,.05,e)*(k==0?1.:.55);}return c;}

void main(){
 vec2 uv=(gl_FragCoord.xy+uJ-.5*uR)/min(uR.x,uR.y)*2.;
 vec3 P=uCam,D=normalize(vec3(uv*uTan,-1.)),R=D,B=D,col=vec3(0),w=vec3(1),cw=vec3(1);
 int cur=medium(P);bool first=true;float lod=0.;
 for(int s=0;s<uSteps;s++){
  float t=1e9;vec3 n=vec3(0);int nx=-2;Cr C;float bev=0.;vec3 n2=vec3(0);
  if(cur>=0){C=get(cur,tx(cur,0));Iv v=hit(C,P,D);t=max(v.b,1e-4);n=v.nb;}
  for(int i=0;i<uN;i++){if(i<=cur)continue;vec4 a=tx(i,0);vec3 e=a.xyz-P;float m=dot(e,D),k=dot(e,e)-a.w*a.w;
   if(m*m<k||(m<0.&&k>0.))continue;Cr c=get(i,a);Iv v=hit(c,P,D);
   if(v.a>1e-4&&v.a<t&&v.a<v.b){t=v.a;n=v.na;nx=i;n2=v.na2;bev=(v.a-v.a2)/c.r;}}
  if(t>1e8){col+=w*cw*glow(P,D,9.)*.05;col+=first?sky(D):w*fire(normalize(R),D,normalize(B),cw,lod);w=vec3(0);break;}
  if(cur>=0){int m=int(C.mat);
   vec3 g=glow(P,D,t);col+=w*cw*g*.50*pow(.72,float(s));
   col+=w*cw*min(C.glow,1.2)*uE[m].rgb*min(t,.6)*.9*pow(.6,float(s));
   if(m==3)col+=w*cw*opal((P-C.c)*fr(C),D*fr(C),max(C.h,1e-3))*(.30+.5*min(vec3(1.5),glow(P,D,t)));
   // Verheilter Riss mit duennem Luftfilm: der Regenbogen im Bergkristall
   if(m!=3){vec3 fz=normalize(C.z+(h33(vec3(C.seed*71.,3.,m))-.5)*1.6*(C.ty<.5?C.x:vec3(1)));float q=dot(fz,D),tt=(dot(fz,C.c)+C.h*(C.seed*.9-.6)-dot(fz,P))/q;
    if(tt>1e-3&&tt<t){vec3 pp=P+D*tt,lp=(pp-C.c)/C.r;float mk=smoothstep(.52,.72,vn(lp*1.7+C.seed*40.))*smoothstep(.25,.55,vn(lp*7.+9.));
     if(mk>0.){float th=.25+1.5*vn(lp*1.3+3.);vec3 ir=.5-.5*cos(4.*PI*th*abs(q)/vec3(.65,.53,.45));float f=mk*(.05+.35*pow(1.-abs(q),3.));
      col+=w*cw*f*ir*(env(reflect(D,fz),3.5)*3.+.35*g+.05);w*=1.-f*.6;}}}
   w*=exp(-uM[m].rgb*t);
  }else col+=w*cw*glow(P,D,t)*.05;
  P+=D*t;
  if(nx==-2)nx=medium(P+D*2e-4);
  float d1=0.,d2=0.,e1=1.,e2=1.;int m2=0;if(cur>=0){m2=int(C.mat);e1=uM[m2].w;d1=uE[m2].w;}
  Cr M;if(nx>=0){M=get(nx,tx(nx,0));int k=int(M.mat);e2=uM[k].w;d2=uE[k].w;}
  if(cur>=0&&nx>=0&&e1==e2){cur=nx;P+=D*1e-4;continue;} // verwachsen: gleiches Medium, keine Grenze
  // Kanten sind nie unendlich scharf: feine Fase faengt Licht
  if(nx>=0&&cur<0){float f=smoothstep(.030,.0,bev);if(f>0.&&bev<.03)n=normalize(mix(n,n2,f*.5));}
  // Wachstumsstreifung quer zur Saeule, Vizinalflaechen auf Pyramiden
  Cr S=C;if(nx>=0)S=M;
  if(S.ty<.5){float z=dot(P-S.c,S.z)/S.r,k=z*3.2+S.seed*30.;float side=1.-smoothstep(.15,.5,abs(dot(n,S.z)));
   n=normalize(n+S.z*(vn(vec3(k,S.seed*9.,1.))-.5+.35*(vn(vec3(k*5.,S.seed*9.,4.))-.5))*.034*side+(1.-side)*(h33(floor((P-S.c)/S.r*2.3)+S.seed*50.)-.5)*.018);}
  else n=normalize(n+(h33(floor((P-S.c)*fr(S)/max(S.h,.001)*3.1)+S.seed*50.)-.5)*(S.ty<1.5?.022:.012));
  float side=dot(n,D)>0.?-1.:1.;n*=side;float c=-dot(n,D);if(c<1e-3)c=1e-3;
  float e=e1/e2,ct;float F=fres(c,e,ct);
  if(cur<0){ // Eintritt aus dem Raum
   vec3 rf=reflect(D,n);col+=w*cw*F*(env(rf,first?0.:1.5)+glow(P,rf,3.)*.10);w*=1.-F;
   float er=1./(e2-d2),eb=1./(e2+d2);vec3 r0=normalize(R),b0=normalize(B);R=refract(r0,n,er);B=refract(b0,n,eb);D=refract(D,n,e);cur=nx;P-=n*1e-4;
   if(dot(R,R)<.1)R=D;if(dot(B,B)<.1)B=D;
  }else if(F>.999){R=reflect(R,n);B=reflect(B,n);D=reflect(D,n);P+=n*1e-4; }
  else{
   float er=(e1-d1)/(e2-d2),eb=(e1+d1)/(e2+d2);vec3 T=refract(D,n,e),r0=normalize(R),b0=normalize(B),Tr=refract(r0,n,er),Tb=refract(b0,n,eb);vec3 k=cw;
   if(dot(T,T)<.1)T=D;
   // Totalreflexion trifft Blau vor Rot: am Rand des Austrittskegels fehlt eine Farbe
   if(dot(Tr,Tr)<.1){Tr=T;k.r=0.;}if(dot(Tb,Tb)<.1){Tb=T;k.b=0.;}
   if(nx<0&&F>.42){col+=w*(1.-F)*fire(Tr,T,Tb,k,lod);w*=F;R=reflect(R,n);B=reflect(B,n);D=reflect(D,n);P+=n*1e-4;}
   else{if(nx<0)col+=w*cw*F*glow(P,reflect(D,n),1.)*.15;w*=1.-F;cw=k;R=Tr;B=Tb;D=normalize(T);cur=nx;P-=n*1e-4;}
  }
  first=false;lod=min(lod+.35,2.5);
  if(max(w.r,max(w.g,w.b))<.012)break;
 }
 if(max(w.r,max(w.g,w.b))>.012)col+=w*fire(normalize(R),D,normalize(B),cw,3.)*.7;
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
