// The picture after the 3D is drawn: contact shadows, glow, depth of field, colour. Small passes at half size or less, then one full-size pass.
import * as THREE from 'three';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const LIN = 'uniform vec2 nf;float lin(float z){return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}';
const pass = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const U = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));

export class Post {
  constructor(renderer, scene, cam, { samples = 4, ao = true } = {}) {
    Object.assign(this, { renderer, scene, cam, ao, w: 0, h: 0 });
    const H = THREE.HalfFloatType, rt = (o) => new THREE.WebGLRenderTarget(4, 4, { type: H, depthBuffer: false, ...o });
    this.main = rt({ depthBuffer: true, samples }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.occ = [rt({ type: THREE.UnsignedByteType }), rt({ type: THREE.UnsignedByteType })];
    this.mips = Array.from({ length: 6 }, () => rt()); this.ups = Array.from({ length: 5 }, () => rt());
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))); this.tri.frustumCulled = false; this.s2 = new THREE.Scene().add(this.tri); this.c2 = new THREE.Camera();
    const nf = { value: new THREE.Vector2(cam.near, cam.far) }; this.nf = nf;
    // contact shadows: ten looks around each point; anything standing close above it darkens it
    this.mAO = pass(`uniform sampler2D tD;uniform vec2 px,tn;uniform float rad;varying vec2 v;${LIN}
    vec3 pos(vec2 p){float z=lin(texture2D(tD,p).r);return vec3((p*2.-1.)*tn*z,-z);}
    void main(){float d0=texture2D(tD,v).r;if(d0>=.99999){gl_FragColor=vec4(1.);return;}vec3 p=pos(v);
    vec3 r=pos(v+vec2(px.x,0.))-p,l=p-pos(v-vec2(px.x,0.)),u=pos(v+vec2(0.,px.y))-p,b=p-pos(v-vec2(0.,px.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b));
    float R=rad*(1.+smoothstep(20.,120.,-p.z)*2.),sr=min(R/(-p.z*tn.y)*.5,.16),a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831,o=0.;
    for(int i=0;i<10;i++){float f=(float(i)+.5)/10.,t=a+f*18.85;vec2 k=v+vec2(cos(t)*tn.y/tn.x,sin(t))*sr*(.08+.92*f*f);vec3 q=pos(k)-p;float dd=dot(q,q),L=sqrt(dd)+1e-4;o+=max(0.,dot(q,n)/L-.09)*smoothstep(1.,0.,dd/(R*R));}
    o=clamp(1.-o/10.*2.7,0.,1.);gl_FragColor=vec4(o,clamp(-p.z/160.,0.,1.),0.,1.);}`, { ...U({ tD: this.main.depthTexture, px: new THREE.Vector2(), tn: new THREE.Vector2(), rad: 1.7 }), nf });
    this.mABlur = pass(`uniform sampler2D t;uniform vec2 px;varying vec2 v;void main(){vec2 c=texture2D(t,v).rg;float s=0.,w=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++){vec2 q=texture2D(t,v+(vec2(x,y)-1.5)*px).rg;float k=max(.02,1.-abs(q.g-c.g)*160.*(.6/(c.g*30.+.6)));s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`, U({ t: null, px: new THREE.Vector2() }));
    this.mDown = pass('uniform sampler2D t;uniform vec2 px;uniform float th;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v-vec2(px.x,-px.y)).rgb;c=min(c/8.,vec3(12.));if(th>0.){float m=max(c.r,max(c.g,c.b));c*=smoothstep(th*.75,th*1.6,m);}gl_FragColor=vec4(c,1.);}', U({ t: null, px: new THREE.Vector2(), th: 0 }));
    this.mUp = pass('uniform sampler2D t,t2;uniform vec2 px;varying vec2 v;void main(){vec3 c=texture2D(t,v+vec2(-px.x*2.,0.)).rgb+texture2D(t,v+vec2(px.x*2.,0.)).rgb+texture2D(t,v+vec2(0.,px.y*2.)).rgb+texture2D(t,v-vec2(0.,px.y*2.)).rgb+2.*(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v-vec2(px.x,-px.y)).rgb);gl_FragColor=vec4(texture2D(t2,v).rgb+c/12.,1.);}', U({ t: null, t2: null, px: new THREE.Vector2() }));
    this.mEnd = pass(`uniform sampler2D t,tA,tB,t1,t2,tD;uniform vec2 px;uniform float ca,vig,glow,aoK,sharp;uniform vec4 dof;varying vec2 v;${LIN}
    void main(){vec2 c=v-.5;vec3 o=texture2D(t,v).rgb;
    if(ca>.0004){o.r=texture2D(t,v+c*ca).r;o.b=texture2D(t,v-c*ca).b;}
    if(sharp>0.){vec3 n=texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb;o=max(o+clamp((o-n*.25)*sharp,-.12,.12),0.);}
    if(dof.z>0.){float z=lin(texture2D(tD,v).r),k=clamp(abs(z-dof.x)-dof.y,0.,1e4)/z*dof.z;k=clamp(k,0.,1.);o=mix(o,mix(texture2D(t1,v).rgb,texture2D(t2,v).rgb,smoothstep(.35,1.,k)),smoothstep(0.,.35,k));}
    if(aoK>0.){float a=texture2D(tA,v).r;a=mix(1.,a,aoK);o*=mix(vec3(a),vec3(1.),vec3(.0,.03,.09)*(1.-a));}
    o+=texture2D(tB,v).rgb*glow;o*=1.-vig*smoothstep(.35,.95,length(c)*1.25);gl_FragColor=vec4(o,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    vec3 g=gl_FragColor.rgb;float l=dot(g,vec3(.3,.59,.11));g=mix(vec3(l),g,1.02);g=mix(g,g*g*(3.-2.*g),.32);g+=vec3(-.012,.0,.02)*(1.-smoothstep(0.,.45,l))+vec3(.018,.006,-.014)*smoothstep(.5,1.,l);
    g+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;gl_FragColor=vec4(g,1.);}`,
    { ...U({ t: this.main.texture, tA: null, tB: this.ups[0].texture, t1: this.mips[1].texture, t2: this.mips[2].texture, tD: this.main.depthTexture, px: new THREE.Vector2(), ca: 0, vig: .2, glow: .07, aoK: 1, sharp: 0, dof: new THREE.Vector4() }), nf }, { toneMapped: true });
  }
  setSize(w, h) { w = Math.max(4, w | 0); h = Math.max(4, h | 0); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.main.setSize(w, h); for (const o of this.occ) o.setSize(w >> 1, h >> 1); this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); this.ups.forEach((m, i) => m.setSize(Math.max(2, w >> i + 2), Math.max(2, h >> i + 2))); }
  draw(m, to) { this.tri.material = m; this.renderer.setRenderTarget(to); this.renderer.render(this.s2, this.c2); }
  render() {
    const { renderer: r, cam, main, mips, ups, occ, mAO, mABlur, mDown, mUp, mEnd } = this, auto = r.autoClear, shadow = r.shadowMap.autoUpdate;
    r.setRenderTarget(main); r.render(this.scene, cam); r.autoClear = false; r.shadowMap.autoUpdate = false; this.nf.value.set(cam.near, cam.far);
    if (this.ao) { mAO.uniforms.px.value.set(1 / this.w, 1 / this.h); const t = Math.tan(cam.fov * Math.PI / 360); mAO.uniforms.tn.value.set(t * cam.aspect, t); this.draw(mAO, occ[0]); mABlur.uniforms.t.value = occ[0].texture; mABlur.uniforms.px.value.set(1 / occ[0].width, 1 / occ[0].height); this.draw(mABlur, occ[1]); }
    let src = main; mips.forEach((m, i) => { mDown.uniforms.t.value = src.texture; mDown.uniforms.px.value.set(1 / src.width, 1 / src.height); mDown.uniforms.th.value = i === 3 ? 1.1 : 0; this.draw(mDown, m); src = m; });
    // mips 0-2 hold the plain picture, for depth of field; from 3 on only what is bright, for glow
    for (let i = 3; i >= 0; i--) { const a = i === 3 ? mips[5] : ups[i + 1]; mUp.uniforms.t.value = a.texture; mUp.uniforms.px.value.set(.5 / a.width, .5 / a.height); mUp.uniforms.t2.value = mips[Math.max(3, Math.min(5, i + 2))].texture; this.draw(mUp, ups[i]); }
    const E = mEnd.uniforms; E.tA.value = occ[1].texture; E.aoK.value = this.ao ? 1 : 0; E.px.value.set(1 / this.w, 1 / this.h); this.draw(mEnd, null); r.autoClear = auto; r.shadowMap.autoUpdate = shadow;
  }
}
