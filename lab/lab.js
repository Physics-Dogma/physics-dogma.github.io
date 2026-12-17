(() => {
  const teal='#00777c', orange='#cf5d25', ink='#173548', muted='#526875';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const decode=(s,Type=Float32Array)=>new Type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
  const number=x=>x.toLocaleString('en-US',{maximumFractionDigits:0});
  function text(ctx,value,x,y,align='left',color=muted,size=12) {
    ctx.font='500 '+size+'px Helvetica, Arial, sans-serif';
    ctx.fillStyle=color; ctx.textAlign=align; ctx.fillText(value,x,y);
  }
  function line(ctx,x,y,x2,y2,color,width=1) {
    ctx.strokeStyle=color; ctx.lineWidth=width;
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x2,y2); ctx.stroke();
  }
  function dot(ctx,x,y,r,color) {
    ctx.fillStyle=color; ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI); ctx.fill();
  }
  function curve(ctx,points,x,y,color) {
    ctx.lineWidth=2.3; ctx.strokeStyle=color; ctx.beginPath();
    points.forEach((v,i)=>ctx.lineTo(x(i),y(v))); ctx.stroke();
  }
  function grid(ctx,x0,x1,y,marks,unit) {
    for (const value of marks) {
      line(ctx,x0,y(value),x1,y(value),'#dde6eb');
      text(ctx,value+unit,x0-7,y(value)+4,'right',muted,11);
    }
  }
  // Project the triangle vertices and cull back faces using their winding.
  function drawSurface(ctx,cx,floor,radius,m,at,kind) {
    const small=kind==='bounce', full=kind==='full';
    const {faces}=m;
    const count=(small?m.vertices.length:m.size)/3, scale=radius/.0335;
    const X=new Float32Array(count),Y=new Float32Array(count);
    for(let i=0;i<count;i++) {
      const x=at(3*i),y=at(3*i+1);
      X[i]=cx+scale*(.94*x+.342*y);
      Y[i]=floor-scale*at(3*i+2);
    }
    const solid=new Path2D();
    for(let i=0;i<faces.length;i+=3) {
      const a=faces[i],b=faces[i+1],c=faces[i+2];
      if ((X[b]-X[a])*(Y[c]-Y[a]) >= (Y[b]-Y[a])*(X[c]-X[a])) continue;
      solid.moveTo(X[a],Y[a]);solid.lineTo(X[b],Y[b]);solid.lineTo(X[c],Y[c]);solid.closePath();
    }
    const cy=(Math.min(...Y)+Math.max(...Y))/2;
    const shade=ctx.createRadialGradient(cx-radius*.37,cy-radius*.47,0,cx,cy,radius*1.1);
    const colors=small?['#f8ffac','#d2e44b','#889b13']:full?['#c6faf0','#68d7c9','#20858a']:['#ffe2ab','#ffa654','#ce6228'];
    shade.addColorStop(0,colors[0]);shade.addColorStop(.72,colors[1]);shade.addColorStop(1,colors[2]);
    ctx.fillStyle=shade;ctx.fill(solid);
    ctx.lineJoin='round';ctx.lineWidth=small?Math.max(.55,radius*.016):Math.max(.65,radius*.009);
    ctx.strokeStyle=small?'#425019dc':full?'#164955da':'#813509a8';
    ctx.stroke(solid);
  }
  function ball(ctx,x,y,r,result,time,bottom) {
    const m=bounceMesh;
    if(!m.ready) {
      m.vertices=decode(m.vertices);m.shapes=decode(m.shapes);
      m.faces=decode(m.faces,Uint16Array);m.ready=true;
    }
    const step=(time+.006)/.00025,i0=Math.floor(step),weight=step-i0;
    const a=result.modes.get(i0),b=result.modes.get(i0+1);
    const modes=a||b?new Float64Array(40):null;
    if (modes) for(let j=0;j<40;j++) modes[j]=(1-weight)*(a?.[j]||0)+weight*(b?.[j]||0);
    const pos=m.vertices.slice();
    if(modes) for(let i=0;i<pos.length;i++) {
      let delta=0;
      for(let k=0;k<40;k++)delta+=m.shapes[i*40+k]*modes[k];
      pos[i]+=delta;
    }
    let low=Infinity;
    for(let i=2;i<pos.length;i+=3)low=Math.min(low,pos[i]);
    drawSurface(ctx,x,Math.min(y+r,bottom)+low*r/.0335,r,m,i=>pos[i],'bounce');
  }
  function heightAt(result,time) {
    if(time<0) return -bounceData.speed*time-4.903325*time*time;
    const j=Math.min(405,time*500),i=Math.floor(j),a=result.heights;
    return mix(a[i],a[i+1]??a[i],j-i);
  }
  function drawBounce(ctx,w,h,result,t,opacity) {
    const bottom=h-9, time=1.41*t-.6, z=heightAt(result,time);
    const r=Math.min(w*.35,h*.196),cx=w/2;
    ctx.fillStyle='#edf4f4';ctx.fillRect(0,0,w,bottom);
    const cy=bottom-r-Math.max(0,z)/1.8*(bottom-2*r-4);
    ctx.globalAlpha=opacity;ctx.beginPath();ctx.ellipse(cx,bottom,r*(1-.42*z),3,0,0,Math.PI*2);
    ctx.fillStyle='rgba(23,53,72,'+(.32-.12*z)+')';ctx.fill();
    
    ball(ctx,cx,cy,r,result,time,bottom);
    ctx.globalAlpha=1;ctx.fillStyle=ink;ctx.fillRect(0,bottom,w,9);
  }

  const mix=(a,b,t)=>a+(b-a)*t;
  const clamp=x=>Math.min(1,Math.max(0,x));

  // Use the same load/unload branch and interpolation for force and surface.
  function compression(E) {
    const data=plateData;
    if(typeof data.xyz==='string') {
      data.xyz=decode(data.xyz,Int16Array);
      data.faces=decode(data.faces,Uint16Array);
    }
    const upper=data.E.findIndex((v,i)=>i>0 && v>=E);
    const weight=(E-data.E[upper-1])/(data.E[upper]-data.E[upper-1]);
    const span=data.E[upper]-data.E[upper-1];
    const slope=data.force[upper-1].map((v,i)=>E*(data.force[upper][i]-v)/span);
    const load=data.force[upper-1].map((v,i)=>mix(v,data.force[upper][i],weight));
    const length=data.xyz.length/data.E.length;
    const vertices=new Float32Array(length);
    for(let i=0;i<length;i++) {
      vertices[i]=mix(data.xyz[(upper-1)*length+i],data.xyz[upper*length+i],weight)/800000;
    }
    function state(t) {
      const q=clamp((Math.min(t,1-t)-.04)/.41);
      const mm=5-5*Math.cos(Math.PI*q);
      const j=data.closure.findIndex((v,i)=>i>0 && v>=mm);
      const a=(mm-data.closure[j-1])/(data.closure[j]-data.closure[j-1]);
      const index=t<.5?j-1+a:load.length-j-a;
      const k=Math.min(load.length-2,Math.floor(index));
      return {mm,k,u:index-k,force:mix(load[k],load[k+1],index-k),sensitivity:mix(slope[k],slope[k+1],index-k)};
    }
    const samples=Array.from({length:283},(_,i)=>state(i/282));
    const series=samples.map(s=>s.force),sensitivity=samples.map(s=>s.sensitivity);
    const stride=length/load.length;
    const mesh={vertices:vertices.subarray(0,stride),faces:data.faces};
    return {E,state,series,sensitivity,stride,vertices,mesh};
  }

  // Static balance: mass = water density * submerged spherical cap volume.
  function flotation(density) {
    const shell=(57.7-bounceData.gasMass)*density/bounceData.rho;
    const capacity=1000*1000*4*Math.PI*.0335**3/3; // displaced water in grams
    const fraction=clamp((shell+bounceData.gasMass)/capacity);
    let lo=0,hi=2;
    for(let i=0;i<40;i++) {
      const d=(lo+hi)/2; // cap height / radius
      if(d*d*(3-d)/4<fraction) lo=d; else hi=d;
    }
    return {density,fraction,depth:(lo+hi)/2,sensitivity:shell/capacity};
  }

  function makeJointFit(solve) {
    function simulate([E,rho,beta]) {
      return {...solve([E,rho,beta]),press:compression(E),water:flotation(rho)};
    }
    const target=simulate([18.69,1277,233.9]);
    function evaluate(params) {
      const r=simulate(params);
      const gradient=[0,0,0];
      // Equal weights after normalizing each squared error by target energy.
      function term(values,truth,J,start=0) {
        let energy=0,error=0;
        for(let i=start;i<truth.length;i++) energy+=truth[i]**2;
        for(let i=start;i<truth.length;i++) {
          const residual=values[i]-truth[i];
          error+=residual**2;
          J.forEach((row,j)=>{
            gradient[j]+=2/3*row[i]*residual/energy;
          });
        }
        return error/energy;
      }
      const losses=[
        term(r.heights,target.heights,r.jacobian,1),
        term(r.press.series,target.press.series,[r.press.sensitivity]),
        term([r.water.fraction],[target.water.fraction],[[0],[r.water.sensitivity]])
      ];
      const loss=losses.reduce((a,b)=>a+b)/3;
      return {...r,target,loss,losses,gradient};
    }
    // Ordinary descent in dimensionless coordinates p / units. Convert
    // the log derivatives by the chain rule. Limit the whole step, never
    // individual gradient components, before projecting onto slider bounds.
    const units=[20,1300,250];
    function advance(p,r) {
      const grad=p.map((v,i)=>r.gradient[i]*units[i]/v);
      const rate=Math.min(.17,.065/Math.hypot(...grad));
      return p.map((v,i)=>v-rate*units[i]*grad[i]);
    }
    return {evaluate,advance};
  }

  function drawPlot(ctx,w,h,result,t,j) {
    const target=result.target,color=[teal,'#b45019','#6351ae'][j];
    const x0=31,x1=w-10,base=h-24,top=29;
    const x=u=>mix(x0,x1,u);
    let max,values,truth,stride;
    if(j===0) {
      max=2;
      values=Array.from({length:706},(_,i)=>heightAt(result,i/500-.6));
      truth=target.heights;
      stride=20;
    } else if(j===1) {
      values=result.press.series;
      truth=target.press.series;
      max=40*Math.ceil(Math.max(...values,...truth)/40);
      stride=14;
    } else {
      max=100;
      values=[100*result.water.fraction,100*result.water.fraction];
      truth=Array(11).fill(100*target.water.fraction);
      stride=1;
    }
    const y=v=>mix(base,top,v/max);
    grid(ctx,x0,x1,y,Array.from({length:5},(_,i)=>max*i/4),'');
    text(ctx,['Height (m)','Reaction force (N)','Submerged volume (%)'][j],w/2,16,'center',ink,w<205?11:12);
    text(ctx,'0',x0,h-6,'left',muted,11);
    text(ctx,'1.41 s',x1,h-6,'right',muted,11);
    if(w>162) text(ctx,j===0?'Impact':'0.7',x(j===0 ? .6/1.41 : .7/1.41),h-6,'center',muted,11);
    const last=values.length-1;
    curve(ctx,values,i=>x(i/last),y,color);
    for(let i=j===0?stride:0;i<truth.length;i+=stride) {
      const u=j===0?(300+i)/705:i/(truth.length-1);
      dot(ctx,x(u),y(truth[i]),3,color);
      dot(ctx,x(u),y(truth[i]),1.5,'white');
    }
    line(ctx,x(t),top,x(t),base,'#66889685');
    const k=Math.min(last-1,Math.floor(t*last));
    dot(ctx,x(t),y(mix(values[k],values[k+1],t*last-k)),4.2,color);
  }

  function drawCompression(ctx,w,h,result,t) {
    const test=result.press;
    const lane=w,base=h,cx=w/2,cy=h/2,r=Math.min(w*.37,h*.315);
    const {mm,k,u}=test.state(t),{vertices,stride,mesh}=test;
    const offset=k*stride;
    ctx.fillStyle='#edf4f4';ctx.fillRect(0,0,lane,base);
    drawSurface(ctx,cx,cy,r,mesh,i=>mix(vertices[offset+i],vertices[offset+stride+i],u),'bounce');
    const gap=r*(1-mm/67);
    for(const side of [-1,1]) {
      ctx.save();ctx.translate(cx,cy+side*gap);ctx.scale(1,side);
      ctx.fillStyle='#93aab6';ctx.fillRect(-r*.24,6,r*.48,cy-gap-6);
      ctx.fillStyle=ink;ctx.fillRect(-cx*.94,0,lane*.94,8);
      ctx.fillStyle='#48697a';ctx.fillRect(-cx*.94,3,lane*.94,5);
      ctx.restore();
    }
  }

  function drawFloat(ctx,w,h,result) {
    const water=h*.52,r=Math.min(w*.37,h*.29);
    const cy=water+r*(result.water.depth-1);
    ctx.fillStyle='#edf4f4';ctx.fillRect(0,0,w,h);
    drawSurface(ctx,w/2,cy+r,r,bounceMesh,j=>bounceMesh.vertices[j],'bounce');
    ctx.fillStyle='rgba(53,164,209,.35)';ctx.fillRect(0,water,w,h-water);
    line(ctx,0,water,w,water,'#1683ab',2);
  }

  // Exact POD force traces from the film. The stored surface samples and
  // chart cover the first 5 ms, while peak and timing use the full 10 ms.
  function videoImpact(count) {
    const d=podData;
    const m=d.model ||= {
      faces:decode(d.faces,Uint16Array),full:decode(d.full),
      reference:decode(d.reference,Float64Array),base:decode(d.base),basis:decode(d.basis)
    };
    const index=count-1, size=m.base.length, q=decode(d.coeffs[index]);
    const frames=new Float32Array(50*size);
    for(let f=0;f<50;f++) for(let i=0;i<size;i++) {
      let x=m.base[i];
      for(let j=0;j<d.rank;j++) x+=q[f*d.rank+j]*m.basis[i*d.rank+j];
      frames[f*size+i]=x;
    }
    return {...m,size,frames,force:decode(d.forces[index],Float64Array),ms:d.ms[index]};
  }
  function mesh(ctx,cx,floor,radius,m,t,full) {
    const k=t*49,a=Math.floor(k),b=Math.min(49,a+1),alpha=k-a;
    const points=full?m.full:m.frames;
    const at=i=>(1-alpha)*points[a*m.size+i]+alpha*points[b*m.size+i];
    drawSurface(ctx,cx,floor,radius,m,at,full?'full':'rom');
  }
  function drawImpact(ctx,w,h,m,t,opacity) {
    const floor=h*.515,r=Math.min(floor*.43,w*.195);
    for (let i=0;i<2;i++) {
      const x=w*(i ? .75 : .25), half=w*.223;
      ctx.globalAlpha=opacity;
      mesh(ctx,x,floor,r,m,t,!i);
      ctx.globalAlpha=1;
      const slab=ctx.createLinearGradient(0,floor,0,floor+14);
      slab.addColorStop(0,'#50697a');slab.addColorStop(.22,'#50697a');
      slab.addColorStop(.23,'#233b4e');slab.addColorStop(1,'#112739');
      ctx.fillStyle=slab;ctx.fillRect(x-half,floor,2*half,14);
    }
    const x0=42,x1=w-8,base=h-20,top=floor+34;
    const reference=m.reference.subarray(0,50);
    const force=m.force.subarray(0,50);
    const last=force.length-1;
    const x=i=>x0+(x1-x0)*i/last;
    const k=Math.round(t*last);
    const max=100*Math.ceil(Math.max(...m.reference,...m.force)/100);
    const y=f=>base-(base-top)*f/max;
    grid(ctx,x0,x1,y,[0,max/2,max],' N');
    curve(ctx,reference,x,y,teal);
    curve(ctx,force,x,y,orange);
    dot(ctx,x(k),y(m.reference[k]),3.4,teal);
    dot(ctx,x(k),y(m.force[k]),3.4,orange);
    line(ctx,x(k),top,x(k),base,'#4f617b88');
    for (const ms of (w<380?[.1,2,3.5,5]:[.1,1,2,3,4,5]))
      text(ctx,ms+' ms',x(ms*force.length/5-1),h-3,ms===5?'right':ms===.1?'left':'center',muted,11);
  }

  function setup(id) {
    const section=document.getElementById(id), bounce=id==='method';
    const get=selector=>section.querySelector(selector);
    const panel=get('.lab-panel'), switcher=get('.lab-switch'), clip=get('video'), copy=get('.copy');
    const interactive=switcher.querySelector('button'),video=switcher.querySelector('button:last-child');
    const canvases=[...panel.querySelectorAll('canvas:not(.test-plot)')];
    const plots=[...panel.querySelectorAll('.test-plot')];
    const runButton=get('[data-run]');
    let optimizing=false,steps=0,point;
    const readouts=[...panel.querySelectorAll('[data-value]')];
    const sliders=[...section.querySelectorAll('.lab-settings input')];
    const metrics=[...section.querySelectorAll('.readings b')];
    const info=get('.lab-explain'),play=get('[data-play]'),scrubber=get('.lab-playback input');
    const params=()=>sliders.map(input=>input.valueAsNumber);
    let solver,result,ready=false,shown=false,inView=false,running=!reduced.matches;
    let lastStep=0;
    let t=bounce ? .18 : .3,prev=0,request=0,dirty=false;
    const display=(vals)=>metrics.forEach((el,i)=>el.textContent=vals[i]);
    function readSliders() {
      const p=params();
      const values=bounce?[p[0].toFixed(2)+' MPa',number(p[1])+' kg/m³',p[2].toFixed(1)+' µs']:
        [String(p[0])];
      sliders.forEach((el,i)=>{
        el.previousElementSibling.textContent=values[i];
        el.setAttribute('aria-valuetext',values[i]);
      });
    }
    function update(calculated) {
      readSliders();
      if (bounce) {
        if(!calculated) {point=params();steps=0;}
        result=calculated||solver.evaluate(point);
        get('[data-count]').textContent='Step '+steps;
        get('[data-loss]').textContent='Loss  '+result.loss.toPrecision(3);
        const done=result.loss<=1e-9;
        get('[data-fit]').disabled=runButton.disabled=done;
        if(done) stopFit();
        info.textContent="";
      } else {
        result=videoImpact(params()[0]);
        const full=Math.max(...result.reference),rom=Math.max(...result.force);
        const err=100*Math.abs(rom/full-1);
        const ratio=podData.fullMs/result.ms;
        const elapsed=result.ms>=1000?(result.ms/1000).toFixed(2)+' s':result.ms.toFixed(2)+' ms';
        const speed=ratio>=100?number(ratio):ratio.toFixed(2);
        display([err.toFixed(3)+'%',elapsed,speed+'×']);
        info.textContent='';
      }
      dirty=false;
    }
    function randomize() {
      for(const el of sliders) el.value=+el.min+Math.random()*(el.max-el.min);
    }
    function stopFit() {
      optimizing=false;
      runButton.textContent='Run gradient descent';
    }
    function step() {
      if(dirty) update();
      if(result.loss<=1e-9) return;
      // Keep full precision between iterations. Only the controls round.
      const next=solver.advance(point,result).map((v,i)=>
        Math.min(+sliders[i].max,Math.max(+sliders[i].min,v)));
      if(next.every((v,i)=>v===point[i])) {
        stopFit();
        info.textContent='Stopped at a parameter bound. Try another starting point.';
        return;
      }
      point=next;
      sliders.forEach((s,i)=>s.value=point[i]);
      steps++;
      update(solver.evaluate(point));
      if(optimizing && steps>=150 && result.loss>1e-9) {
        stopFit();
        info.textContent='Step limit reached before convergence.';
      }
      schedule();
    }
    function paintCanvas(canvas,draw,data,frame,opacity) {
      const ctx=canvas.getContext('2d');
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if (!w||!h) return;
      const dpr=Math.min(2,window.devicePixelRatio||1);
      if (canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
        canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
      }
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
      draw(ctx,w,h,data,frame,opacity);
    }
    function paint() {
      const frame=Math.min(1,t);
      const opacity=running?Math.max(0,Math.min(1,(1.06-t)/.06,t/.055)):1;
      paintCanvas(canvases[0],bounce?drawBounce:drawImpact,result,frame,opacity);
      if (bounce) {
        paintCanvas(canvases[1],drawCompression,result,frame);
        paintCanvas(canvases[2],drawFloat,result,frame);
        plots.forEach((plot,i)=>paintCanvas(plot,drawPlot,result,frame,i));
        readouts[0].textContent=Math.max(0,heightAt(result,frame*1.41-.6)).toFixed(2)+' m';
        readouts[1].textContent=result.press.state(frame).force.toFixed(1)+' N';
        readouts[2].textContent=(100*result.water.fraction).toFixed(2)+'%';
      }
      scrubber.value=Math.round(1000*frame);
      const time=bounce?(Math.round(141*frame)/100).toFixed(2)+' s':(.1+4.9*frame).toFixed(2)+' ms';
      get('.lab-time').textContent=time;
      scrubber.setAttribute('aria-valuetext',time);
      play.textContent=running?'Pause':'Play';
    }
    function tick(now) {
      request=0;
      if (!shown||!ready||!inView||document.hidden) { prev=0;return; }
      if (dirty) update();
      if(optimizing && now-lastStep>=90) {
        step();
        lastStep=now;
      }
      if (running && prev) {
        if (bounce) t=(t+(now-prev)/1410)%1.06;
        else t=(t+Math.min(now-prev,32)/3350)%1.06;
      }
      prev=now;
      paint();
      if (running || optimizing) schedule();
    }
    function schedule() {
      if (!request && ready && shown && inView && !document.hidden) request=requestAnimationFrame(tick);
    }
    function select(show) {
      shown=show;
      if (show) clip.pause();
      panel.hidden=!show;
      clip.hidden=copy.hidden=show;
      interactive.setAttribute('aria-pressed',String(show));
      video.setAttribute('aria-pressed',String(!show));
      prev=0;
      if (show) schedule();
      else if (!reduced.matches) clip.play().catch(()=>{clip.controls=true;});
    }
    function load() {
      if (ready || panel.hasAttribute('aria-busy')) return;
      panel.setAttribute('aria-busy','true');
      const script=document.createElement('script');
      script.src=bounce?'lab/bounceData.js?v=gd2':'lab/podData.js?v=pod21';
      script.onload=()=>{
        panel.removeAttribute('aria-busy');
        if (bounce) solver=makeJointFit(makeBounceSolver(bounceData));
        update();ready=true;prev=0;schedule();
      };
      script.onerror=()=>{panel.removeAttribute('aria-busy');select(false);};
      document.head.append(script);
    }
    interactive.onclick=()=>{select(true);load();};
    video.onclick=()=>select(false);
    play.onclick=()=>{running=!running;prev=0;schedule();};
    scrubber.oninput=()=>{running=false;t=scrubber.valueAsNumber/1000;schedule();};
    get('[data-reset]').onclick=()=>{
      if(bounce) {stopFit();randomize();}
      else sliders.forEach(el=>{el.disabled=false;el.value=el.defaultValue;});
      t=bounce ? .18 : .3;dirty=true;schedule();
    };
    if (bounce) {
      randomize();
      get('[data-fit]').onclick=()=>{stopFit();if(ready) step();};
      runButton.onclick=()=>{
        if(!ready || optimizing) return stopFit();
        optimizing=true;
        runButton.textContent='Stop';
        schedule();
      };
    }
    for (const s of sliders) s.oninput=()=>{if(bounce) stopFit();if(ready) readSliders();dirty=true;schedule();};
    document.addEventListener('visibilitychange',()=>{prev=0;schedule();});
    reduced.addEventListener('change',()=>{running=!reduced.matches;prev=0;schedule();});
    new ResizeObserver(schedule).observe(canvases[0]);
    info.textContent='Loading simulation data…';
    const loader=new IntersectionObserver(entries=>{
      if (entries.some(entry=>entry.isIntersecting)) {loader.disconnect();load();}
    },{rootMargin:'650px'});
    new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;prev=0;schedule();}).observe(section);
    switcher.hidden=false;select(true);loader.observe(section);
  }
  setup('method');
  setup('reduction');
})();
