/* Faculty attainment: only GSE scores reported with CEFR in the official ESLT score report. */
const facultyLevels=[['Pre-A1',10],['A1',22],['A2',30],['A2+',36],['B1',43],['B1+',51],['B2',59],['B2+',67],['C1',76],['C2',85]];
const facultyMetrics=['overall','listening','speaking','manner'];
const facultyColors=['#a72536','#d05c42','#e8a45a','#f2c879','#e5de8c','#a5cda2','#57ad9a','#298b9a','#256999','#234775'];
const facultySources=['https://www.pearson.com/content/dam/one-dot-com/one-dot-com/pearson-languages/en-gb/pdfs/versant-resources/versant-by-pearson-english-speaking-and-listening-score-report.pdf','https://www.pearson.com/content/dam/one-dot-com/one-dot-com/pearson-languages/en-gb/pdfs/versant-resources/validation-report-versant-by-pearson-english-speaking-and-listening-test.pdf','https://www.pearson.com/content/dam/one-dot-com/one-dot-com/pearson-languages/en-gb/pdfs/gse/gse-resources/alignment-of-ccrs-to-the-gse-2025.pdf'];
function facultyLevel(v){if(!Number.isFinite(v)||v<10||v>90)return -1;for(let i=facultyLevels.length-1;i>=0;i--)if(v>=facultyLevels[i][1])return i;return -1}
function facultyStats(records,target){
 return facultyMetrics.map(k=>{
 const label=metrics.find(([id])=>id===k)[1],values=records.map(r=>score(r[k])),valid=values.filter(v=>v!==null&&facultyLevel(v)>=0),d=describe(valid),counts=facultyLevels.map(()=>0);
 valid.forEach(v=>counts[facultyLevel(v)]++);
 const attained=valid.filter(v=>v>=target).length;
 return {k,label,...d,missing:values.filter(v=>v===null).length,invalid:values.filter(v=>v!==null&&facultyLevel(v)<0).length,counts,attained,below:d.n-attained,rate:d.n?100*attained/d.n:null,gap:d.mean===null?null:d.mean-target};
 });
}
function facultyContext(a){
 const delivery=$('statDelivery').value,records=analysisRecords(data,a.mode).filter(r=>!delivery||s(r.delivery)===delivery);
 const level=facultyLevels.find(([k])=>k===$('facultyGoal').value)||facultyLevels[4],target=level[1];
 return {level:level[0],target,mode:a.mode,delivery,records,stats:facultyStats(records,target)};
}
function facultyDistribution(c){
 const w=900,h=340,left=210,right=35,span=w-left-right,svg=graphBase(w,h,tr('技能別CEFR分布（GSEから換算）','CEFR distribution by metric (mapped from GSE)'));
 for(let j=0;j<=4;j++){const x=left+j*span/4;svg.append(svgNode('line',{x1:x,x2:x,y1:38,y2:224,stroke:'#dce4eb'}),svgNode('text',{x,y:242,'text-anchor':'middle',fill:'#526779'},j*25+'%'))}
 c.stats.forEach((r,i)=>{const y=50+i*45;svg.append(svgNode('text',{x:left-12,y:y+17,'text-anchor':'end',fill:'#18344d'},r.label+' (n='+r.n+')'));if(!r.n){svg.append(svgNode('text',{x:left+10,y:y+17,fill:'#526779'},'—'));return}let x=left;
 r.counts.forEach((n,j)=>{if(!n)return;const pct=n/r.n*100,bw=span*n/r.n,rect=svgNode('rect',{x,y,width:bw,height:28,fill:facultyColors[j],stroke:'#fff','stroke-width':.5});rect.append(svgNode('title',{},facultyLevels[j][0]+': '+n+' ('+pFmt(pct)+'%)'));svg.append(rect);if(bw>=38)svg.append(svgNode('text',{x:x+bw/2,y:y+18,'text-anchor':'middle','font-size':11,fill:[0,1,6,7,8,9].includes(j)?'#fff':'#192c38'},pct.toFixed(1)+'%'));x+=bw});
 });
 facultyLevels.forEach(([label],i)=>{const x=32+(i%5)*172,y=275+Math.floor(i/5)*26;svg.append(svgNode('rect',{x,y:y-12,width:17,height:13,fill:facultyColors[i]}),svgNode('text',{x:x+24,y,fill:'#18344d'},label))});return svg;
}
function facultyAttainment(c){
 const w=850,h=270,left=210,right=105,span=w-left-right,svg=graphBase(w,h,tr('目標到達率','Target attainment')+' — '+(c.detailName?c.detailName+' / ':'')+c.level+' (GSE ≥ '+c.target+')');
 for(let j=0;j<=4;j++){const x=left+j*span/4;svg.append(svgNode('line',{x1:x,x2:x,y1:38,y2:226,stroke:'#e1e8ed'}),svgNode('text',{x,y:247,'text-anchor':'middle'},j*25+'%'))}
 c.stats.forEach((r,i)=>{const y=50+i*45;svg.append(svgNode('text',{x:left-10,y:y+17,'text-anchor':'end'},r.label));if(r.rate===null){svg.append(svgNode('text',{x:left+8,y:y+17},'—'));return}const bw=span*r.rate/100;svg.append(svgNode('rect',{x:left,y,width:span,height:27,fill:'#eed9d9',rx:2}),svgNode('rect',{x:left,y,width:bw,height:27,fill:'#087e78',rx:2}),svgNode('text',{x:left+span+8,y:y+18,fill:'#18344d'},pFmt(r.rate)+'%'),svgNode('text',{x:left+span+8,y:y+31,'font-size':10,fill:'#526779'},r.attained+'/'+r.n))});return svg;
}
function facultyGap(c){
 const w=850,h=270,left=210,right=85,span=w-left-right,max=Math.max(10,Math.ceil(Math.max(0,...c.stats.map(r=>Math.abs(r.gap??0)))/5)*5),x=v=>left+(v+max)/(2*max)*span,svg=graphBase(w,h,tr('教育目標との平均点差（平均 − 目標）','Mean score minus target')+' — '+(c.detailName?c.detailName+' / ':'')+c.level+' ('+c.target+')');
 for(let j=0;j<=4;j++){const v=-max+j*max/2;svg.append(svgNode('line',{x1:x(v),x2:x(v),y1:36,y2:226,stroke:v===0?'#65788b':'#e1e8ed','stroke-width':v===0?2:1}),svgNode('text',{x:x(v),y:247,'text-anchor':'middle'},(v>0?'+':'')+pFmt(v)))}
 c.stats.forEach((r,i)=>{const y=50+i*45,v=r.gap;svg.append(svgNode('text',{x:left-10,y:y+18,'text-anchor':'end'},r.label));if(v===null){svg.append(svgNode('text',{x:x(0)+8,y:y+18},'—'));return}svg.append(svgNode('rect',{x:Math.min(x(0),x(v)),y,width:Math.max(1,Math.abs(x(v)-x(0))),height:27,fill:v<0?'#b33442':'#087e78',rx:2}),svgNode('text',{x:x(v)+(v<0?-6:6),y:y+18,'text-anchor':v<0?'end':'start'},(v>0?'+':'')+pFmt(v)))});return svg;
}
function facultyHeaders(){return ['Metric','N',tr('欠損','Missing'),tr('範囲外','Out of range'),tr('平均','Mean'),tr('中央値','Median'),tr('標本SD','Sample SD'),tr('目標点','Target'),tr('平均−目標','Mean − target'),tr('到達N','Attained N'),tr('未達N','Below N'),tr('到達率 (%)','Attainment (%)')]}
function facultyRow(r,c,fmt){return [r.label,r.n,r.missing,r.invalid,fmt(r.mean),fmt(r.median),fmt(r.sd),c.target,fmt(r.gap),r.attained,r.below,fmt(r.rate)]}
function facultyClassGroups(c,grouping='class'){
 return analysisBuckets(c.records,grouping).map(g=>({...g,stats:facultyStats(g.rs,c.target),records:g.rs.length}));
}
function facultyClassRows(c,groups,selected,metric){
 const base={name:tr('学部全体','Faculty total'),stats:c.stats};
 const cls=groups.find(g=>g.id===selected);
 if(cls)return facultyMetrics.flatMap(k=>[base,cls].map(g=>({...g.stats.find(r=>r.k===k),rowLabel:g.stats.find(r=>r.k===k).label+' / '+g.name})));
 return [base,...groups].map(g=>({...g.stats.find(r=>r.k===metric),rowLabel:g.name}));
}
function facultyClassChart(rows,title){
 const w=1100,left=350,right=35,span=w-left-right,bottom=48+rows.length*38,h=bottom+100,svg=graphBase(w,h,title);
 for(let j=0;j<=4;j++){const x=left+j*span/4;svg.append(svgNode('line',{x1:x,x2:x,y1:38,y2:bottom,stroke:'#dce4eb'}),svgNode('text',{x,y:bottom+16,'text-anchor':'middle',fill:'#526779'},j*25+'%'))}
 rows.forEach((r,i)=>{const y=46+i*38,full=r.rowLabel+' (n='+r.n+')',short=full.length>38?full.slice(0,37)+'…':full,lab=svgNode('text',{x:left-10,y:y+17,'text-anchor':'end',fill:'#18344d'},short);lab.append(svgNode('title',{},full));svg.append(lab);if(!r.n){svg.append(svgNode('text',{x:left+8,y:y+17,fill:'#526779'},'—'));return}let x=left;
 r.counts.forEach((n,j)=>{if(!n)return;const pct=n/r.n*100,bw=span*n/r.n,rect=svgNode('rect',{x,y,width:bw,height:26,fill:facultyColors[j],stroke:'#fff','stroke-width':.5});rect.append(svgNode('title',{},full+' / '+facultyLevels[j][0]+': '+n+' ('+pFmt(pct)+'%)'));svg.append(rect);if(bw>=42)svg.append(svgNode('text',{x:x+bw/2,y:y+17,'text-anchor':'middle','font-size':11,fill:[0,1,6,7,8,9].includes(j)?'#fff':'#192c38'},pct.toFixed(1)+'%'));x+=bw});
 });
 facultyLevels.forEach(([label],i)=>{const x=35+(i%5)*210,y=bottom+44+Math.floor(i/5)*26;svg.append(svgNode('rect',{x,y:y-12,width:17,height:13,fill:facultyColors[i]}),svgNode('text',{x:x+24,y,fill:'#18344d'},label))});return svg;
}
// Aligned CEFR bands: every row uses the same columns, colors and 0–100% scale.
function facultyAlignedData(rows){
 return rows.map(r=>({...r,bands:facultyLevels.map(([label],i)=>({label,n:r.counts[i]||0,pct:r.n?100*(r.counts[i]||0)/r.n:null,color:facultyColors[i]}))}));
}
function facultyAlignedChart(rows,title){
 const data=facultyAlignedData(rows),left=245,cell=112,right=16,top=78,rowH=57,w=left+cell*facultyLevels.length+right,h=top+rowH*data.length+35,svg=graphBase(w,h,title);
 svg.append(svgNode('text',{x:16,y:44,fill:'#526779','font-size':11},tr('各セルのバーは共通の0–100%尺度。上段＝割合、下段＝件数。','Every cell uses a shared 0–100% bar scale. Percentage above, count below.')));
 svg.append(svgNode('text',{x:16,y:67,fill:'#18344d','font-weight':600},tr('比較対象（有効N）','Group (valid N)')));
 facultyLevels.forEach(([label],j)=>{
  const x=left+j*cell;
  svg.append(svgNode('rect',{x:x+5,y:49,width:cell-10,height:4,rx:2,fill:facultyColors[j]}),svgNode('text',{x:x+cell/2,y:67,'text-anchor':'middle',fill:'#18344d','font-size':13,'font-weight':650},label),svgNode('line',{x1:x,x2:x,y1:top-4,y2:top+rowH*data.length,stroke:'#e2e8ee'}));
 });
 data.forEach((r,i)=>{
  const y=top+i*rowH,full=String(r.rowLabel),short=full.length>27?full.slice(0,26)+'…':full;
  if(i%2===0)svg.append(svgNode('rect',{x:0,y,width:w,height:rowH,fill:'#f6f9fb'}));
  const label=svgNode('text',{x:16,y:y+21,fill:'#18344d','font-weight':i===0?700:550,'font-size':12},short);
  label.append(svgNode('title',{},full));svg.append(label,svgNode('text',{x:16,y:y+39,fill:'#526779','font-size':11},'N = '+r.n));
  r.bands.forEach((b,j)=>{
   const x=left+j*cell,barX=x+8,barW=cell-16,group=svgNode('g',{'aria-label':full+' / '+b.label+': '+(b.pct===null?tr('データなし','No valid data'):b.n+' ('+pFmt(b.pct)+'%)')});
   group.append(svgNode('title',{},full+' / '+b.label+' — '+(b.pct===null?tr('有効得点なし','No valid scores'):b.n+' / '+r.n+' ('+pFmt(b.pct)+'%)')));
   if(b.pct===null){group.append(svgNode('text',{x:x+cell/2,y:y+26,'text-anchor':'middle',fill:'#8796a3'},'—'))}
   else{
    group.append(svgNode('text',{x:x+cell/2,y:y+17,'text-anchor':'middle','font-size':14,'font-weight':b.n?700:400,fill:b.n?'#18344d':'#8796a3'},b.pct.toFixed(1)+'%'),svgNode('rect',{x:barX,y:y+23,width:barW,height:8,rx:3,fill:'#e3eaf0'}));
    if(b.n)group.append(svgNode('rect',{x:barX,y:y+23,width:barW*b.pct/100,height:8,rx:3,fill:b.color}));
    group.append(svgNode('text',{x:x+cell/2,y:y+45,'text-anchor':'middle','font-size':10,fill:'#526779'},String(b.n)));
   }
   svg.append(group);
  });
  svg.append(svgNode('line',{x1:0,x2:w,y1:y+rowH,y2:y+rowH,stroke:'#dfe6ed'}));
 });
 svg.append(svgNode('text',{x:16,y:h-13,'font-size':11,fill:'#526779'},tr('0%は該当者なし、—は有効得点なし。欠損・範囲外は分母から除外。','0% = no records in band; — = no valid scores. Missing and out-of-range scores excluded.')));
 return svg;
}
function renderFacultyClasses(c,a){
 const groups=a.grouping==='all'?[]:facultyClassGroups({...c,records:a.records},a.grouping),detail=analysisDetail(a),selected=detail.id,metric=$('facultyClassMetric').value;
 $('facultyClassMetric').disabled=!!selected;
 const rows=facultyClassRows(c,groups,selected,metric),label=metrics.find(([k])=>k===metric)[1];
 $('facultyClassSummary').textContent=tr('比較グループ数','Groups')+': '+groups.length+' / '+detail.name;
 const title=selected?tr('選択グループと学部全体：技能別CEFR','Selected group vs faculty: CEFR by metric'):tr('グループ別CEFR分布','CEFR distribution by group')+' — '+label;
 const aligned=$('facultyClassView').value==='aligned';
 $('facultyClassChart').replaceChildren(aligned?facultyAlignedChart(rows,title):facultyClassChart(rows,title));
 pTable('facultyClassTable',[tr('対象','Group'),'N',tr('欠損','Missing'),tr('範囲外','Out of range'),...facultyLevels.map(([name])=>name)],rows.map(r=>[r.rowLabel,r.n,r.missing,r.invalid,...r.counts.map(n=>n+' ('+(r.n?pFmt(100*n/r.n)+'%':'—')+')')]));
}
function appendFacultyClassExport(wb,c,a){
 const groups=analysisSets(a),rows=[['Grouping',a.grouping],['Attempt mode',c.mode],['Delivery',c.delivery||'All'],['Group','Metric','Records','Valid N','Missing','Out of range',...facultyLevels.map(([n])=>n+' N'),...facultyLevels.map(([n])=>n+' %'),'Mean','Median','Sample SD','Mean − target','Attained N','Below N','Attainment %'],...groups.flatMap(g=>facultyStats(g.rs,c.target).map(r=>[g.name,r.label,g.rs.length,r.n,r.missing,r.invalid,...r.counts,...r.counts.map(n=>r.n?pRound(100*n/r.n):''),pRound(r.mean),pRound(r.median),pRound(r.sd),pRound(r.gap),r.attained,r.below,pRound(r.rate)]))];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Group CEFR');
}
function renderFaculty(a){
 const c=facultyContext(a),detail=analysisDetail(a),targetContext={...c,detailName:detail.name,records:detail.rs,stats:facultyStats(detail.rs,c.target)};$('facultySummary').textContent=tr('集計対象（学部全体の受験記録）','Faculty-wide attempt records')+': '+c.records.length+' / '+tr('目標','Target')+': '+c.level+' (GSE '+c.target+')';
 $('facultyDistribution').replaceChildren(facultyDistribution(c));$('facultyAttainment').replaceChildren(facultyAttainment(targetContext));$('facultyGap').replaceChildren(facultyGap(targetContext));
 pTable('facultyTable',[tr('グループ','Group'),...facultyHeaders()],analysisSets(a).flatMap(g=>facultyStats(g.rs,c.target).map(r=>[g.name,...facultyRow(r,c,pFmt)])));
 pTable('facultyCefrTable',['Metric','N',...facultyLevels.map(([name])=>name)],c.stats.map(r=>[r.label,r.n,...r.counts.map(n=>n+' ('+(r.n?pFmt(100*n/r.n)+'%':'—')+')')]));
 renderFacultyClasses(c,a);
}
function appendFacultyExport(wb,a){
 const c=facultyContext(a),rows=[['Scope','All loaded eligible records before class/instructor filters'],['Attempt mode',c.mode],['Delivery',c.delivery||'All'],['Target level (illustrative unless institution adopted)',c.level],['Target GSE',c.target],['Records',c.records.length],['CEFR mapping','GSE 10–90; lower boundaries inclusive; per-metric valid-score denominator'],...facultySources.map(url=>['Source',url]),[],facultyHeaders(),...c.stats.map(r=>facultyRow(r,c,pRound)),[],['Metric','Valid N',...facultyLevels.map(([n])=>n+' N'),...facultyLevels.map(([n])=>n+' %')],...c.stats.map(r=>[r.label,r.n,...r.counts,...r.counts.map(n=>r.n?pRound(100*n/r.n):'')])];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Faculty attainment');
 appendFacultyClassExport(wb,c,a);
}
