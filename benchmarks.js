/* Group benchmarks: no individual highest scorer. */
function rankedRows(records){return records.filter(r=>score(r.overall)!==null)}
function topBand(records,p){
 const rs=rankedRows(records),v=rs.map(r=>score(r.overall)).sort((a,b)=>b-a);
 const cutoff=v.length?v[Math.ceil(v.length*p/100)-1]:null;
 return {cutoff,rows:cutoff===null?[]:rs.filter(r=>score(r.overall)>=cutoff),total:rs.length};
}
function quartileBands(records){
 const rs=rankedRows(records),v=rs.map(r=>score(r.overall)).sort((a,b)=>a-b);
 const cuts=[.25,.5,.75].map(p=>quantile(v,p));
 const bands=[[],[],[],[]];
 for(const r of rs){const x=score(r.overall),i=cuts.findIndex(c=>x<=c);bands[i<0?3:i].push(r)}
 return {cuts,bands,total:rs.length};
}
const bandNames=()=>[tr('下位25%（Q1）','Q1 (lowest)'),tr('第2四分位群','Q2'),tr('第3四分位群','Q3'),tr('上位25%（Q4）','Q4 (highest)')];
function bandSummary(records){return metrics.map(([k,label])=>({k,label,...describe(records.map(r=>score(r[k])).filter(v=>v!==null))}))}
function bandData(selected,reference,p,percentile){
 const rs=rankedRows(selected),ref=rankedRows(reference),ct=topBand(rs,p),ft=topBand(ref,p),q=quartileBands(ref);
 const sets=[rs,ref,ct.rows,ft.rows],stats=sets.map(bandSummary),names=bandNames();
 const groups=q.bands.map((rows,i)=>({name:names[i],rows,stats:bandSummary(rows)}));
 const diff=(a,b)=>a===null||b===null?null:a-b;
 const rows=metrics.map(([k,label],i)=>{
  const v=ref.map(r=>score(r[k])).filter(v=>v!==null).sort((a,b)=>a-b),pv=quantile(v,percentile/100);
  return {k,label,cm:stats[0][i].mean,cn:stats[0][i].n,fm:stats[1][i].mean,fn:stats[1][i].n,ct:stats[2][i].mean,ctn:stats[2][i].n,ft:stats[3][i].mean,ftn:stats[3][i].n,pv,pn:v.length,cGap:diff(stats[2][i].mean,stats[0][i].mean),fGap:diff(stats[3][i].mean,stats[0][i].mean),pGap:diff(pv,stats[0][i].mean)};
 });
 return {rs,ref,ct,ft,q,groups,rows,p,percentile,excludedSelected:selected.length-rs.length,excludedReference:reference.length-ref.length,scale:profileScale([...rs,...ref])};
}
function benchmarkContext(a){
 const delivery=$('statDelivery').value,reference=analysisRecords(data,a.mode).filter(r=>!delivery||s(r.delivery)===delivery);
 const groups=[...new Map(a.records.filter(r=>s(r.cls)).map(r=>[group(r),groupName(r)])).entries()].sort((a,b)=>a[1].localeCompare(b[1],undefined,{numeric:true}));
 options($('benchClass'),groups,true);
 const g=$('benchClass').value,selected=g?a.records.filter(r=>group(r)===g):a.records;
 const valid=(id,def)=>{const v=Number($(id).value);return $(id).value!==''&&Number.isFinite(v)&&v>=1&&v<=100?v:def};
 const p=valid('benchPercent',10),pct=valid('benchQuantile',90);
 const b=bandData(selected,reference,p,pct);
 return {...b,name:g?groups.find(x=>x[0]===g)?.[1]:tr('選択対象全体','Selected total'),unit:a.mode};
}
function bandSeries(b){
 return [['cm',tr('対象平均','Selected mean'),'#527eaa'],['fm',tr('学部平均','Faculty mean'),'#84949d'],['ct',tr('対象上位','Selected top')+' '+b.p+'%','#d17b39'],['ft',tr('学部上位','Faculty top')+' '+b.p+'%','#27877b']].map(([key,name,color])=>({key,name,color,vs:skills.map(([k])=>b.rows.find(r=>r.k===k)[key])}));
}
function benchmarkRadar(b){
 const lines=bandSeries(b),{min,max}=b.scale,w=760,h=430,cx=380,cy=205,R=135,svg=graphBase(w,h,tr('上位集団との技能プロフィール比較','Upper-band skill profiles'));
 const point=(i,v)=>[cx+R*(v-min)/(max-min)*Math.sin(i*Math.PI*2/5),cy-R*(v-min)/(max-min)*Math.cos(i*Math.PI*2/5)];
 for(let j=1;j<=4;j++){const v=min+(max-min)*j/4;svg.append(svgNode('polygon',{points:skills.map((_,i)=>point(i,v).join(',')).join(' '),fill:'none',stroke:'#d4dfe7'}),svgNode('text',{x:cx+4,y:point(0,v)[1]+11,fill:'#637789'},pFmt(v)))}
 skills.forEach(([,label],i)=>{const [x,y]=point(i,max),a=Math.sin(i*Math.PI*2/5),c=Math.cos(i*Math.PI*2/5);svg.append(svgNode('line',{x1:cx,y1:cy,x2:x,y2:y,stroke:'#d4dfe7'}),svgNode('text',{x:x+15*a,y:y-15*c+4,'text-anchor':a>.2?'start':a<-.2?'end':'middle',fill:'#18344d'},label))});
 lines.forEach((line,i)=>{if(line.vs.every(v=>v!==null))svg.append(svgNode('polygon',{points:line.vs.map((v,i)=>point(i,v).join(',')).join(' '),fill:line.color,'fill-opacity':.05,stroke:line.color,'stroke-width':2,'stroke-dasharray':line.key==='fm'?'5 4':'none'}));
 line.vs.forEach((v,j)=>{if(v===null)return;const p=point(j,v),dot=svgNode('circle',{cx:p[0],cy:p[1],r:3.5,fill:line.color});dot.append(svgNode('title',{},line.name+' / '+skills[j][1]+': '+pFmt(v)));svg.append(dot)});
 const lx=35+(i%2)*350,ly=375+Math.floor(i/2)*24;svg.append(svgNode('rect',{x:lx,y:ly-9,width:12,height:10,fill:line.color}),svgNode('text',{x:lx+18,y:ly,fill:'#18344d'},line.name));
 });return svg;
}
function benchmarkGap(b){
 const w=850,h=metrics.length*65+92,left=220,right=80,svg=graphBase(w,h,tr('上位集団・パーセンタイルとの差（基準 − 対象平均）','Reference minus selected mean'));
 const vals=b.rows.flatMap(r=>[r.cGap,r.fGap,r.pGap]).filter(v=>v!==null),max=Math.max(10,Math.ceil(Math.max(0,...vals.map(Math.abs))/10)*10),x=v=>left+(v+max)/(2*max)*(w-left-right);
 for(let i=0;i<=4;i++){const v=-max+i*max/2;svg.append(svgNode('line',{x1:x(v),x2:x(v),y1:36,y2:h-50,stroke:v===0?'#8092a0':'#e1e8ed'}),svgNode('text',{x:x(v),y:h-31,'text-anchor':'middle'},pFmt(v)))}
 const colors=['#d17b39','#27877b','#527eaa'];
 b.rows.forEach((r,i)=>{const y=50+i*65;svg.append(svgNode('text',{x:left-10,y:y+15,'text-anchor':'end',fill:'#18344d'},r.label));[r.cGap,r.fGap,r.pGap].forEach((v,j)=>{if(v===null)return;const yy=y+j*17;svg.append(svgNode('rect',{x:Math.min(x(0),x(v)),y:yy,width:Math.max(1,Math.abs(x(v)-x(0))),height:12,fill:colors[j]}),svgNode('text',{x:x(v)+(v<0?-5:5),y:yy+10,'text-anchor':v<0?'end':'start',fill:'#18344d'},(v>0?'+':'')+pFmt(v)))})});
 [tr('対象上位','Selected top')+' '+b.p+'%',tr('学部上位','Faculty top')+' '+b.p+'%','P'+b.percentile].forEach((v,i)=>svg.append(svgNode('text',{x:20+i*265,y:h-8,fill:colors[i]},v)));return svg;
}
function bandQuartileChart(b){
 const w=790,h=360,left=70,right=170,top=42,bottom=65,svg=graphBase(w,h,tr('Overall四分位群別の技能平均','Skill means by Overall quartile'));
 const x=i=>left+i*(w-left-right)/3,y=v=>h-bottom-(v-b.scale.min)/(b.scale.max-b.scale.min)*(h-top-bottom);
 for(let i=0;i<=4;i++){const v=b.scale.min+i*(b.scale.max-b.scale.min)/4;svg.append(svgNode('line',{x1:left,x2:w-right,y1:y(v),y2:y(v),stroke:'#e1e8ed'}),svgNode('text',{x:left-8,y:y(v)+4,'text-anchor':'end'},pFmt(v)))}
 b.groups.forEach((g,i)=>{svg.append(svgNode('text',{x:x(i),y:h-bottom+20,'text-anchor':'middle'},'Q'+(i+1)),svgNode('text',{x:x(i),y:h-bottom+38,'text-anchor':'middle'},'n='+g.rows.length))});
 const colors=['#247b9e','#d17b39','#27877b','#8a64b0','#b05266'];
 skills.forEach(([k,label],j)=>{let prev=null;const c=colors[j];b.groups.forEach((g,i)=>{const v=g.stats.find(r=>r.k===k).mean;if(v===null){prev=null;return}const p=[x(i),y(v)];if(prev)svg.append(svgNode('line',{x1:prev[0],y1:prev[1],x2:p[0],y2:p[1],stroke:c,'stroke-width':2}));svg.append(svgNode('circle',{cx:p[0],cy:p[1],r:4,fill:c}));prev=p});svg.append(svgNode('text',{x:w-right+10,y:60+j*24,fill:c},label))});return svg;
}
function bandCorrSets(b){return [['selected',tr('対象全体','Selected total'),b.rs],['faculty',tr('学部全体','Faculty total'),b.ref],['selectedTop',tr('対象上位','Selected top')+' '+b.p+'%',b.ct.rows],['facultyTop',tr('学部上位','Faculty top')+' '+b.p+'%',b.ft.rows],...b.groups.map((g,i)=>['q'+(i+1),g.name,g.rows])]}
function renderBenchmark(a){
 const b=benchmarkContext(a),frac=t=>t.total?pFmt(100*t.rows.length/t.total)+'%':'—';
 $('benchSummary').textContent=b.name+' / '+tr('対象','Selected')+' n='+b.rs.length+' / '+tr('学部','Faculty')+' n='+b.ref.length+' / '+tr('対象上位','Selected top')+' n='+b.ct.rows.length+' ('+frac(b.ct)+', Overall ≥ '+pFmt(b.ct.cutoff)+') / '+tr('学部上位','Faculty top')+' n='+b.ft.rows.length+' ('+frac(b.ft)+', Overall ≥ '+pFmt(b.ft.cutoff)+') / '+tr('Overall欠損除外','Excluded missing Overall')+': '+b.excludedSelected+' / '+b.excludedReference;
 $('profileScaleNote').textContent=b.scale.out?tr('10〜90の範囲外の得点あり。軸を拡張しています。','Scores outside 10–90; axes expanded.'):tr('得点軸は原則10〜90。Fluency・Pronunciationの尺度は要確認。','Score axes normally 10–90; verify Fluency and Pronunciation scales.');
 $('benchRadar').replaceChildren(benchmarkRadar(b));$('benchGap').replaceChildren(benchmarkGap(b));$('benchQuartile').replaceChildren(bandQuartileChart(b));
 pTable('benchTable',['Skill',tr('対象平均','Selected mean'),'N',tr('学部平均','Faculty mean'),'N',tr('対象上位平均','Selected top mean'),'N',tr('学部上位平均','Faculty top mean'),'N','P'+b.percentile,'N',tr('対象上位−対象平均','Selected top − mean'),tr('学部上位−対象平均','Faculty top − mean'),tr('P値−対象平均','Percentile − mean')],b.rows.map(r=>[r.label,pFmt(r.cm),r.cn,pFmt(r.fm),r.fn,pFmt(r.ct),r.ctn,pFmt(r.ft),r.ftn,pFmt(r.pv),r.pn,pFmt(r.cGap),pFmt(r.fGap),pFmt(r.pGap)]));
 $('benchCutoffs').textContent='Q1 / Q2 / Q3: '+b.q.cuts.map(pFmt).join(' / ')+'　'+b.groups.map((g,i)=>'Q'+(i+1)+' n='+g.rows.length).join('　');
 pTable('benchQuartileTable',['Skill',...b.groups.flatMap((g,i)=>['Q'+(i+1)+' '+tr('平均','Mean'),'N'])],metrics.map(([k,label],i)=>[label,...b.groups.flatMap(g=>[pFmt(g.stats[i].mean),g.stats[i].n])]));
 const sets=bandCorrSets(b);options($('benchCorrGroup'),sets.map(([k,label,rs])=>[k,label+' (n='+rs.length+')']),false);
 const records=sets.find(x=>x[0]===$('benchCorrGroup').value)?.[2]||[],corr=metrics.map(([k])=>metrics.map(([l])=>paired(records,k,l)));
 pTable('benchCorr',['Pearson r',...metrics.map(x=>x[1])],metrics.map(([,label],i)=>[label,...corr[i].map(p=>pFmt(p.r)+' (n='+p.n+')')]),(td,i,j)=>{if(j){const v=corr[i][j-1].r;pHeatColor(td,v===null?null:v*15,'diff')}});
 const k=$('benchCorrX').value,l=$('benchCorrY').value;
 pTable('benchCorrCompare',[tr('得点層','Band'),'Pearson r','N'],sets.map(([,name,rs])=>{const p=paired(rs,k,l);return [name,pFmt(p.r),p.n]}));
}
function appendBenchmarkExport(wb,a){
 const b=benchmarkContext(a),round=pRound;
 const rows=[['Selected',b.name],['Unit',b.unit],['Delivery',$('statDelivery').value||'All'],['Upper band %',b.p],['Selected eligible N',b.rs.length],['Faculty eligible N',b.ref.length],['Selected top N',b.ct.rows.length],['Faculty top N',b.ft.rows.length],['Selected cutoff',b.ct.cutoff??''],['Faculty cutoff',b.ft.cutoff??''],['Percentile',b.percentile],['Missing Overall excluded selected',b.excludedSelected],['Missing Overall excluded faculty',b.excludedReference],['Skill','Selected mean','N','Faculty mean','N','Selected top mean','N','Faculty top mean','N','Faculty percentile','N','Selected top − mean','Faculty top − mean','Percentile − mean'],...b.rows.map(r=>[r.label,round(r.cm),r.cn,round(r.fm),r.fn,round(r.ct),r.ctn,round(r.ft),r.ftn,round(r.pv),r.pn,round(r.cGap),round(r.fGap),round(r.pGap)])];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Score bands');
 const qr=[['Overall Q1','Overall Q2','Overall Q3'],b.q.cuts.map(round),['Band','Band N','Skill','Valid N','Mean','Sample SD']];b.groups.forEach((g,i)=>g.stats.forEach(r=>qr.push(['Q'+(i+1),g.rows.length,r.label,r.n,round(r.mean),round(r.sd)])));
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(qr),'Quartile profiles');
 const cr=[['Band','Band N','Skill X','Skill Y','Pearson r','Paired N']];bandCorrSets(b).forEach(([,name,rs])=>metrics.forEach(([k,x])=>metrics.forEach(([l,y])=>{const p=paired(rs,k,l);cr.push([name,rs.length,x,y,round(p.r),p.n])})));
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(cr),'Band correlations');
}
