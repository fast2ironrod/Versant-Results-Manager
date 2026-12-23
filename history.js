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
  let p=null,lo=null,hi=null,dz=null,hedges=null,overlap=0,method=type==='paired'?'paired t':'Welch t',reason='';
  if(type==='paired'&&diff.n>1&&diff.sd>0){const se=diff.sd/Math.sqrt(diff.n),margin=iCritical(diff.n-1)*se;p=iTP(diff.mean/se,diff.n-1);lo=diff.mean-margin;hi=diff.mean+margin;dz=diff.mean/diff.sd}
  if(type==='paired'){if(p===null)reason='insufficient pairs or zero SD'}
  else{
   const ids=new Set(g.past.filter(r=>score(r[k])!==null).map(r=>key(r.id)));
   overlap=g.now.filter(r=>score(r[k])!==null&&ids.has(key(r.id))).length;
   if(overlap){method='none';reason='overlapping students'}
   else{const t=iWelch(b,a);p=t.p;lo=t.lo;hi=t.hi;hedges=t.g;if(p===null)reason='insufficient sample or zero SE'}
  }
  return {group:g.name,k,label,nPast:a.n,nNow:b.n,meanPast:a.mean,meanNow:b.mean,sdPast:a.sd,sdNow:b.sd,delta,p,adj:null,lo,hi,dz,hedges,overlap,method,reason,up:pp.filter(p=>score(p.now[k])>score(p.past[k])).length,same:pp.filter(p=>score(p.now[k])===score(p.past[k])).length,down:pp.filter(p=>score(p.now[k])<score(p.past[k])).length};
 }));
 const family=iAdjust(rows,'holm');return {rows,pairs:pairs.length,family};
}
const historySEM=4.09,historySEMSource='https://www.pearson.com/content/dam/one-dot-com/one-dot-com/pearson-languages/en-gb/pdfs/versant-resources/validation-report-versant-by-pearson-english-speaking-and-listening.pdf#page=19';
function historyReliableChange(delta,semPast,semNow){
 if(delta===null||!Number.isFinite(delta)||!(semPast>0&&semNow>0))return {z:null,p:null,adj:null,lo:null,hi:null};
 const se=Math.hypot(semPast,semNow),z=delta/se;
 return {z,p:cefrGammaQ(.5,z*z/2),adj:null,lo:delta-1.959963984540054*se,hi:delta+1.959963984540054*se};
}
function historyApplyRCI(rows,enabled,mode){
 for(const r of rows)r.rci=historyReliableChange(enabled&&mode!=='best'?r.skills.overall.delta:null,historySEM,historySEM);
 return iAdjust(rows.map(r=>r.rci),'holm');
}
function historyRCILabel(r,adjusted=false){
 const p=adjusted?r.rci.adj:r.rci.p,d=r.skills.overall.delta;
 return p===null?'—':p<.05?(d>0?tr('有意な上昇','Significant increase'):tr('有意な低下','Significant decrease')):tr('有意差なし','Not significant');
}
function historyContext(){
 if(!historyPast||!data?.hasResults)return null;
 const mode=$('historyAttempt').value,type=$('historyType').value,g=$('historyGroup').value;
 const past=historyRecords(historyPast,mode),now=historyRecords(data,mode);
 const p=cmState.profiles.find(p=>p.name===$('historyMaster').value);
 const pm=new Map((p?.rows||[]).map(r=>[group(r),r])),nm=new Map(cmProfile().rows.map(r=>[group(r),r]));
 const individuals=historyIndividualRows(past.rows,now.rows,pm,nm),rciEnabled=$('historyRCIEnabled').checked&&mode!=='best',rciFamily=historyApplyRCI(individuals,rciEnabled,mode);
 return {...historyCompute(past.rows,now.rows,type,g,pm,nm),individuals,rciEnabled,rciFamily,past,now,type,g,mode,pastName:s($('historyPastName').value)||tr('過去','Past'),nowName:s($('historyNowName').value)||tr('今回','Current'),pastMaster:p?.name||'',nowMaster:cmProfile().name};
}
// One row per unambiguous student ID; missing scores never become zero.
function historyIndividualRows(past,now,pm,nm){
 return historyPairs(past,now).map(p=>{
  const before=pm.get(group(p.past))||{},after=nm.get(group(p.now))||{};
  const skills=Object.fromEntries(metrics.map(([k])=>{const a=score(p.past[k]),b=score(p.now[k]);return [k,{past:a,now:b,delta:a!==null&&b!==null?b-a:null}]}));
  return {id:key(p.now.id),name:s(p.now.name)||s(p.past.name),pastClass:groupName(p.past),nowClass:groupName(p.now),pastMajor:before.major||'',nowMajor:after.major||'',pastLevel:before.level||'',nowLevel:after.level||'',pastDate:p.past.date??'',nowDate:p.now.date??'',pastCEFR:s(p.past.cefr),nowCEFR:s(p.now.cefr),skills};
 });
}
function historyIndividualSelection(ctx){
 const metric=$('historyIndividualMetric').value,query=key($('historyIndividualSearch').value).toLowerCase(),g=$('historyIndividualGroup').value,sort=$('historyIndividualSort').value,rows=ctx.individuals.filter(r=>(!g||r.nowClass===g)&&(!query||[r.id,r.name,r.nowClass,r.pastClass,r.nowMajor,r.nowLevel].some(v=>key(v).toLowerCase().includes(query))));
 rows.sort((a,b)=>{if(sort==='id')return a.id.localeCompare(b.id,undefined,{numeric:true});const x=a.skills[metric].delta,y=b.skills[metric].delta;if(x===null&&y===null)return a.id.localeCompare(b.id);if(x===null)return 1;if(y===null)return -1;return (sort==='up'?y-x:x-y)||a.id.localeCompare(b.id)});
 return {rows,metric};
}
function historyIndividualDetail(ctx,rows){
 const sel=$('historyIndividualStudent'),prev=sel.value;options(sel,rows.map(r=>[r.id,r.id+' / '+r.name]),false);
 if(rows.some(r=>r.id===prev))sel.value=prev;
 const r=rows.find(r=>r.id===sel.value)||rows[0],fmt=v=>v===null?'—':Number(v.toFixed(2)).toString(),delta=v=>v===null?'—':(v>0?'+':'')+fmt(v);
 $('historyIndividualDetail').hidden=!r;
 if(!r){$('historyIndividualSkillTable').replaceChildren();return}
 $('historyIndividualIdentity').textContent=r.id+' / '+r.name+'　'+r.pastClass+' → '+r.nowClass;
 pTable('historyIndividualSkillTable',['Metric',ctx.pastName,ctx.nowName,tr('得点差','Change'),'RCI','p','Holm p',tr('判定（未補正）','Unadjusted decision')],metrics.map(([k,l])=>[l,fmt(r.skills[k].past),fmt(r.skills[k].now),delta(r.skills[k].delta),...(k==='overall'?[fmt(r.rci.z),iP(r.rci.p),iP(r.rci.adj),historyRCILabel(r)]:['—','—','—',tr('SEM未確認','SEM unavailable')])]));
 const table=$('historyIndividualSkillTable');for(const row of Array.from(table.tBodies[0]?.rows||[])){const cell=row.cells[3],v=Number(cell.textContent);if(Number.isFinite(v))cell.className=v>0?'history-positive':v<0?'history-negative':''}
}
function historyRenderIndividuals(ctx){
 const area=$('historyIndividuals');area.hidden=false;
 const prev=$('historyIndividualGroup').value,groups=[...new Set(ctx.individuals.map(r=>r.nowClass))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 options($('historyIndividualGroup'),groups.map(g=>[g,g]),true);if(groups.includes(prev))$('historyIndividualGroup').value=prev;
 const {rows,metric}=historyIndividualSelection(ctx),fmt=v=>v===null?'—':Number(v.toFixed(2)).toString(),delta=v=>v===null?'—':(v>0?'+':'')+fmt(v);
 const values=rows.map(r=>r.skills[metric].delta);
 $('historyRCINote').textContent=ctx.rciEnabled?tr('Overallのみ：SEM=4.09点、95%目安 ±11.34点。個人別の判定は未補正p<.05。Holm補正は全照合学生（'+ctx.rciFamily+'検定）を対象。','Overall only: SEM 4.09; 95% threshold ±11.34. Individual decisions use raw p<.05; Holm across all matched students ('+ctx.rciFamily+' tests).'):ctx.mode==='best'?tr('最高Overall選択では選択バイアスのためRCIを表示しません。','RCI unavailable with best-score selection due to selection bias.'):tr('両時点のテスト版・尺度が同じ場合のみ、RCIを有効にしてください。','Enable RCI only for the same test version and scale in both periods.');
 $('historyIndividualCount').textContent=tr('表示対象：','Shown: ')+rows.length+' / '+ctx.individuals.length+tr(' 人 ／ 上昇 ',' students / Up ')+values.filter(v=>v!==null&&v>0).length+tr(' ／ 同点 ',' / Same ')+values.filter(v=>v===0).length+tr(' ／ 低下 ',' / Down ')+values.filter(v=>v!==null&&v<0).length+tr(' ／ 欠損 ',' / Missing ')+values.filter(v=>v===null).length;
 pTable('historyIndividualTable',[tr('学生証番号','Student ID'),tr('氏名','Name'),tr('過去クラス','Past class'),tr('今回クラス','Current class'),ctx.pastName,ctx.nowName,tr('得点差','Change'),...(metric==='overall'?[tr('判定（未補正）','Unadjusted decision'),'p','Holm p']:[])],rows.map(r=>[r.id,r.name,r.pastClass,r.nowClass,fmt(r.skills[metric].past),fmt(r.skills[metric].now),delta(r.skills[metric].delta),...(metric==='overall'?[historyRCILabel(r),iP(r.rci.p),iP(r.rci.adj)]:[])]));
 const table=$('historyIndividualTable');
 for(const [i,row] of Array.from(table.tBodies[0]?.rows||[]).entries()){
  const b=document.createElement('button');b.type='button';b.className='history-student-link';b.textContent=rows[i].id;b.onclick=()=>{$('historyIndividualStudent').value=rows[i].id;historyIndividualDetail(ctx,rows);$('historyIndividualDetail').scrollIntoView({block:'nearest'})};row.cells[0].replaceChildren(b);
  const v=rows[i].skills[metric].delta;row.cells[6].className=v===null?'':v>0?'history-positive':v<0?'history-negative':'';
 }
 historyIndividualDetail(ctx,rows);$('historyIndividualExport').disabled=!rows.length;
}
function historyExportIndividuals(){
 const ctx=historyContext();if(!ctx)return;const {rows}=historyIndividualSelection(ctx);if(!rows.length)return;
 const wb=XLSX.utils.book_new(),heads=['Student ID','Name','Past class','Current class','Past major','Current major','Past level','Current level','Past date','Current date','Past CEFR','Current CEFR',...metrics.flatMap(([,l])=>[ctx.pastName+' '+l,ctx.nowName+' '+l,l+' change']),'Overall RCI','RCI raw p','RCI Holm p','RCI unadjusted decision','RCI Holm decision'];
 const dataRows=rows.map(r=>[r.id,r.name,r.pastClass,r.nowClass,r.pastMajor,r.nowMajor,r.pastLevel,r.nowLevel,r.pastDate,r.nowDate,r.pastCEFR,r.nowCEFR,...metrics.flatMap(([k])=>[r.skills[k].past??'',r.skills[k].now??'',r.skills[k].delta??'']),r.rci.z??'',r.rci.p??'',r.rci.adj??'',historyRCILabel(r),historyRCILabel(r,true)]);
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Past',ctx.pastName],['Current',ctx.nowName],['Attempt mode',ctx.mode],['Past master',ctx.pastMaster],['Current master',ctx.nowMaster],['Key','Student ID; duplicates excluded'],['Scope','Displayed individual rows; all six metrics'],['RCI enabled',ctx.rciEnabled],['Overall SEM',historySEM],['RCI source',historySEMSource],['RCI Holm family',ctx.rciFamily],['RCI assumptions','Independent normal errors; same version/scale; raw p is per-student; no subscore SEM; best-score mode excluded'],['Privacy','Contains student IDs and names; manage according to institutional policy']]),'Settings');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([heads,...dataRows]),'Individual growth');XLSX.writeFile(wb,'Versant_Individual_Growth.xlsx');
}
function historyChart(ctx){
 const rows=ctx.rows.filter(r=>r.k===$('historyMetric').value&&r.delta!==null),w=760,H=Math.max(115,rows.length*44+72),svg=graphBase(w,H,tr('平均得点の変化（今回 − 過去）','Change in mean score (current − past)'));
 if(!rows.length){svg.append(svgNode('text',{x:16,y:60},tr('比較可能な得点がありません','No comparable scores')));return svg}
 const max=Math.max(1,...rows.map(r=>Math.abs(r.delta))),left=220,right=85,center=(left+w-right)/2,scale=(w-right-left)/2/max;
 svg.append(svgNode('line',{x1:center,x2:center,y1:38,y2:H-22,stroke:'#8b9caa'}));
 rows.forEach((r,i)=>{const y=50+i*44,end=center+r.delta*scale,label=svgNode('text',{x:left-8,y:y+12,'text-anchor':'end',fill:'#18344d'},r.group.length>26?r.group.slice(0,25)+'…':r.group);label.append(svgNode('title',{},r.group));svg.append(label,svgNode('rect',{x:Math.min(center,end),y,width:Math.max(1,Math.abs(end-center)),height:18,rx:2,fill:r.delta>=0?'#247e91':'#c46b35'}),svgNode('text',{x:r.delta>=0?end+6:end-6,y:y+13,'text-anchor':r.delta>=0?'start':'end',fill:'#18344d','font-weight':600},(r.delta>0?'+':'')+r.delta.toFixed(2)+(r.adj!==null?iStars(r.adj):'')))});
 return svg;
}
function historyRender(){
 if(!data?.hasResults)return;
 const prev=$('historyMaster').value;options($('historyMaster'),cmState.profiles.map(p=>[p.name,p.name]),false);
 if(cmState.profiles.some(p=>p.name===prev))$('historyMaster').value=prev;else $('historyMaster').value=cmState.active;
 const ctx=historyContext();$('historyOutput').hidden=!ctx;$('historyExport').disabled=!ctx;
 if(!ctx)return;
 $('historyCoverage').textContent=tr('過去：','Past: ')+ctx.past.rows.length+tr('人 ／ 今回：',' / Current: ')+ctx.now.rows.length+tr('人 ／ 両時点照合：',' / Matched: ')+ctx.pairs+tr('人。重複ID・有効な受験選択なし等による除外（過去／今回）：',' students. Excluded (duplicate IDs or no eligible attempt, past/current): ')+ctx.past.excluded+' / '+ctx.now.excluded;
 $('historyMethod').textContent=ctx.type==='paired'?tr('同じ学生の比較：今回のクラス・専攻・レベルで分類。技能ごとに両時点の有効得点がある学生のみ。対応のあるt検定、95%信頼区間（未補正）、効果量 dz。Holm補正対象 '+ctx.family+' 検定。','Paired: grouped by current class/major/level. Complete score pairs per skill. Paired t-test, unadjusted 95% CI, dz. Holm family: '+ctx.family+'.'):tr('集団比較：各時点のクラスマスターで分類。技能別に学生IDの重複がない場合はWelchのt検定、95%信頼区間（未補正）、Hedgesのgを表示。重複する場合は同じ学生の比較を利用してください。平均差は個人の伸びを意味しません。Holm補正対象 '+ctx.family+' 検定。','Cohort: Welch t-test, unadjusted 95% CI and Hedges g only when valid student IDs do not overlap for the metric. Use paired comparison for overlapping students. Mean differences are not individual growth. Holm family: '+ctx.family+'.');
 const f=v=>v===null?'—':Number(v.toFixed(2)).toString();
 pTable('historyTable',[tr('対象','Group'),'Metric',ctx.pastName+' N',ctx.nowName+' N',ctx.pastName+' '+tr('平均','Mean'),ctx.nowName+' '+tr('平均','Mean'),tr('平均差','Difference'),...(ctx.type==='paired'?[tr('上昇','Up'),tr('同点','Same'),tr('低下','Down')]:[tr('重複ID','Overlap')]),tr('検定','Test'),'95% CI',ctx.type==='paired'?'dz':'Hedges g','p','Holm p',tr('判定','Decision')],ctx.rows.map(r=>[r.group,r.label,r.nPast,r.nNow,f(r.meanPast),f(r.meanNow),f(r.delta),...(ctx.type==='paired'?[r.up,r.same,r.down]:[r.overlap]),r.method,r.lo===null?'—':f(r.lo)+' ～ '+f(r.hi),f(ctx.type==='paired'?r.dz:r.hedges),iP(r.p),iP(r.adj),r.p===null?(r.overlap?tr('重複あり・対応比較へ','Overlap: use paired') :tr('検定不可','Not testable')):r.adj<.05?(r.delta>0?tr('有意な上昇','Significant increase'):tr('有意な低下','Significant decrease')):tr('有意差なし','Not significant')]));
 $('historyChart').replaceChildren(historyChart(ctx));historyRenderIndividuals(ctx);
}
async function historyLoad(){
 const token=++historyGeneration,b=$('historyLoad');b.disabled=true;historyPast=null;historyRender();
 try{
  const rf=Array.from($('historyRoster').files||[]),sf=Array.from($('historyResult').files||[]);
  if(!rf.length||!sf.length)throw Error(tr('過去の名簿と受験結果を選択してください。','Select the past roster and results.'));
  // readFiles writes import logs; isolate them from the current period.
  const pastLogs=[],roster=await readFiles(rf,'roster',pastLogs),results=await readFiles(sf,'result',pastLogs);
  if(token!==historyGeneration)return;
  if(!roster.length||!results.length)throw Error(tr('過去データが空です。','Past dataset is empty.'));
  historyPast=calculate(roster,results,[],true);$('historyMessage').textContent=tr('過去データ読み込み完了：','Past data loaded: ')+historyPast.students.length+tr('人（名簿）',' roster students');historyRender();
 }catch(e){if(token===historyGeneration)$('historyMessage').textContent=e.message}
 finally{if(token===historyGeneration)b.disabled=false}
}
function historyClear(){
 historyGeneration++;historyPast=null;$('historyRCIEnabled').checked=false;for(const id of ['historyIndividualTable','historyIndividualSkillTable','historyTable','historyChart','historyIndividualStudent'])$(id).replaceChildren();$('historyIndividualSearch').value='';$('historyIndividualIdentity').textContent='';for(const id of ['historyRoster','historyResult'])$(id).value='';
 $('historyLoad').disabled=false;$('historyMessage').textContent='';$('historyOutput').hidden=true;$('historyExport').disabled=true;
}
function historyExport(){
 const c=historyContext();if(!c)return;
 const wb=XLSX.utils.book_new(),fields=['group','label','nPast','nNow','meanPast','meanNow','sdPast','sdNow','delta',...(c.type==='paired'?['up','same','down','dz']:['overlap','hedges']),'method','reason','lo','hi','p','adj'];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Past',c.pastName],['Current',c.nowName],['Type',c.type],['Grouping',c.g],['Attempt mode',c.mode],['Past master',c.pastMaster],['Current master',c.nowMaster],['Matched IDs',c.pairs],['Eligible past',c.past.rows.length],['Eligible current',c.now.rows.length],['Holm family',c.family],['Note','Comparable test version and score scale required; paired group uses current metadata; CI unadjusted; not causal evidence.']]),'Settings');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([fields,...c.rows.map(r=>fields.map(k=>r[k]??''))]),'Comparison');XLSX.writeFile(wb,'Versant_History_Comparison.xlsx');
}
function historyInit(){
 $('historyIndividualExport').onclick=historyExportIndividuals;
 for(const id of ['historyIndividualMetric','historyIndividualGroup','historyIndividualSort'])$(id).onchange=()=>{const ctx=historyContext();if(ctx)historyRenderIndividuals(ctx)};
 $('historyIndividualSearch').oninput=()=>{const ctx=historyContext();if(ctx)historyRenderIndividuals(ctx)};
 $('historyIndividualStudent').onchange=()=>{const ctx=historyContext();if(ctx)historyIndividualDetail(ctx,historyIndividualSelection(ctx).rows)};
 $('historyLoad').onclick=historyLoad;$('historyClear').onclick=historyClear;$('historyExport').onclick=historyExport;$('historyChartExport').onclick=()=>exportChart('historyChart');
 for(const id of ['historyType','historyGroup','historyAttempt','historyMaster','historyMetric','historyPastName','historyNowName','historyRCIEnabled'])$(id).onchange=historyRender;
 for(const id of ['historyRoster','historyResult'])$(id).onchange=()=>{historyGeneration++;historyPast=null;$('historyRCIEnabled').checked=false;$('historyLoad').disabled=false;$('historyMessage').textContent=tr('変更後は過去データを読み込み直してください。','Load past data again after changes.');historyRender()};
}
