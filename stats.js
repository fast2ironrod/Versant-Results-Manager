/* Descriptive statistics: no external charting library. */
const metrics=[['overall','Overall'],['listening','Listening'],['manner','Manner of Speaking'],['speaking','Speaking'],['fluency','Fluency'],['pronunciation','Pronunciation']];
function quantile(sorted,p){if(!sorted.length)return null;const i=(sorted.length-1)*p,j=Math.floor(i);return sorted[j]+(sorted[Math.ceil(i)]-sorted[j])*(i-j)}
function describe(values){
 const a=values.filter(Number.isFinite).sort((a,b)=>a-b),n=a.length;
 if(!n)return {n:0,mean:null,sd:null,min:null,q1:null,median:null,q3:null,max:null,iqr:null,lo:null,hi:null,outliers:[]};
 const mean=a.reduce((x,y)=>x+y,0)/n,sd=n>1?Math.sqrt(a.reduce((x,y)=>x+(y-mean)**2,0)/(n-1)):null,q1=quantile(a,.25),median=quantile(a,.5),q3=quantile(a,.75),iqr=q3-q1,low=q1-1.5*iqr,high=q3+1.5*iqr,inside=a.filter(x=>x>=low&&x<=high);
 return {n,mean,sd,min:a[0],q1,median,q3,max:a[n-1],iqr,lo:inside[0],hi:inside.at(-1),outliers:a.filter(x=>x<low||x>high)};
}
function analysisRecords(d,mode){
 if(mode==='all'){
  const counts=new Map();d.allResults.forEach(r=>{if(r.tin)counts.set(r.tin,(counts.get(r.tin)||0)+1)});
  return d.allResults.filter(r=>r.tin&&counts.get(r.tin)===1&&completed(r.status));
 }
 if(mode==='matched')return d.students.flatMap(r=>r.attempts);
 return d.students.flatMap(r=>{
  const a=r.attempts;if(!a.length)return [];
  if(mode==='best'){
   const scored=a.filter(x=>score(x.overall)!==null);if(!scored.length)return [];
   const best=Math.max(...scored.map(x=>score(x.overall))),tied=scored.filter(x=>score(x.overall)===best);
   return tied.length===1?[tied[0]]:r.orderKnown?[tied.at(-1)]:[];
  }
  return r.orderKnown?[mode==='first'?a[0]:a.at(-1)]:[];
 });
}
// Shared grouping for all views; grouping does not change the faculty reference.
function analysisGroupName(r,g){return (cmLabel(r,g)??(g==='class'?groupName(r):g==='course'?r.course:g==='teacher'?r.teacher:g==='delivery'?r.delivery:tr('全体','Overall')))||tr('不明','Unknown')}
function analysisGroupId(r,g){return g==='class'?group(r):JSON.stringify([g,analysisGroupName(r,g)])}
function analysisBuckets(records,g){
 const m=new Map();for(const r of records)add(m,analysisGroupId(r,g),r);
 return [...m].map(([id,rs])=>({id,name:analysisGroupName(rs[0],g),rs})).sort((a,b)=>cmCompare(a.name,b.name,g,a.rs[0],b.rs[0]));
}
function analysisSets(a){
 const total={id:'',name:tr('選択対象全体','Selected total'),rs:a.records};
 const groups=a.grouping==='all'?[]:analysisBuckets(a.records,a.grouping);
 return groups.length===1?groups:[total,...groups];
}
function analysisDetail(a){
 const sets=analysisSets(a),el=$('statDetail');
 options(el,sets.map(g=>[g.id,g.name]),false);
 return sets.find(g=>g.id===el.value)||sets[0];
}
function analysisGroups(records,metric,grouping){
 const grouped=analysisBuckets(records,grouping);
 const stats=(name,rs)=>{const values=rs.map(r=>score(r[metric])).filter(x=>x!==null);return {name,total:rs.length,missing:rs.length-values.length,values,...describe(values)}};
 return {total:stats(tr('全体','Overall'),records),groups:grouped.map(g=>stats(g.name,g.rs))};
}
function statRows(result){
 const headings=[tr('グループ','Group'),'N',tr('欠損','Missing'),tr('平均','Mean'),tr('標準偏差（標本）','Sample SD'),tr('最小','Min'),'Q1',tr('中央値','Median'),'Q3',tr('最大','Max'),'IQR',tr('下ひげ','Lower whisker'),tr('上ひげ','Upper whisker'),tr('外れ値数','Outliers')];
 const round=v=>v==null?'':Math.round(v*10000)/10000;
 const rows=(result.groups.length===1?result.groups:[result.total,...result.groups]).map(r=>[r.name,r.n,r.missing,...[r.mean,r.sd,r.min,r.q1,r.median,r.q3,r.max,r.iqr,r.lo,r.hi].map(round),r.outliers.length]);
 return [headings,...rows];
}
function analysisSelection(){
 const mode=$('statMode').value,metric=$('statMetric').value,grouping=$('statGroup').value,g=$('filter').value,t=$('teacher').value,delivery=$('statDelivery').value;
 const records=analysisRecords(data,mode).filter(r=>(!g||group(r)===g)&&(!t||s(r.teacher).split(' / ').includes(t))&&(!delivery||s(r.delivery)===delivery)&&cmMatches(r));
 return {mode,metric,grouping,records,summary:analysisGroups(records,metric,grouping)};
}
function svgNode(tag,attrs={},txt){
 const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(txt!==undefined)e.textContent=txt;return e;
}
function graphBase(width,height,title){
 const svg=svgNode('svg',{xmlns:'http://www.w3.org/2000/svg',viewBox:'0 0 '+width+' '+height,width,height,role:'img','aria-label':title,style:'display:block;max-width:none;font:12px system-ui,sans-serif'});
 svg.append(svgNode('rect',{width,height,fill:'#fff'}),svgNode('text',{x:16,y:22,fill:'#18344d','font-size':15,'font-weight':600},title));return svg;
}
function drawBoxplot(summary,metric){
 const rows=summary.groups.filter(r=>r.n),title=metric+' — '+tr('箱ひげ図','Box plot'),w=820,H=Math.max(130,rows.length*39+76),svg=graphBase(w,H,title),left=235,right=45;
 if(!rows.length){svg.append(svgNode('text',{x:16,y:60},tr('有効な得点がありません','No valid scores')));return svg}
 const min=Math.min(...rows.map(r=>r.min)),max=Math.max(...rows.map(r=>r.max)),step=Math.max(10,Math.ceil((Math.max(90,max)-Math.min(10,min))/8/10)*10),a=Math.min(10,Math.floor(min/step)*step),b=Math.max(90,a+Math.ceil((Math.max(90,max)-a)/step)*step),x=v=>left+(v-a)/(b-a)*(w-left-right);
 const line=(x1,y1,x2,y2,stroke='#61768b',sw=1)=>svgNode('line',{x1,y1,x2,y2,stroke,'stroke-width':sw});
 for(let i=0;i<=Math.round((b-a)/step);i++){const v=a+i*step;svg.append(line(x(v),36,x(v),H-30,'#e3eaf0'),svgNode('text',{x:x(v),y:H-12,'text-anchor':'middle',fill:'#526779'},v))}
 rows.forEach((r,i)=>{
  const y=55+i*39,label=r.name+' (n='+r.n+')',text=svgNode('text',{x:left-10,y:y+4,'text-anchor':'end',fill:'#18344d'},label.length>30?label.slice(0,27)+'…':label);text.append(svgNode('title',{},label));svg.append(text);
  svg.append(line(x(r.lo),y,x(r.hi),y),line(x(r.lo),y-6,x(r.lo),y+6),line(x(r.hi),y-6,x(r.hi),y+6),svgNode('rect',{x:x(r.q1),y:y-10,width:Math.max(1,x(r.q3)-x(r.q1)),height:20,fill:'#cce2f3',stroke:'#175b8c'}),line(x(r.median),y-10,x(r.median),y+10,'#18344d',2),svgNode('path',{d:'M '+x(r.mean)+' '+(y-4)+' l 4 4 -4 4 -4 -4 Z',fill:'#bd641f'}));
  r.outliers.forEach(v=>svg.append(svgNode('circle',{cx:x(v),cy:y,r:3,fill:'#fff',stroke:'#175b8c'})));
 });return svg;
}
function drawHistogram(values,metric,width){
 const svg=graphBase(720,255,metric+' — '+tr('ヒストグラム','Histogram'));
 if(!values.length){svg.append(svgNode('text',{x:16,y:60},tr('有効な得点がありません','No valid scores')));return svg}
 const low=Math.min(10,...values),high=Math.max(90,...values),step=Math.max(width,Math.ceil((high-low)/80/width)*width),start=low===10?10:Math.floor(low/step)*step,n=Math.max(1,Math.ceil((high-start)/step)),bins=Array(n).fill(0);values.forEach(v=>bins[Math.min(n-1,Math.floor((v-start)/step))]++);
 const x=50,y=210,bw=640/n,max=Math.max(...bins),height=165;
 bins.forEach((v,i)=>{const h=v/max*height;const rect=svgNode('rect',{x:x+i*bw+1,y:y-h,width:Math.max(1,bw-2),height:h,fill:'#599ac4'});rect.append(svgNode('title',{},(start+i*step)+'–<'+(start+(i+1)*step)+(i===n-1?' (inclusive)':'')+': '+v));svg.append(rect);if(n<=18||i%Math.ceil(n/12)===0)svg.append(svgNode('text',{x:x+i*bw,y:y+17,'text-anchor':'start',fill:'#526779'},start+i*step))});
 svg.append(svgNode('line',{x1:x,y1:y,x2:690,y2:y,stroke:'#61768b'}),svgNode('text',{x:42,y:y-height+4,'text-anchor':'end'},max),svgNode('text',{x:42,y:y+4,'text-anchor':'end'},'0'));return svg;
}
function renderAnalysis(){
 if(!data?.hasResults)return;
 if($('analysisSection').value==='history'){historyRender();return}
 const deliveries=[...new Set(data.allResults.map(r=>s(r.delivery)).filter(Boolean))].sort();options($('statDelivery'),deliveries.map(x=>[x,x]),true);
 const a=analysisSelection(),label=metrics.find(([k])=>k===a.metric)[1];
 cmRenderCoverage(a);const detail=analysisDetail(a);
 const fmt=x=>x===null?'—':Number(x.toFixed(2)).toString();
 $('statSummary').textContent=tr('有効得点','Valid scores')+': '+a.summary.total.n+' / '+a.summary.total.total+'　'+tr('平均','Mean')+': '+fmt(a.summary.total.mean)+'　'+tr('中央値','Median')+': '+fmt(a.summary.total.median)+'　'+tr('標準偏差','SD')+': '+fmt(a.summary.total.sd);
 $('statBox').replaceChildren(drawBoxplot(a.summary,label));$('statHist').replaceChildren(drawHistogram(detail.rs.map(r=>score(r[a.metric])).filter(x=>x!==null),label+' / '+detail.name,Number($('statBin').value)));
 const table=$('statTable');table.replaceChildren();const [header,...rows]=statRows(a.summary);const head=table.createTHead().insertRow();header.forEach(v=>{const th=document.createElement('th');th.textContent=v;head.append(th)});const body=table.createTBody();rows.forEach(row=>{const r=body.insertRow();row.forEach(v=>{r.insertCell().textContent=v})});
 const cefr=new Map();a.records.forEach(r=>{const v=s(r.cefr)||tr('欠損','Missing');cefr.set(v,(cefr.get(v)||0)+1)});$('statCEFR').textContent=[...cefr].sort((x,y)=>x[0].localeCompare(y[0])).map(([k,n])=>k+': '+n+' ('+(100*n/a.records.length).toFixed(1)+'%)').join('　')||'—';
 if($('analysisSection').value==='faculty'){renderFaculty(a);$('profileScaleNote').textContent='';}else if($('analysisSection').value==='inference'){renderInference(a);$('profileScaleNote').textContent='';}else if($('analysisSection').value==='benchmark'){renderBenchmark(a);}else if($('analysisSection').value!=='distribution')renderProfiles(a);else {const scale=profileScale(a.records);$('profileScaleNote').textContent=scale.out?tr('10〜90の範囲外の得点が '+scale.out+' 件あります。元データの尺度を確認してください。','There are '+scale.out+' scores outside 10–90; verify source scales.'):tr('得点軸は原則10〜90。Fluency・Pronunciationの尺度は要確認。','Score axes normally 10–90; verify Fluency and Pronunciation scales.');}
}
function buildAnalysisWorkbook(a,redact=false){
 const wb=XLSX.utils.book_new(),label=metrics.find(([k])=>k===a.metric)[1];
 const meta=[[tr('項目','Metric'),label],[tr('集計対象','Unit'),$('statMode').selectedOptions[0].textContent],[tr('比較単位','Grouping'),$('statGroup').selectedOptions[0].textContent],[tr('クラス','Class'),$('filter').selectedOptions[0]?.textContent||''],[tr('担当教員','Teacher'),$('teacher').selectedOptions[0]?.textContent||''],['Delivery',$('statDelivery').selectedOptions[0]?.textContent||''],['Detail group',analysisDetail(a).name],['Class master',cmState.active],['Level filter',$('statLevel').value||'All'],['Major filter',$('statMajor').value||'All'],['Quartiles','Linear interpolation (inclusive)'],['SD','Sample (n-1)'],['Whiskers','1.5 × IQR']];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(meta),'Settings');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(statRows(a.summary)),'Statistics');
 const rows=[['Course','Class','Level','Major','Delivery','TIN','Overall CEFR',...metrics.map(([,label])=>label)],...a.records.map(r=>[r.course||'',r.cls||'',cmAttr(r,'level'),cmAttr(r,'major'),r.delivery||'',redact?'':r.tin||'',r.cefr||'',...metrics.map(([k])=>score(r[k])??'')])];XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Analysis data');
 appendProfileExport(wb,a);
 appendBenchmarkExport(wb,a);
 appendInferenceExport(wb,a);
 appendFacultyExport(wb,a);
 return wb;
}
function exportAnalysis(){XLSX.writeFile(buildAnalysisWorkbook(analysisSelection()),'Versant_Statistics.xlsx')}
function exportChart(which){const svg=$(which).querySelector('svg');if(svg)saveBlob(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}),'Versant_'+which+'.svg')}
