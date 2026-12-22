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
 const w=850,h=270,left=210,right=105,span=w-left-right,svg=graphBase(w,h,tr('目標到達率','Target attainment')+' — '+c.level+' (GSE ≥ '+c.target+')');
 for(let j=0;j<=4;j++){const x=left+j*span/4;svg.append(svgNode('line',{x1:x,x2:x,y1:38,y2:226,stroke:'#e1e8ed'}),svgNode('text',{x,y:247,'text-anchor':'middle'},j*25+'%'))}
 c.stats.forEach((r,i)=>{const y=50+i*45;svg.append(svgNode('text',{x:left-10,y:y+17,'text-anchor':'end'},r.label));if(r.rate===null){svg.append(svgNode('text',{x:left+8,y:y+17},'—'));return}const bw=span*r.rate/100;svg.append(svgNode('rect',{x:left,y,width:span,height:27,fill:'#eed9d9',rx:2}),svgNode('rect',{x:left,y,width:bw,height:27,fill:'#087e78',rx:2}),svgNode('text',{x:left+span+8,y:y+18,fill:'#18344d'},pFmt(r.rate)+'%'),svgNode('text',{x:left+span+8,y:y+31,'font-size':10,fill:'#526779'},r.attained+'/'+r.n))});return svg;
}
function facultyGap(c){
 const w=850,h=270,left=210,right=85,span=w-left-right,max=Math.max(10,Math.ceil(Math.max(0,...c.stats.map(r=>Math.abs(r.gap??0)))/5)*5),x=v=>left+(v+max)/(2*max)*span,svg=graphBase(w,h,tr('教育目標との平均点差（平均 − 目標）','Mean score minus target')+' — '+c.level+' ('+c.target+')');
 for(let j=0;j<=4;j++){const v=-max+j*max/2;svg.append(svgNode('line',{x1:x(v),x2:x(v),y1:36,y2:226,stroke:v===0?'#65788b':'#e1e8ed','stroke-width':v===0?2:1}),svgNode('text',{x:x(v),y:247,'text-anchor':'middle'},(v>0?'+':'')+pFmt(v)))}
 c.stats.forEach((r,i)=>{const y=50+i*45,v=r.gap;svg.append(svgNode('text',{x:left-10,y:y+18,'text-anchor':'end'},r.label));if(v===null){svg.append(svgNode('text',{x:x(0)+8,y:y+18},'—'));return}svg.append(svgNode('rect',{x:Math.min(x(0),x(v)),y,width:Math.max(1,Math.abs(x(v)-x(0))),height:27,fill:v<0?'#b33442':'#087e78',rx:2}),svgNode('text',{x:x(v)+(v<0?-6:6),y:y+18,'text-anchor':v<0?'end':'start'},(v>0?'+':'')+pFmt(v)))});return svg;
}
function facultyHeaders(){return ['Metric','N',tr('欠損','Missing'),tr('範囲外','Out of range'),tr('平均','Mean'),tr('中央値','Median'),tr('標本SD','Sample SD'),tr('目標点','Target'),tr('平均−目標','Mean − target'),tr('到達N','Attained N'),tr('未達N','Below N'),tr('到達率 (%)','Attainment (%)')]}
function facultyRow(r,c,fmt){return [r.label,r.n,r.missing,r.invalid,fmt(r.mean),fmt(r.median),fmt(r.sd),c.target,fmt(r.gap),r.attained,r.below,fmt(r.rate)]}
function facultyClassGroups(c,grouping='class'){
 if(grouping!=='class'){const m=new Map();c.records.forEach(r=>add(m,cmLabel(r,grouping),r));return [...m].map(([name,rs])=>({id:JSON.stringify([grouping,name]),name,stats:facultyStats(rs,c.target),records:rs.length})).sort((a,b)=>cmCompare(a.name,b.name,grouping))}
 const m=new Map();c.records.filter(r=>s(r.cls)).forEach(r=>add(m,group(r),r));
 return [...m].map(([id,rs])=>({id,name:groupName(rs[0]),course:rs[0].course||'',cls:rs[0].cls,stats:facultyStats(rs,c.target),records:rs.length})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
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
function renderFacultyClasses(c){
 const grouping=$('facultyGrouping').value,groups=facultyClassGroups(c,grouping);options($('facultyClass'),groups.map(g=>[g.id,g.name]),true);
 $('facultyClass').options[0].textContent=tr('全グループ比較','Compare all groups');
 const selected=$('facultyClass').value,metric=$('facultyClassMetric').value;
 $('facultyClassMetric').disabled=!!selected;
 const rows=facultyClassRows(c,groups,selected,metric),label=metrics.find(([k])=>k===metric)[1];
 $('facultyClassSummary').textContent=tr('グループ数','Groups')+': '+groups.length+' / '+(grouping==='class'?tr('クラス不明（学部全体にのみ含む）','Unassigned records (faculty total only)'):tr('クラス不明（属性未設定に含む）','Unassigned records (included in unassigned attribute groups)'))+': '+c.records.filter(r=>!s(r.cls)).length;
 $('facultyClassChart').replaceChildren(facultyClassChart(rows,selected?tr('選択グループと学部全体：技能別CEFR','Selected group vs faculty: CEFR by metric'):tr('グループ別CEFR分布','CEFR distribution by group')+' — '+label));
 pTable('facultyClassTable',[tr('対象','Group'),'N',tr('欠損','Missing'),tr('範囲外','Out of range'),...facultyLevels.map(([name])=>name)],rows.map(r=>[r.rowLabel,r.n,r.missing,r.invalid,...r.counts.map(n=>n+' ('+(r.n?pFmt(100*n/r.n)+'%':'—')+')')]));
}
function appendFacultyClassExport(wb,c){
 const groups=facultyClassGroups(c),rows=[['Scope','All loaded classes; same attempt mode and Delivery as faculty analysis; class/instructor filters ignored'],['Attempt mode',c.mode],['Delivery',c.delivery||'All'],['Unassigned records (faculty total only)',c.records.filter(r=>!s(r.cls)).length],[],['Course','Class','Metric','Records','Valid N','Missing','Out of range',...facultyLevels.map(([n])=>n+' N'),...facultyLevels.map(([n])=>n+' %')],...groups.flatMap(g=>g.stats.map(r=>[g.course,g.cls,r.label,g.records,r.n,r.missing,r.invalid,...r.counts,...r.counts.map(n=>r.n?pRound(100*n/r.n):'')]))];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Class CEFR');
 for(const [g,sheet] of [['level','Level CEFR'],['major','Major CEFR'],['majorLevel','Major Level CEFR']]){const gs=facultyClassGroups(c,g),rr=[['Class master',cmState.active],['Attempt mode',c.mode],['Delivery',c.delivery||'All'],['Group','Metric','Records','Valid N','Missing','Out of range',...facultyLevels.map(([n])=>n+' N'),...facultyLevels.map(([n])=>n+' %')],...gs.flatMap(x=>x.stats.map(r=>[x.name,r.label,x.records,r.n,r.missing,r.invalid,...r.counts,...r.counts.map(n=>r.n?pRound(100*n/r.n):'')]))];XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rr),sheet)}
}

