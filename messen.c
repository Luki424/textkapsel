/* Textkapsel - Mess-Prototyp. Schaetzt, wie klein ein Text mit Vorwissen wird.
 * Bauen:    gcc -O3 messen.c -o messen -lm      (oder: cl /O2 messen.c)
 * Benutzen: ./messen vorwissen.txt test/heizung.txt     ("-" statt Vorwissen = ohne)
 * ACHTUNG: rechnet mit Kommazahlen und schreibt keine Datei. Fuer das echte
 * Verfahren muss alles mit ganzen Zahlen nachgebaut werden, siehe CLAUDE.md. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <math.h>
#define NM 10   /* Modelle: 0-6 Zeichen Rueckblick, Wort, Wort+1, Wort+2 */
#define TB 20   /* 2^20 Plaetze je Modell */
static uint16_t *T[NM]; static uint8_t *C[NM]; static float W[8*256][NM+1];
static unsigned char *buf; static int pos, *mh, mp, ml;
static uint32_t wd, pw, ppw; static double bits;
static uint32_t h(uint32_t a, uint32_t b){ uint32_t x=a*0x9E3779B1u^b*0x85EBCA6Bu; x^=x>>15; x*=0xC2B2AE35u; return x^x>>13; }
static void zeichen(int c, int zaehlen){
  uint32_t ctx[NM], r=0; int m, i, o, j; ctx[0]=0;
  for(o=1;o<=6;o++){ r=h(r+o,buf[pos-o]); ctx[o]=h(r,o*7919); }
  ctx[7]=h(wd,77); ctx[8]=h(wd,h(pw,78)); ctx[9]=h(wd,h(pw,h(ppw,79)));
  int c0=1, pb=ml>0?buf[mp]:-1, L=ml>31?4:ml>15?3:ml>7?2:ml>0?1:0, ok=pb>=0;   /* ml: laengste Wiederholung */
  for(i=7;i>=0;i--){
    int bit=c>>i&1; float x[NM+1], d=0, p, e; uint32_t ix[NM];
    for(m=0;m<NM;m++){ ix[m]=h(ctx[m],c0*(m+1))>>(32-TB); int n=C[m][ix[m]]; float q=(T[m][ix[m]]+0.5f)/65536; x[m]=n?logf(q/(1-q))*(n<3?0.6f:1):0; }
    x[NM]=ok?((pb>>i&1)?L*0.9f:-L*0.9f):0;
    float *w=W[(ok?L:0)*256+c0]; for(m=0;m<=NM;m++) d+=w[m]*x[m];
    if(d>12)d=12; if(d<-12)d=-12; p=1/(1+expf(-d));
    if(zaehlen) bits-=log2((bit?p:1-p)*0.9998+0.0001);
    e=(bit-p)*0.018f; for(m=0;m<=NM;m++) w[m]+=e*x[m];
    for(m=0;m<NM;m++){ int n=C[m][ix[m]]; float q=T[m][ix[m]], s=1.0f/(n+1.5f); if(s<0.02f)s=0.02f; T[m][ix[m]]=(uint16_t)(q+((bit?65535:0)-q)*s); if(n<250)C[m][ix[m]]=(uint8_t)(n+1); }
    if(ok&&(pb>>i&1)!=bit) ok=0; c0=c0*2+bit; }
  buf[pos++]=(unsigned char)c;
  if(ml>0&&buf[mp]==c){ ml++; mp++; } else ml=0;
  if(pos>24){ uint32_t k=0; for(j=1;j<=6;j++) k=h(k,buf[pos-j]); k>>=12;
    if(!ml){ mp=mh[k]; if(mp){ while(ml<40&&mp-ml-1>=0&&buf[mp-ml-1]==buf[pos-ml-1]) ml++; if(ml<6) ml=0; } } mh[k]=pos; }
  if((c>='a'&&c<='z')||(c>='A'&&c<='Z')||c>=128) wd=h(wd,(c>='A'&&c<='Z')?c+32:c); else if(wd){ ppw=pw; pw=wd; wd=0; } }
int main(int a, char **v){ int m,i,c,n=0; FILE *f; if(a<3){ puts("messen <vorwissen|-> <text>"); return 1; }
  for(m=0;m<NM;m++){ T[m]=malloc(2<<TB); C[m]=calloc(1<<TB,1); for(i=0;i<1<<TB;i++) T[m][i]=32768; }
  for(i=0;i<8*256;i++) for(m=0;m<=NM;m++) W[i][m]=0.25f;
  mh=calloc(1<<20,sizeof(int)); buf=calloc(32000000,1); pos=16;
  if(strcmp(v[1],"-")){ f=fopen(v[1],"rb"); if(!f){ puts("Vorwissen fehlt"); return 1; } while((c=fgetc(f))!=EOF) zeichen(c,0); fclose(f); }
  f=fopen(v[2],"rb"); if(!f){ puts("Text fehlt"); return 1; } while((c=fgetc(f))!=EOF){ zeichen(c,1); n++; }
  printf("%s: %d Bytes -> %.0f Bytes (%.2f Bit je Byte)\n",v[2],n,bits/8+2,bits/n); return 0; }
