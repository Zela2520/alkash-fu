// Пьяный экран: кадр Canvas 2D прогоняется через WebGL-шейдер.
'use strict';

const Post = {
  init(out, src) {
    this.out = out; this.src = src;
    const gl = this.gl = out.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false });
    if (!gl) { this.c2 = out.getContext('2d'); return; }
    out.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    out.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); });
    this.setup();
  },
  setup() {
    const gl = this.gl;
    const vs = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
    const fs = `precision highp float;varying vec2 v;uniform sampler2D s;uniform float d,t,h,asp;
    vec3 T(vec2 u){return texture2D(s,clamp(u,.001,.999)).rgb;}
    void main(){
      vec2 c=v-.5;vec2 u=v;
      float r=length(c*vec2(asp,1.));
      // качка и волны
      float a=d*d*.05*sin(t*.9);
      c=mat2(cos(a),-sin(a),sin(a),cos(a))*c;
      c*=1.-d*.05-d*.035*sin(t*1.3);
      u=c+.5;
      u.x+=d*.013*sin(u.y*9.+t*2.1)+d*d*.012*sin(u.y*23.-t*3.);
      u.y+=d*.011*cos(u.x*8.+t*1.7);
      // двоение
      vec2 o=vec2(cos(t*.8),sin(t*1.1)*.5)*d*d*.032;
      vec2 ca=c*(d*.014+h*.02);
      vec3 A=vec3(T(u+o+ca).r,T(u+o).g,T(u+o-ca).b);
      vec3 col=A;
      if(d>.01){
        vec3 B=vec3(T(u-o+ca).r,T(u-o).g,T(u-o-ca).b);
        col=mix(A,B,min(.5,d*.9));
        // мутнеет к краям
        float bl=d*(.004+.022*smoothstep(.12,.8,r));
        vec3 m=vec3(0.);
        for(int i=0;i<10;i++){float k=float(i)*.6283;float q=mod(float(i),2.)*.5+.5;m+=T(u+vec2(cos(k)/asp,sin(k))*bl*q);}
        col=mix(col,m*.1,clamp(d*1.15*smoothstep(-.1,.55,r+d*.25),0.,.92));
        float g=dot(col,vec3(.3,.59,.11));
        col=mix(col,mix(vec3(g),col,1.35),d);
        col*=mix(vec3(1.),vec3(1.06,1.03,.86),d);
      }
      col*=1.-(.26+d*.62+d*.12*sin(t*2.4))*smoothstep(.45,1.15,r);
      col=mix(col,vec3(1.,.95,.86),h*.22);
      gl_FragColor=vec4(col,1.);}`;
    const mk = (ty, s) => { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    for (const [k, w] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
    this.u = {}; for (const n of ['d', 't', 'h', 'asp']) this.u[n] = gl.getUniformLocation(p, n);
  },
  draw(d, t, hit) {
    const { gl, out, src } = this;
    if (out.width !== src.width || out.height !== src.height) { out.width = src.width; out.height = src.height; }
    if (!gl) { this.c2.filter = d > .05 ? `blur(${d * 5}px) saturate(${1 + d * .5})` : 'none'; this.c2.drawImage(src, 0, 0); return; }
    if (this.lost) return;
    gl.viewport(0, 0, out.width, out.height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    gl.uniform1f(this.u.d, d); gl.uniform1f(this.u.t, t); gl.uniform1f(this.u.h, hit); gl.uniform1f(this.u.asp, out.width / out.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
};