function renderFaculty(a){
 const c=facultyContext(a);$('facultySummary').textContent=tr('集計対象（学部全体の受験記録）','Faculty-wide attempt records')+': '+c.records.length+' / '+tr('目標','Target')+': '+c.level+' (GSE '+c.target+')';
 $('facultyDistribution').replaceChildren(facultyDistribution(c));$('facultyAttainment').replaceChildren(facultyAttainment(c));$('facultyGap').replaceChildren(facultyGap(c));
 pTable('facultyTable',facultyHeaders(),c.stats.map(r=>facultyRow(r,c,pFmt)));
 pTable('facultyCefrTable',['Metric','N',...facultyLevels.map(([name])=>name)],c.stats.map(r=>[r.label,r.n,...r.counts.map(n=>n+' ('+(r.n?pFmt(100*n/r.n)+'%':'—')+')')]));
 renderFacultyClasses(c);
}
function appendFacultyExport(wb,a){
 const c=facultyContext(a),rows=[['Scope','All loaded eligible records before class/instructor filters'],['Attempt mode',c.mode],['Delivery',c.delivery||'All'],['Target level (illustrative unless institution adopted)',c.level],['Target GSE',c.target],['Records',c.records.length],['CEFR mapping','GSE 10–90; lower boundaries inclusive; per-metric valid-score denominator'],...facultySources.map(url=>['Source',url]),[],facultyHeaders(),...c.stats.map(r=>facultyRow(r,c,pRound)),[],['Metric','Valid N',...facultyLevels.map(([n])=>n+' N'),...facultyLevels.map(([n])=>n+' %')],...c.stats.map(r=>[r.label,r.n,...r.counts,...r.counts.map(n=>r.n?pRound(100*n/r.n):'')])];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Faculty attainment');
 appendFacultyClassExport(wb,c);
}
