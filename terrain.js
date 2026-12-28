// The five heights encode ordinal rank, not confidence or geographic distance.
// Result IDs come from benchmarks/results/results_latest.json (hybrid).
(() => {
  'use strict';
  const stage = document.querySelector('.terrain');
  const canvas = stage.querySelector('canvas');
  const peaks = [...stage.querySelectorAll('.peak')];
  const query = document.querySelector('#query');
  const caption = document.querySelector('.peak-note');
  const trace = document.querySelector('.trace');
  const samples = [...document.querySelectorAll('.samples button')];
  const questions = trace.querySelectorAll('strong');
  const quotes = [...trace.querySelectorAll('blockquote')];
  const verdicts = trace.querySelectorAll('.verdict p');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 760px)');
  const {cos, sin, exp, sqrt, min, max, abs, floor} = Math;
  const clamp = x => max(0, min(1, x));
  const smooth = t => t*t*(3-2*t);
  const lerp = (a,b,t) => a+(b-a)*t;
  const points = [
    [.055,-.125,.825], [-.565,-.275,.535], [.658,-.245,.427],
    [-.4,.415,.315], [.46,.49,.229]
  ];
  let sample = 0, selected = 0, visible = false, draw, frame = 0, last = 0;
  let pan = 0, tilt = 0, yaw = 0, pitch = 0, current = 0, target = 0;

  // Track the travelling spot separately from the contour it releases on arrival.
  let startTime = -Infinity, source = points[0], phase = 1, echo = 1;
  function choose(index, rank, initial = false) {
    if (visible && draw && !reduced.matches && (index !== sample || rank !== selected)) {
      const previous = points[selected];
      source = rank === selected ? [0, .93] : [
        lerp(source[0], previous[0], smooth(phase)),
        lerp(source[1], previous[1], smooth(phase))
      ];
      startTime = performance.now();
      phase = echo = 0;
    }
    sample = index;
    selected = rank;
    const ids = samples[index].dataset.ids.split(',');
    query.selectedIndex = index;
    samples.forEach((button,i) => {
      button.setAttribute('aria-pressed', String(i === index));
      questions[i].setAttribute('aria-hidden', String(i !== index));
    });
    const note = quotes.find(q => q.dataset.id === ids[rank]);
    for (const quote of quotes) quote.setAttribute('aria-hidden', String(quote !== note));
    trace.querySelector('code').textContent = 'alpha / case-' + ids[rank] + ' · rank ' + (rank+1);
    const status = index === 2 ? 2 : rank === 0 ? 0 : 1;
    verdicts.forEach((p,i) => p.setAttribute('aria-hidden', String(i !== status)));
    // Keep the result beside the map when the full trace is below the fold.
    // The trace is already a live region, so the caption stays visual only.
    if (!initial || index !== 0) {
      caption.toggleAttribute('data-warning', status === 2);
      caption.lang = note.lang || document.documentElement.lang;
      caption.textContent = (status === 2 ? 'Unrelated result · ' : '') + '“' + note.textContent + '”';
    }
    peaks.forEach((button,i) => {
      const title = quotes.find(q => q.dataset.id === ids[i]).dataset.name;
      button.setAttribute('aria-pressed', String(i === rank));
      button.setAttribute('aria-label', 'Rank ' + (i+1) + ', ' + title);
      button.querySelector('span span').textContent = title;
    });
    schedule();
  }
  peaks.forEach((button,i) => button.addEventListener('click', () => choose(sample,i)));
  samples.forEach((button,i) => button.addEventListener('click', () => choose(i,0)));
  query.addEventListener('change', () => choose(query.selectedIndex,0));
  choose(query.selectedIndex,0,true);

  // Deterministic ridges, built only at initialization. Keep each summit fixed
  // so its DOM control follows the exact same camera projection as the mesh.
  function geometry(n) {
    let seed = 9842;
    const field = Float32Array.from({length: 65536}, () => {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return seed/4294967296;
    });
    function noise(x,z) {
      const a = floor(x), b = floor(z);
      const u = smooth(x-a), v = smooth(z-b);
      const p = (a+256*b)&65535;
      return lerp(lerp(field[p],field[(p+1)&65535],u),
                  lerp(field[(p+256)&65535],field[(p+257)&65535],u),v);
    }
    const heights = new Float32Array(n*n);
    const vertices = new Float32Array(n*n*5);
    const indices = new Uint16Array((n-1)*(n-1)*6);
    const step = 3/(n-1);
    for(let i=0;i<n*n;i++) {
      const x = (i%n)*step-1.5, z = floor(i/n)*step-1.5;
      let height = 0, nearest = 5;
      for(const [a,b,h] of points) {
        const d = sqrt((x-a)**2+(z-b)**2);
        nearest = min(nearest,d);
        const base = h*exp(-d*(1.9+1.35*d)/(.74+.46*h));
        height = max(height,base);
      }
      let amplitude = .098, ridges = 0;
      let u = 4*x+1.15*noise(x*3,z*3), v = 4*z+noise(z*4,x*4);
      for(let j=0;j<5;j++) {
        ridges += amplitude*(.53-abs(noise(u,v)*2-1));
        const next = 1.71*u+1.16*v;
        v = 1.71*v-1.16*u;
        u = next;
        amplitude *= .54;
      }
      heights[i] = height + min(1,nearest*7)*ridges*(.46+height*1.48);
      vertices[5*i] = x;
      vertices[5*i+2] = z;
      vertices[5*i+4] = field[i];
    }
    let k = 0;
    for(let i=0;i<n*n;i++) {
      const dx = (heights[i+1]-heights[i-1])/(2*step) || 0;
      const dz = (heights[i+n]-heights[i-n])/(2*step) || 0;
      vertices[5*i+1] = heights[i];
      vertices[5*i+3] = clamp((.68+.72*dx-.14*dz)/sqrt(1+dx*dx+dz*dz));
      if(i%n===n-1 || i>=n*(n-1)) continue;
      indices[k++] = i; indices[k++] = i+1; indices[k++] = i+n;
      indices[k++] = i+n; indices[k++] = i+1; indices[k++] = i+n+1;
    }
    return {vertices, indices};
  }

  function renderer() {
    const gl = canvas.getContext('webgl', {alpha:true, antialias:false, powerPreference:'low-power'});
    if (!gl) return null;
    const derivatives = gl.getExtension('OES_standard_derivatives');
    const program = gl.createProgram();
    function attach(type,source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, `
      attribute vec3 pos;
      attribute vec2 detail;
      uniform vec4 camera;
      uniform vec3 lens;
      uniform vec3 focus;
      uniform float echo;
      varying vec4 tint;
      varying vec3 surface;
      uniform mediump vec4 sweep;
      void main() {
        surface=pos;
        float x = dot(pos.xz, camera.xy);
        float depth = dot(pos.xz, vec2(-camera.y,camera.x));
        float zoom = lens.x/(1.-.19*depth);
        float y = lens.y+(depth*camera.z-pos.y*camera.w)*zoom;
        gl_Position = vec4(x*zoom,-1.5*y,-.36*(depth*camera.w+pos.y*camera.z),1.);
        float slope=detail.x;
        float fade = 1.-smoothstep(.72,1.35,length(pos.xz));
        fade *= 1.-smoothstep(.27,.615,y);
        float radius = length(pos.xz-focus.xy);
        float hot = 1.-smoothstep(.012,.115,radius);
        // A wave on the mesh, so foreground ridges hide the part behind them.
        float ring = 1.-smoothstep(.0,.07,abs(radius-.94*echo));
        ring *= smoothstep(.0,.15,echo)*(1.-smoothstep(.19,1.,echo))*fade;
        // Follow the ridge in model space so the pulse stays attached during a turn.
        float distanceToPulse = length(pos.xz-sweep.xy);
        float beam = exp(-distanceToPulse*distanceToPulse*75.) * sweep.z;
        hot = max(hot,beam);
        float light = .08+.69*slope+.49*pos.y;
        float tone = fade*light*(.71+.46*detail.y)*(1.-sweep.w*.3)+beam*.42;
        gl_PointSize = max(1.,lens.z*(.66+.77*slope+.45*detail.y+.24*pos.y+.57*beam)*zoom);
        tint = vec4(tone + .16*ring, max(hot,.52*ring), fade, ring);
      }`);
    const gradient = derivatives ? 'max(.002, fwidth(surface.y))' : '.007';
    attach(gl.FRAGMENT_SHADER, `${derivatives ? '#extension GL_OES_standard_derivatives : enable' : ''}
      precision mediump float;
      uniform float dark;
      uniform float solid;
      uniform mediump vec4 sweep;
      varying vec3 surface;
      varying vec4 tint;
      void main() {
        float dotAlpha = 1.-smoothstep(.27,.5,length(gl_PointCoord-.5));
        vec3 ink = mix(vec3(.08,.09,.11),vec3(.97,.975,1.),dark);
        vec3 accent = mix(vec3(.62,.16,.03),vec3(1.,.345,.145),dark);
        if (solid > .5) {
          // Intersect the actual triangles with horizontal planes. Antialias
          // the lines in screen space as the camera rises above the terrain.
          float width = min(.016,${gradient});
          float offset = abs(fract(surface.y*16.+.5)-.5)/16.;
          float contour = 1.-smoothstep(.0,width*1.35,offset);
          float reveal = smoothstep(.015,.34,sweep.w+surface.y*.23);
          float intensity = reveal*tint.z*(.13+.38*sweep.w)*smoothstep(.012,.13,surface.y);
          float distanceToPulse = length(surface.xz-sweep.xy);
          float pulse = exp(-distanceToPulse*distanceToPulse*52.)*sweep.z;
          float a = min(1.,contour*(intensity + tint.w*.68) + pulse*(.15+.52*contour));
          gl_FragColor = vec4(mix(ink,accent,max(max(pulse,tint.w),tint.y*.86))*a,a);
          return;
        }
        float a = min(1.,tint.x+tint.y*.5)*dotAlpha;
        gl_FragColor = vec4(mix(ink,accent,tint.y)*a,a);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const size = mobile.matches ? 168 : 248;
    const {vertices,indices} = geometry(size);
    function buffer(type,data) {
      gl.bindBuffer(type,gl.createBuffer());
      gl.bufferData(type,data,gl.STATIC_DRAW);
    }
    buffer(gl.ARRAY_BUFFER,vertices);
    buffer(gl.ELEMENT_ARRAY_BUFFER,indices);
    for(const [name,count,offset] of [['pos',3,0],['detail',2,12]]) {
      const loc = gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,count,gl.FLOAT,false,20,offset);
    }
    const [camera,lens,focus,dark] = ['camera','lens','focus','dark'].map(name=>gl.getUniformLocation(program,name));
    const solid = gl.getUniformLocation(program, 'solid');
    const sweep = gl.getUniformLocation(program, 'sweep');
    const wave = gl.getUniformLocation(program, 'echo');
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    return (view,scale,shift,t) => {
      const night = document.documentElement.dataset.theme === 'dark';
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform4fv(camera,view);
      gl.uniform3f(lens,scale,shift,canvas.width/size*.62);
      const peak = points[selected], u = smooth(phase);
      gl.uniform3fv(focus,peak);
      gl.uniform1f(wave,echo);
      gl.uniform4f(sweep,lerp(source[0],peak[0],u),lerp(source[1],peak[1],u),min(1,phase*9,(1-phase)*4),t);
      gl.uniform1f(dark,night ? 1 : 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Write the nearest surface and its contour lines before the point cloud.
      gl.disable(gl.BLEND);
      gl.uniform1f(solid,1);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.3,1);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.uniform1f(solid,0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS,0,size*size);
      gl.depthMask(true);
    };
  }

  function project(t,rot,lift) {
    const angle = -.13+.54*t+rot;
    const elevation = .31+.53*t+lift;
    const ca = cos(angle), sa = sin(angle), se = sin(elevation), ce = cos(elevation);
    const scale = .95-.165*t, shift = .41-.235*t;
    points.forEach(([x,z,h],i) => {
      const depth = z*ca-x*sa;
      const zoom = scale/(1-.19*depth);
      peaks[i].style.left = (50+50*(x*ca+z*sa)*zoom)+'%';
      peaks[i].style.top = (50+75*(shift+(depth*se-h*ce)*zoom))+'%';
    });
    if(draw) draw([ca,sa,se,ce],scale,shift,t);
  }

  function paint(now) {
    frame=0;
    if(!visible || document.hidden) return;
    const factor = 1-exp(-min(64,now-last)/88);
    last = now;
    const dest = pan + [0,-.12,.105][sample];
    current += (target-current)*factor;
    yaw += (dest-yaw)*factor;
    pitch += (tilt-pitch)*factor;
    const still = reduced.matches || !draw;
    const elapsed = now - startTime;
    phase = still ? 1 : clamp(elapsed/780);
    echo = still ? 1 : clamp((elapsed-550)/920);
    project(still ? 0 : smooth(current),still ? 0 : yaw,still ? 0 : pitch);
    if(draw) stage.classList.add('rendered');
    if(!still && (echo<1 || abs(current-target)+abs(dest-yaw)+abs(tilt-pitch)>.0005)) schedule();
  }
  function schedule() {
    if(!frame && visible && !document.hidden) frame=requestAnimationFrame(paint);
  }
  function measure() {
    if (!visible || reduced.matches || !draw) return;
    const story = stage.closest('.story').getBoundingClientRect();
    target = clamp((mobile.matches ? -stage.getBoundingClientRect().top+innerHeight*.45 : -story.top+76) /
      max(1, mobile.matches ? stage.offsetHeight : story.height-stage.parentElement.offsetHeight));
    schedule();
  }
  function resize() {
    if(!stage.clientWidth || !visible) return;
    const w = min(1800,Math.round(stage.clientWidth*min(2,max(1.5,devicePixelRatio))));
    if(canvas.width!==w) {
      canvas.width=w;
      canvas.height=Math.round(w/1.5);
    }
    measure();
    schedule();
  }
  function start() {
    if(draw === undefined) {
      try { draw=renderer(); } catch { draw=null; }
      if(draw && !reduced.matches && !document.hidden) {
        source = [0, .93];
        startTime = performance.now();
      }
    }
    resize();
  }
  project(0,0,0);
  stage.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse' || reduced.matches || !draw) return;
    const box=stage.getBoundingClientRect();
    pan = ((e.clientX-box.left)/box.width-.5)*.17;
    tilt = ((e.clientY-box.top)/box.height-.5)*.075;
    schedule();
  });
  stage.addEventListener('pointerleave',()=>{ pan=0; tilt=0; schedule(); });
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    draw=null;
    stage.classList.remove('rendered');
    project(0,0,0);
  });
  canvas.addEventListener('webglcontextrestored',()=>{draw=undefined;start();});
  window.addEventListener('scroll',measure,{passive:true});
  window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',schedule);
  document.addEventListener('themechange',schedule);
  reduced.addEventListener('change',()=>{
    startTime=-Infinity;
    resize();
  });
  if('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
  if('IntersectionObserver' in window) {
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(visible) start();
    }).observe(stage);
  } else { visible=true; start(); }
})();
