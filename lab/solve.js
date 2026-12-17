// Fixed-basis shell + gas FEM, ported from experiments/tennis_joint_fit/experiment.py.
// Coordinates are vertical translation and 40 deformation modes. SI internally.
function makeBounceSolver(data) {
  const n = 41, dt = .0000625, half = dt / 2, c = half * half, g = 9.80665;
  const vec = (size = n) => new Float64Array(size);
  function unpack(key, Type = Float32Array) {
    return new Type(Uint8Array.from(atob(data[key]), s => s.charCodeAt(0)).buffer);
  }
  const B = unpack('basis'), z = unpack('z'), kn = unpack('kn');
  const [shellM, shellK, gasM, gasK] = ['shellM','shellK','gasM','gasK'].map(k => unpack(k, Float64Array));
  function dot(a,b,offset=0) {
    let sum = 0;
    for (let i=0; i<n; i++) sum += a[offset+i]*b[i];
    return sum;
  }
  function factor(A) {
    for (let i=0; i<n; i++) for (let j=0; j<=i; j++) {
      let v = A[i*n+j];
      for (let k=0; k<j; k++) v -= A[i*n+k]*A[j*n+k];
      A[i*n+j] = i===j ? Math.sqrt(v) : v/A[j*n+j];
    }
  }
  function solve(L,b) {
    for (let i=0; i<n; i++) {
      for (let k=0; k<i; k++) b[i] -= L[i*n+k]*b[k];
      b[i] /= L[i*n+i];
    }
    for (let i=n-1; i>=0; i--) {
      for (let k=i+1; k<n; k++) b[i] -= L[k*n+i]*b[k];
      b[i] /= L[i*n+i];
    }
  }
  function contacts(q) {
    const nodes = [];
    for (let j=0; j<z.length; j++) if (z[j]+dot(B,q,j*n)<0) nodes.push(j);
    return nodes;
  }
  return function run([E,rho,damping]) {
    const beta=damping*1e-6, scale=E/data.E;
    const Ks=shellK.map(x=>x*scale), Ms=shellM.map(x=>x*rho/data.rho);
    const K=Ks.map((x,i)=>x+gasK[i]), M=Ms.map((x,i)=>x+gasM[i]);
    const A=M.map((x,i)=>x+(c+half*beta)*K[i]);
    const cache=new Map();
    function system(nodes) {
      const key=nodes.join(',');
      if (cache.has(key)) return cache.get(key);
      const F=vec(n*n), offset=vec();
      for (const node of nodes) {
        const j=node*n;
        for (let i=0; i<n; i++) {
          const weight=kn[node]*scale*B[j+i];
          offset[i]+=weight*z[node];
          for (let k=0; k<n; k++) F[i*n+k]+=weight*B[j+k];
        }
      }
      const L=A.map((x,i)=>x+c*F[i]);
      factor(L);
      const result={F,offset,L};
      cache.set(key,result);
      return result;
    }
    // State 0 is the forward solution. States 1..3 are derivatives wrt log(E, rho, beta).
    const state=Array.from({length:4},()=>({q:vec(),v:vec(),a:vec(),p:vec(),w:vec(),d:vec()}));
    const main=state[0], lead=.624, elapsed=lead-.006, v0=9.81*lead-data.speed;
    main.q[0]=data.speed*lead-.5*9.81*lead**2+v0*elapsed-.5*g*elapsed**2;
    main.v[0]=v0-g*elapsed;
    main.a[0]=-g;
    const centre=q=>dot(M,q)/M[0];
    const massTerm=q=>(dot(Ms,q)-Ms[0]*centre(q))/M[0];
    const count=roundSteps(.81)+1;
    function roundSteps(t) {return Math.round((t+.006)/dt);}
    const curves=state.map(()=>vec(count));
    const rhs=vec(), elastic=vec();
    // Keep modal states near impacts. In free flight the solver resets vibration.
    const modes=new Map();
    let flight=false;
    for (let step=0; step<count; step++) {
      if (step>0 && main.q[0]>.023) {
        // The centre of mass is ballistic outside contact. Drop residual vibrations
        // in the long free-flight interval before any subsequent impact.
        if (!flight) {
          for (const field of ['q','v']) {
            const correction=massTerm(main[field]);
            for (const [h,s] of state.entries()) {
              const value=centre(s[field])+(h===2?correction:0);
              s[field].fill(0); s[field][0]=value;
              s.a.fill(0);
            }
          }
          main.a[0]=-g;
        }
        flight=true;
        for (const s of state) {
          s.q[0]+=dt*(s.v[0]+half*s.a[0]);
          s.v[0]+=dt*s.a[0];
        }
      } else if (step>0) {
        flight=false;
        for (const s of state) for (let i=0;i<n;i++) {
          s.p[i]=s.q[i]+dt*s.v[i]+c*s.a[i];
          s.w[i]=s.v[i]+half*s.a[i];
          s.d[i]=s.p[i]+beta*s.w[i];
        }
        for (let i=0;i<n;i++) rhs[i]=-g*M[i]-dot(K,main.d,i*n);
        let active=contacts(main.p), sys;
        for (let iter=0; ; iter++) {
          if (iter===24) throw Error('Floor contact failed to converge');
          sys=system(active);
          for (let i=0;i<n;i++) main.a[i]=rhs[i]-sys.offset[i]-dot(sys.F,main.p,i*n);
          solve(sys.L,main.a);
          for (let i=0;i<n;i++) {
            main.q[i]=main.p[i]+c*main.a[i];
            main.v[i]=main.w[i]+half*main.a[i];
            elastic[i]=main.q[i]+beta*main.v[i];
          }
          const next=contacts(main.q);
          if (next.length===active.length && next.every((v,i)=>v===active[i])) break;
          active=next;
        }
        for (let h=1;h<4;h++) {
          const s=state[h];
          for (let i=0;i<n;i++) {
            const row=i*n;
            const source=h===1 ? dot(Ks,elastic,row)+sys.offset[i]+dot(sys.F,main.q,row)
              : h===2 ? dot(Ms,main.a,row)+g*Ms[i] : beta*dot(K,main.v,row);
            s.a[i]=-dot(K,s.d,row)-dot(sys.F,s.p,row)-source;
          }
          solve(sys.L,s.a);
          for (let i=0;i<n;i++) {
            s.q[i]=s.p[i]+c*s.a[i];
            s.v[i]=s.w[i]+half*s.a[i];
          }
        }
      }
      for (let i=0;i<4;i++) curves[i][step]=centre(state[i].q);
      curves[2][step]+=massTerm(main.q);
      if (!flight) modes.set(step,main.q.slice(1));
    }
    // Output every 2 ms starting at impact. The first row is height and
    // the other rows are sensitivities to log(E), log(rho), log(beta).
    const stride=Math.round(.002/dt);
    const [heights,...jacobian]=curves.map(row=>row.slice(roundSteps(0)).filter((_,i)=>i%stride===0));
    if (!Number.isFinite(Math.max(...heights))) throw Error('Non-finite result');
    return {dt,modes,heights,jacobian};
  };
}
