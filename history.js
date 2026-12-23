/* Two-period comparison. All score data remain in memory. */
let historyPast=null,historyGeneration=0;
function historyRecords(d,mode){
 const counts=new Map();for(const r of d.students)if(key(r.id))counts.set(key(r.id),(counts.get(key(r.id))||0)+1);
 const eligible=analysisRecords(d,mode).filter(r=>key(r.id)&&counts.get(key(r.id))===1);
 return {rows:eligible,excluded:d.students.length-eligible.length,duplicateIds:[...counts.values()].filter(n=>n>1).length};
}
function historyPairs(past,now){
 const map=new Map(past.map(r=>[key(r.id),r]));
 return now.filter(r=>map.has(key(r.id))).map(r=>({past:map.get(key(r.id)),now:r}));
}
function historyGroup(r,g,master){
 const meta=master.get(group(r))||{};
 if(g==='major')return meta.major||tr('未設定','Unassigned');
 if(g==='level')return meta.level||tr('未設定','Unassigned');
 if(g==='majorLevel')return (meta.major||tr('未設定','Unassigned'))+' / '+(meta.level||tr('未設定','Unassigned'));
 return g==='class'?groupName(r):tr('全体','Overall');
}
function historyCompute(past,now,type,g,pm,nm){
 const pairs=historyPairs(past,now),groups=new Map(),ensure=name=>{if(!groups.has(name))groups.set(name,{name,past:[],now:[],pairs:[]});return groups.get(name)};
 if(type==='paired'){for(const p of pairs){const x=ensure(historyGroup(p.now,g,nm));x.pairs.push(p)}}
 else{for(const r of past)ensure(historyGroup(r,g,pm)).past.push(r);for(const r of now)ensure(historyGroup(r,g,nm)).now.push(r)}
 const rows=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})).flatMap(g=>metrics.map(([k,label])=>{
  const pp=g.pairs.filter(p=>score(p.past[k])!==null&&score(p.now[k])!==null);
  const a=describe(type==='paired'?pp.map(p=>score(p.past[k])):g.past.map(r=>score(r[k])).filter(v=>v!==null));
  const b=describe(type==='paired'?pp.map(p=>score(p.now[k])):g.now.map(r=>score(r[k])).filter(v=>v!==null));
  const delta=a.n&&b.n?b.mean-a.mean:null,diff=describe(pp.map(p=>score(p.now[k])-score(p.past[k])));
  let p=null,lo=null,hi=null,dz=null;
  if(type==='paired'&&diff.n>1&&diff.sd>0){const se=diff.sd/Math.sqrt(diff.n),margin=iCritical(diff.n-1)*se;p=iTP(diff.mean/se,diff.n-1);lo=diff.mean-margin;hi=diff.mean+margin;dz=diff.mean/diff.sd}
  return {group:g.name,k,label,nPast:a.n,nNow:b.n,meanPast:a.mean,meanNow:b.mean,sdPast:a.sd,sdNow:b.sd,delta,p,adj:null,lo,hi,dz,up:pp.filter(p=>score(p.now[k])>score(p.past[k])).length,same:pp.filter(p=>score(p.now[k])===score(p.past[k])).length,down:pp.filter(p=>score(p.now[k])<score(p.past[k])).length};
 }));
 const family=iAdjust(rows,'holm');return {rows,pairs:pairs.length,family};
}
function historyContext(){
 if(!historyPast||!data?.hasResults)return null;
 const mode=$('historyAttempt').value,type=$('historyType').value,g=$('historyGroup').value;
 const past=historyRecords(historyPast,mode),now=historyRecords(data,mode);
 const p=cmState.profiles.find(p=>p.name===$('historyMaster').value);
 const pm=new Map((p?.rows||[]).map(r=>[group(r),r])),nm=new Map(cmProfile().rows.map(r=>[group(r),r]));
 return {...historyCompute(past.rows,now.rows,type,g,pm,nm),past,now,type,g,mode,pastName:s($('historyPastName').value)||tr('過去','Past'),nowName:s($('historyNowName').value)||tr('今回','Current'),pastMaster:p?.name||'',nowMaster:cmProfile().name};
}
function historyChart(ctx){
 const rows=ctx.rows.filter(r=>r.k===$('historyMetric').value&&r.delta!==null),w=760,H=Math.max(115,rows.length*44+72),svg=graphBase(w,H,tr('平均得点の変化（今回 − 過去）','Change in mean score (current − past)'));
 if(!rows.length){svg.append(svgNode('text',{x:16,y:60},tr('比較可能な得点がありません','No comparable scores')));return svg}
 const max=Math.max(1,...rows.map(r=>Math.abs(r.delta))),left=220,right=85,center=(left+w-right)/2,scale=(w-right-left)/2/max;
 svg.append(svgNode('line',{x1:center,x2:center,y1:38,y2:H-22,stroke:'#8b9caa'}));
 rows.forEach((r,i)=>{const y=50+i*44,end=center+r.delta*scale,label=svgNode('text',{x:left-8,y:y+12,'text-anchor':'end',fill:'#18344d'},r.group.length>26?r.group.slice(0,25)+'…':r.group);label.append(svgNode('title',{},r.group));svg.append(label,svgNode('rect',{x:Math.min(center,end),y,width:Math.max(1,Math.abs(end-center)),height:18,rx:2,fill:r.delta>=0?'#247e91':'#c46b35'}),svgNode('text',{x:r.delta>=0?end+6:end-6,y:y+13,'text-anchor':r.delta>=0?'start':'end',fill:'#18344d','font-weight':600},(r.delta>0?'+':'')+r.delta.toFixed(2)))});
 return svg;
}
function historyRender(){
 if(!data?.hasResults)return;
 const prev=$('historyMaster').value;options($('historyMaster'),cmState.profiles.map(p=>[p.name,p.name]),false);
 if(cmState.profiles.some(p=>p.name===prev))$('historyMaster').value=prev;else $('historyMaster').value=cmState.active;
 const ctx=historyContext();$('historyOutput').hidden=!ctx;$('historyExport').disabled=!ctx;
 if(!ctx)return;
 $('historyCoverage').textContent=tr('過去：','Past: ')+ctx.past.rows.length+tr('人 ／ 今回：',' / Current: ')+ctx.now.rows.length+tr('人 ／ 両時点照合：',' / Matched: ')+ctx.pairs+tr('人。重複ID・有効な受験選択なし等による除外（過去／今回）：',' students. Excluded (duplicate IDs or no eligible attempt, past/current): ')+ctx.past.excluded+' / '+ctx.now.excluded;
 $('historyMethod').textContent=ctx.type==='paired'?tr('同じ学生の比較：今回のクラス・専攻・レベルで分類。技能ごとに両時点の有効得点がある学生のみ。対応のあるt検定、95%信頼区間（未補正）、効果量 dz。Holm補正対象 '+ctx.family+' 検定。','Paired: grouped by current class/major/level. Complete score pairs per skill. Paired t-test, unadjusted 95% CI, dz. Holm family: '+ctx.family+'.'):tr('集団比較：各時点のクラスマスターで分類し、技能ごとの有効得点を使用。学生の重複があり得るため、有意差検定は行いません。平均差は個人の伸びを意味しません。','Cohort: grouped by each period’s class master, valid scores per skill. Descriptive only because students may overlap. Mean differences are not individual growth.');
 const f=v=>v===null?'—':Number(v.toFixed(2)).toString();
 pTable('historyTable',[tr('対象','Group'),'Metric',ctx.pastName+' N',ctx.nowName+' N',ctx.pastName+' '+tr('平均','Mean'),ctx.nowName+' '+tr('平均','Mean'),tr('平均差','Difference'),...(ctx.type==='paired'?[tr('上昇','Up'),tr('同点','Same'),tr('低下','Down'),'95% CI','dz','p','Holm p']:[])],ctx.rows.map(r=>[r.group,r.label,r.nPast,r.nNow,f(r.meanPast),f(r.meanNow),f(r.delta),...(ctx.type==='paired'?[r.up,r.same,r.down,r.lo===null?'—':f(r.lo)+' ～ '+f(r.hi),f(r.dz),iP(r.p),iP(r.adj)]:[])]));
 $('historyChart').replaceChildren(historyChart(ctx));
}
async function historyLoad(){
 const token=++historyGeneration,b=$('historyLoad'),oldLogs=logs;b.disabled=true;historyPast=null;historyRender();
 try{
  const rf=Array.from($('historyRoster').files||[]),sf=Array.from($('historyResult').files||[]);
  if(!rf.length||!sf.length)throw Error(tr('過去の名簿と受験結果を選択してください。','Select the past roster and results.'));
  // readFiles writes import logs; isolate them from the current period.
  logs=[];const roster=await readFiles(rf,'roster'),results=await readFiles(sf,'result');
  if(token!==historyGeneration)return;
  if(!roster.length||!results.length)throw Error(tr('過去データが空です。','Past dataset is empty.'));
  historyPast=calculate(roster,results,[],true);$('historyMessage').textContent=tr('過去データ読み込み完了：','Past data loaded: ')+historyPast.students.length+tr('人（名簿）',' roster students');historyRender();
 }catch(e){if(token===historyGeneration)$('historyMessage').textContent=e.message}
 finally{if(token===historyGeneration){logs=oldLogs;b.disabled=false}}
}
function historyClear(){
 historyGeneration++;historyPast=null;for(const id of ['historyRoster','historyResult'])$(id).value='';
 $('historyLoad').disabled=false;$('historyMessage').textContent='';$('historyOutput').hidden=true;$('historyExport').disabled=true;
}
function historyExport(){
 const c=historyContext();if(!c)return;
 const wb=XLSX.utils.book_new(),fields=['group','label','nPast','nNow','meanPast','meanNow','sdPast','sdNow','delta',...(c.type==='paired'?['up','same','down','lo','hi','dz','p','adj']:[])];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Past',c.pastName],['Current',c.nowName],['Type',c.type],['Grouping',c.g],['Attempt mode',c.mode],['Past master',c.pastMaster],['Current master',c.nowMaster],['Matched IDs',c.pairs],['Eligible past',c.past.rows.length],['Eligible current',c.now.rows.length],['Holm family',c.family],['Note','Comparable test version and score scale required; paired group uses current metadata; CI unadjusted; not causal evidence.']]),'Settings');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([fields,...c.rows.map(r=>fields.map(k=>r[k]??''))]),'Comparison');XLSX.writeFile(wb,'Versant_History_Comparison.xlsx');
}
function historyInit(){
 $('historyLoad').onclick=historyLoad;$('historyClear').onclick=historyClear;$('historyExport').onclick=historyExport;$('historyChartExport').onclick=()=>exportChart('historyChart');
 for(const id of ['historyType','historyGroup','historyAttempt','historyMaster','historyMetric','historyPastName','historyNowName'])$(id).onchange=historyRender;
 for(const id of ['historyRoster','historyResult'])$(id).onchange=()=>{historyPast=null;$('historyMessage').textContent=tr('変更後は過去データを読み込み直してください。','Load past data again after changes.');historyRender()};
}
