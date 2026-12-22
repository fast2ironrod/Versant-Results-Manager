/* Anonymous benchmark profiles, using the same attempt and Delivery rules. */
function benchmarkTop(records){
 const eligible=records.filter(r=>s(r.id)&&score(r.overall)!==null);
 if(!eligible.length)return [];
 const max=Math.max(...eligible.map(r=>score(r.overall)));
 return eligible.filter(r=>score(r.overall)===max).sort((a,b)=>s(a.tin).localeCompare(s(b.tin),undefined,{numeric:true}));
}
function benchmarkData(selected,reference,g,classIndex=0,facultyIndex=0){
 const classRows=selected.filter(r=>group(r)===g);
 const cTop=benchmarkTop(classRows),fTop=benchmarkTop(reference);
 const c=cTop[classIndex]||cTop[0],f=fTop[facultyIndex]||fTop[0];
 const avg=(rows,k)=>describe(rows.map(r=>score(r[k])).filter(v=>v!==null));
 const diff=(x,y)=>x===null||y===null?null:x-y;
 const rows=metrics.map(([k,label])=>{
  const cm=avg(classRows,k),fm=avg(reference,k),ct=c?score(c[k]):null,ft=f?score(f[k]):null;
  return {k,label,cm:cm.mean,cn:cm.n,fm:fm.mean,fn:fm.n,ct,ft,cGap:diff(ct,cm.mean),fGap:diff(ft,cm.mean),topGap:diff(ft,ct)};
 });
 return {rows,classRows,reference,cTop,fTop,c,f};
}
function benchmarkContext(a){
 // Class filter and instructor filter apply to the selected class; faculty reference ignores both.
 // Faculty means use all selected-mode records, but highest-person references require an identified student.
 const delivery=$('statDelivery').value;
 const reference=analysisRecords(data,a.mode).filter(r=>!delivery||s(r.delivery)===delivery);
 const groups=[...new Map(a.records.filter(r=>s(r.cls)).map(r=>[group(r),groupName(r)])).entries()].sort((a,b)=>a[1].localeCompare(b[1],undefined,{numeric:true}));
 options($('benchClass'),groups,false);
 const g=$('benchClass').value;
 const first=benchmarkData(a.records,reference,g);
 const choices=rs=>rs.map((r,i)=>[String(i),tr('同点候補 ','Tied candidate ')+(i+1)+' / Overall '+pFmt(score(r.overall))]);
 options($('benchClassTop'),choices(first.cTop),false);options($('benchFacultyTop'),choices(first.fTop),false);
 return {...benchmarkData(a.records,reference,g,Number($('benchClassTop').value),Number($('benchFacultyTop').value)),g,name:groups.find(x=>x[0]===g)?.[1]||tr('対象クラスなし','No class'),hasClass:groups.length>0};
}
function benchmarkSeries(b){
 const srs=[['cm',tr('クラス平均','Class mean'),'#527eaa'],['fm',tr('学部平均','Faculty mean'),'#84949d'],['ct',tr('クラス最高得点取得者','Class top scorer'),'#d17b39'],['ft',tr('学部最高得点取得者','Faculty top scorer'),'#27877b']];
 return srs.map(([key,name,color])=>({key,name,color,stats:b.rows.filter(r=>r.k!=='overall').map(r=>({mean:r[key],n:key==='cm'?r.cn:key==='fm'?r.fn:r[key]===null?0:1}))}));
}
function benchmarkRadar(b){
 const lines=benchmarkSeries(b).filter(x=>x.stats.some(r=>r.mean!==null)),scale=profileScale([...b.classRows,...b.reference]);
 const w=750,h=420,cx=375,cy=205,R=135,svg=graphBase(w,h,tr('最高得点取得者との技能プロフィール比較','Top scorer skill profiles'));
 const point=(i,v)=>[cx+R*(v-scale.min)/(scale.max-scale.min)*Math.sin(i*Math.PI*2/5),cy-R*(v-scale.min)/(scale.max-scale.min)*Math.cos(i*Math.PI*2/5)];
 for(let j=1;j<=4;j++){const v=scale.min+(scale.max-scale.min)*j/4;svg.append(svgNode('polygon',{points:skills.map((_,i)=>point(i,v).join(',')).join(' '),fill:'none',stroke:'#d4dfe7'}),svgNode('text',{x:cx+4,y:point(0,v)[1]+11,fill:'#637789'},pFmt(v)))}
 skills.forEach(([,label],i)=>{const [x,y]=point(i,scale.max),a=Math.sin(i*Math.PI*2/5),c=Math.cos(i*Math.PI*2/5);svg.append(svgNode('line',{x1:cx,y1:cy,x2:x,y2:y,stroke:'#d4dfe7'}),svgNode('text',{x:x+15*a,y:y-15*c+4,'text-anchor':a>.2?'start':a<-.2?'end':'middle',fill:'#18344d'},label))});
 lines.forEach((line,i)=>{const v=line.stats.map(x=>x.mean);if(v.every(x=>x!==null))svg.append(svgNode('polygon',{points:v.map((x,i)=>point(i,x).join(',')).join(' '),fill:line.color,'fill-opacity':.05,stroke:line.color,'stroke-width':2,'stroke-dasharray':line.key==='fm'?'5 4':'none'}));
 v.forEach((x,i)=>{if(x===null)return;const p=point(i,x),dot=svgNode('circle',{cx:p[0],cy:p[1],r:3.5,fill:line.color});dot.append(svgNode('title',{},line.name+' / '+skills[i][1]+': '+pFmt(x)));svg.append(dot)});
 const lx=40+(i%2)*350,ly=375+Math.floor(i/2)*22;svg.append(svgNode('rect',{x:lx,y:ly-9,width:12,height:10,fill:line.color}),svgNode('text',{x:lx+18,y:ly,fill:'#18344d'},line.name));
 });return svg;
}
function benchmarkGap(b){
 const w=810,h=metrics.length*52+80,left=220,right=75,svg=graphBase(w,h,tr('最高得点取得者との差（最高得点取得者 − クラス平均）','Gap to top scorer (top minus class mean)'));
 const vals=b.rows.flatMap(r=>[r.cGap,r.fGap]).filter(v=>v!==null),max=Math.max(10,Math.ceil(Math.max(0,...vals.map(Math.abs))/10)*10),x=v=>left+(v+max)/(2*max)*(w-left-right);
 for(let i=0;i<=4;i++){const v=-max+i*max/2;svg.append(svgNode('line',{x1:x(v),x2:x(v),y1:38,y2:h-38,stroke:v===0?'#8092a0':'#e1e8ed'}),svgNode('text',{x:x(v),y:h-21,'text-anchor':'middle'},pFmt(v)))}
 b.rows.forEach((r,i)=>{const y=52+i*52;svg.append(svgNode('text',{x:left-10,y:y+6,'text-anchor':'end',fill:'#18344d'},r.label));[r.cGap,r.fGap].forEach((v,j)=>{if(v===null)return;const yy=y-8+j*18;svg.append(svgNode('rect',{x:Math.min(x(0),x(v)),y:yy,width:Math.max(1,Math.abs(x(v)-x(0))),height:13,fill:j?'#27877b':'#d17b39'}),svgNode('text',{x:x(v)+(v<0?-5:5),y:yy+11,'text-anchor':v<0?'end':'start',fill:'#18344d'},(v>0?'+':'')+pFmt(v)))})});
 svg.append(svgNode('text',{x:15,y:h-7,fill:'#d17b39'},tr('橙：クラス最高得点取得者','Orange: class top')),svgNode('text',{x:225,y:h-7,fill:'#27877b'},tr('青緑：学部最高得点取得者','Teal: faculty top')));return svg;
}
function renderBenchmark(a){
 const b=benchmarkContext(a);
 $('benchSummary').textContent=b.hasClass?b.name+' / '+tr('クラス最高Overall','Class top Overall')+': '+pFmt(b.c?score(b.c.overall):null)+' (n='+b.cTop.length+') / '+tr('学部最高Overall','Faculty top Overall')+': '+pFmt(b.f?score(b.f.overall):null)+' (n='+b.fTop.length+')':tr('比較可能なクラスがありません。','No eligible classes.');
 $('benchRadar').replaceChildren(benchmarkRadar(b));$('benchGap').replaceChildren(benchmarkGap(b));
 pTable('benchTable',['Skill',tr('クラス平均','Class mean'),'N',tr('学部平均','Faculty mean'),'N',tr('クラス最高得点取得者','Class top'),tr('学部最高得点取得者','Faculty top'),tr('クラス最高得点取得者−平均','Class top − mean'),tr('学部最高得点取得者−クラス平均','Faculty top − class mean'),tr('学部最高得点取得者−クラス最高得点取得者','Faculty top − class top')],b.rows.map(r=>[r.label,pFmt(r.cm),r.cn,pFmt(r.fm),r.fn,pFmt(r.ct),pFmt(r.ft),pFmt(r.cGap),pFmt(r.fGap),pFmt(r.topGap)]));
}
function appendBenchmarkExport(wb,a){
 const b=benchmarkContext(a);if(!b.hasClass)return;
 const rows=[['Class',b.name],['Unit',a.mode],['Delivery',$('statDelivery').value||'All'],['Class top ties',b.cTop.length],['Faculty top ties',b.fTop.length],['Class candidate',b.c?b.cTop.indexOf(b.c)+1:''],['Faculty candidate',b.f?b.fTop.indexOf(b.f)+1:''],['Skill','Class mean','N','Faculty mean','N','Class top','Faculty top','Class top − class mean','Faculty top − class mean','Faculty top − class top'],...b.rows.map(r=>[r.label,pRound(r.cm),r.cn,pRound(r.fm),r.fn,pRound(r.ct),pRound(r.ft),pRound(r.cGap),pRound(r.fGap),pRound(r.topGap)])];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Top benchmarks');
}
