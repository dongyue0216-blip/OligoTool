'use strict';
const MultiAnnealing=(()=>{
 function clean(s){
  const t=s.replace(/\s/g,'').toUpperCase();
  if(!/^[ACGTU]{3,500}$/.test(t))throw Error('每条链请输入 3–500 个 A/C/G/T/U，方向 5′→3′');
  return t;
 }
 const pair=(a,b)=>['AT','TA','AU','UA','CG','GC'].includes(a+b)?'|':['GU','UG'].includes(a+b)?':':'x';
 const value={'|':2,':':1,x:-2};
 // For each AS and SS interval keep its best ungapped diagonal.
 function candidates(s,a,id){
  const rows=Array.from({length:s.length+1},()=>[]);
  const rev=[...a].reverse().join('');
  let best=null;
  for(let l=0;l<=s.length-3;l++){
   const choices=[];
   for(let j=0;j<=rev.length-3;j++){
    let score=0;
    for(let k=0;k<Math.min(s.length-l,rev.length-j);k++){
     const mark=pair(s[l+k],rev[j+k]);score+=value[mark];
     if(k<2||score<=0||mark==='x'||score<=(choices[k]?.score||0))continue;
     choices[k]={l,r:l+k+1,j,score,id};
    }
   }
   for(const c of choices)if(c){rows[c.r].push(c);if(!best||c.score>best.score)best=c}
  }
  return {rows,best};
 }
 function solve(ss,inputs){
  const s=clean(ss),as=inputs.map(clean);
  if(!as.length||as.length>8||as.reduce((n,a)=>n+a.length*Math.min(a.length,s.length)*s.length,0)>3e8||2**as.length*s.length**2*as.length>1e7)throw Error('超出联合计算规模，请缩短序列或减少 AS 数量');
  const sets=as.map((a,i)=>candidates(s,a,i)),independent=sets.map(x=>x.best);
  // dp[r][mask] covers SS[0,r). A transition consumes exactly one unused AS.
  const dp=[[{score:0,count:0}]];
  for(let r=1;r<=s.length;r++){
   const row=dp[r]=dp[r-1].slice();
   sets.forEach(({rows},i)=>{
    for(const c of rows[r])dp[c.l].forEach((prev,m)=>{
     const next=m|1<<i;if(next===m)return;
     const score=prev.score+c.score;
     if(!row[next]||score>row[next].score)row[next]={score,count:prev.count+1,prev,c};
    });
   });
  }
  let win=dp[s.length].reduce((a,b)=>b.score>a.score||b.score===a.score&&b.count>a.count?b:a);
  const score=win.score,regions=[];
  for(;win.c;win=win.prev){
   const {l,r,j,id}=win.c,a=as[id],rev=[...a].reverse().join('');
   const marks=[...s.slice(l,r)].map((b,k)=>pair(b,rev[j+k])).join('');
   const gc=[...s.slice(l,r)].filter(x=>'GC'.includes(x)).length;
   regions.unshift({...win.c,marks,rev,over3:j,over5:a.length-j-r+l,tm:2*(r-l+gc),
    gu:marks.split(':').length-1,mm:marks.split('x').length-1});
  }
  const conflicts=[];
  independent.forEach((a,i)=>independent.slice(0,i).forEach((b,j)=>{
   if(a&&b&&a.l<b.r&&b.l<a.r)conflicts.push('AS'+(j+1)+'/AS'+(i+1)+' @ '+(Math.max(a.l,b.l)+1)+'–'+Math.min(a.r,b.r));
  }));
  return {s,as,score,regions,independent,conflicts,gaps:regions.slice(1).map((c,i)=>c.l-regions[i].r)};
 }
 function report({s,as,score,regions,independent,conflicts,gaps}){
  const pad=Math.max(0,...regions.map(c=>c.j-c.l)),sp=n=>' '.repeat(n);
  const out=['联合得分 '+score+'    独立最优位点竞争 '+(conflicts.join(', ')||'无')+'    区间间隔 '+(gaps.length?gaps.join(', ')+' nt':'—'),'','SS   5′ '+sp(pad)+s+' 3′'];
  for(const c of regions)out.push('        '+sp(pad+c.l)+c.marks,'AS'+(c.id+1)+'  3′ '+sp(pad+c.l-c.j)+c.rev+' 5′');
  out.push('');
  as.forEach((a,i)=>{
   const c=regions.find(x=>x.id===i),b=independent[i];
   out.push('AS'+(i+1)+'   独立最优 '+(b?(b.l+1)+'–'+b.r:'—')+'   '+(c?
    'SS '+(c.l+1)+'–'+c.r+'   错配 '+c.mm+'   GU '+c.gu+'   AS overhang 5′/3′ '+c.over5+'/'+c.over3+' nt   Tm 粗估 '+c.tm+' °C':'未分配'));
  });
  if(regions.length)out.push('SS 外侧未配对 5′/3′ '+regions[0].l+'/'+(s.length-regions.at(-1).r)+' nt');
  return out.join('\n');
 }
 return {solve,report};
})();
if(typeof document!=='undefined'){
 const panel=document.createElement('details');
 panel.innerHTML='<summary style="cursor:pointer;font-weight:600">双靶点退火 · SS + AS1 + AS2</summary><p>三条链均按 5′ → 3′ 输入，使用 A/C/G/T/U。每条 AS 至多占用一个连续区间，最短 3 nt。</p>'+
 ['SS','AS1','AS2'].map(n=>'<label>'+n+'<textarea rows="2" id="dual'+n+'" style="width:100%"></textarea></label>').join('')+
 '<button type="button" id="dualRun">联合分析</button><pre style="overflow:auto;white-space:pre" aria-live="polite"></pre><p>| 互补 +2　: GU +1　x 错配 −2。仅选正分区间，末位不取错配。竞争按各自最高分的首个位点标注。Tm 仅按 SS 区段 Wallace 规则 2(A+T/U)+4(G+C) 粗估，未校正盐、浓度、错配或 GU，不适合作为长链、RNA 或实验退火温度预测。</p>';
 document.getElementById('hybridizationAnalysis').append(panel);
 const out=panel.querySelector('pre');
 panel.oninput=()=>out.textContent='';
 panel.querySelector('button').onclick=()=>{
  try{const [s,...as]=Array.from(panel.querySelectorAll('textarea'),x=>x.value);
   out.textContent=MultiAnnealing.report(MultiAnnealing.solve(s,as));
  }catch(e){out.textContent=e.message}
 };
}
