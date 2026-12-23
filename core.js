/* Versant Results Manager - local processing */
const s=v=>String(v??'').trim(), key=v=>s(v).normalize('NFKC'), h=v=>key(v).toLowerCase().replace(/[\s_()（）]/g,'');
const completed=v=>/^(completed|complete|scored|完了|採点完了|採点済み)$/i.test(key(v)), score=v=>s(v)!==''&&Number.isFinite(Number(v))?Number(v):null;
const add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)};
const group=r=>JSON.stringify([r.course||'',r.cls||'']), groupName=r=>[r.course,r.cls].filter(Boolean).join(' / ')||tr('未設定','Unassigned');
const dateVal=v=>{if(typeof v==='number')return (v-25569)*86400000;const n=Date.parse(s(v));return Number.isFinite(n)?n:null};
const fields=['no','tin','course','cls','teacher','id','name','note'];
const resultColumns=[['assignment','Assignment Date'],['status','Status'],['date','Completion Date'],['delivery','Delivery'],['listening','Listening'],['manner','Manner of Speaking'],['speaking','Speaking'],['fluency','Fluency'],['pronunciation','Pronunciation'],['overall','Overall'],['cefr','Overall CEFR']];
const resultValues=r=>Object.fromEntries(resultColumns.map(([k])=>[k,r?.[k]??'']));
function mergeRoster(base,extra,issues){
 const out=base.map(x=>({...x})), map=new Map();
 out.forEach(r=>{if(r.tin)add(map,r.tin,r)});
 const flag=(ja,en,r,d)=>issues.push({type:tr(ja,en),...r,detail:d});
 for(const r of extra){
  if(!r.tin){flag('回収名簿TINなし','Returned roster: missing TIN',r,tr('照合不可','Cannot match'));continue}
  const matches=map.get(r.tin)||[];
  if(matches.length>1){flag('統合先TIN重複','Duplicate master TIN',r,tr('元名簿に複数行','Multiple master rows'));continue}
  if(!matches.length){
   const copy={...r};out.push(copy);add(map,r.tin,copy);
   if(base.length)flag('元名簿にないTIN','TIN not in master roster',r,tr('新規行として追加。確認してください','Added as new row; verify'));
   continue;
  }
  const x=matches[0], conflicts=['id','name','course','cls','teacher'].filter(f=>x[f]&&r[f]&&key(x[f])!==key(r[f])&&!(f==='cls'&&(x.inferred||r.inferred)));
  if(conflicts.length){flag('回収名簿の記入競合','Conflicting returned roster',r,conflicts.map(f=>f+': '+x[f]+' / '+r[f]).join('; ')+tr('。既存値を維持','; existing values retained'));continue}
  for(const f of fields){if(!x[f]&&r[f])x[f]=r[f]}
  if(x.inferred&&!r.inferred&&r.cls){x.cls=r.cls;x.inferred=false}
  x.source=[x.source,r.source].filter(Boolean).join(' | ');
 }
 return out;
}
function calculate(roster,results,issues,hasResults,gradeSettings={matched:10,unmatched:0}){
 const rm=new Map(),tm=new Map(),sm=new Map(),unknown=[];
 const flag=(ja,en,r,d)=>issues.push({type:tr(ja,en),...r,detail:d});
 results.forEach(r=>{if(r.tin)add(rm,r.tin,r);else flag('結果TINなし','Missing result TIN',r,'')});
 roster.forEach(r=>{if(r.tin)add(tm,r.tin,r);else flag('名簿TINなし','Missing roster TIN',r,'')});
 const used=tinActivity;
 for(const [k,rs] of rm)if(!tm.has(k))rs.forEach(r=>{
  flag('名簿にない結果TIN','Result TIN not in roster',r,r.status+' / '+s(r.overall));
  if(used(r))unknown.push({...r,flags:tr('名簿未収録・使用者未確認','TIN absent from roster; user unconfirmed')});
 });
 const rows=roster.map(r=>{
  const matches=rm.get(r.tin)||[],hit=matches.length===1?matches[0]:null;
  const duplicate=!!r.tin&&(tm.get(r.tin).length>1||matches.length>1);
  const status=!hasResults?'':hit?hit.status:matches.length>1?tr('結果重複','Duplicate results'):r.tin?tr('未照合','Unmatched'):tr('TINなし','No TIN');
  const overall=hit?score(hit.overall):null, evidence=matches.some(used);
  const flags=[], mark=(ja,en,d)=>{flags.push(tr(ja,en));flag(ja,en,r,d)};
  if(duplicate)mark('TIN重複','Duplicate TIN',tr('名簿','Roster')+' '+tm.get(r.tin).length+' / '+tr('結果','Results')+' '+matches.length);
  if(!r.id&&r.name)mark('学生証番号なし','Missing student ID','');
  if(r.id&&!r.name)mark('氏名なし','Missing name','');
  if(!r.id&&evidence){
   mark('TIN使用者未確認','TIN user unconfirmed',tr('名簿未提出・学生情報未入力等の可能性。担当教員に確認','Roster may not have been returned or student details may be missing. Confirm with instructor.'));
   for(const result of matches.filter(used))unknown.push({...r,...resultValues(result),overall:result.overall,flags:tr('使用者未確認（名簿未提出等）','User unconfirmed (roster pending or details missing)'),source:[r.source,result.source].filter(Boolean).join(' | ')});
  }
  if(!r.id&&!r.name&&!flags.length)flags.push(hasResults?tr('未使用予備（受験形跡なし）','Spare (no test evidence)'):tr('未割当予備','Unassigned spare'));
  if(hasResults&&r.id&&r.tin&&!matches.length)mark('名簿TIN未照合','Unmatched roster TIN','');
  if(hit&&completed(status)&&overall===null)mark('完了・得点なし','Completed without score','');
  if(hit&&!completed(status)&&evidence)mark('Status要確認','Check status','');
  const item={...r,...resultValues(duplicate?null:hit),status,overall:duplicate?null:overall,flags:flags.join(' / '),matched:matches.length>0,done:!!hit&&!duplicate&&completed(status),uncertain:duplicate||(!hit&&!!r.id)||(!completed(status)&&evidence)};
  if(r.id)add(sm,JSON.stringify([group(r),r.id]),item);
  return item;
 });
 const students=[];
 for(const rs of sm.values()){
  const first=rs[0],names=[...new Set(rs.map(x=>x.name).filter(Boolean))],teachers=[...new Set(rs.map(x=>x.teacher).filter(Boolean))];
  const attempts=rs.filter(x=>x.done).sort((a,b)=>(dateVal(a.date)??Infinity)-(dateVal(b.date)??Infinity));
  const orderKnown=attempts.length<2||(!attempts.some(x=>dateVal(x.date)===null)&&!attempts.some((x,i)=>i&&dateVal(x.date)===dateVal(attempts[i-1].date)));
  const flags=[...new Set(rs.flatMap(x=>x.flags.split(' / ').filter(Boolean)))];
  if(names.length>1){flags.push(tr('氏名不一致','Conflicting names'));flag('氏名不一致','Conflicting names',first,names.join(' / '))}
  if(teachers.length>1){flags.push(tr('担当教員不一致','Conflicting teachers'));flag('担当教員不一致','Conflicting teachers',first,teachers.join(' / '))}
  if(!orderKnown){flags.push(tr('受験順要確認','Check attempt order'));flag('受験順要確認','Check attempt order',first,tr('完了日時が不明または同一','Missing or identical completion dates'))}
  const scores=attempts.map(x=>x.overall).filter(x=>x!==null);
  const hasMatchedResult=rs.some(x=>x.matched);
  students.push({...first,name:names.join(' / '),teacher:teachers.join(' / '),tins:rs.map(x=>x.tin).filter(Boolean).join(' / '),count:attempts.length,hasMatchedResult,grade:hasResults?(hasMatchedResult?gradeSettings.matched:gradeSettings.unmatched):null,status:!hasResults?'':attempts.length?[...new Set(attempts.map(x=>x.status))].join(' / '):rs.some(x=>x.matched)?[...new Set(rs.filter(x=>x.matched).map(x=>x.status||tr('Statusなし','No status')))].join(' / '):tr('未照合（未受験）','Unmatched (not taken)'),statuses:rs.map(x=>x.tin+': '+x.status).join(' / '),attempts,orderKnown,latest:attempts.length&&orderKnown?attempts.at(-1).overall:null,best:scores.length?Math.max(...scores):null,flags:flags.join(' / ')});
 }
 const allResults=results.map(r=>{
  const found=tm.get(r.tin)||[],match=found.length===1?found[0]:null;
  return {...(match||{}),...r,flags:!r.tin?tr('結果TINなし','Missing result TIN'):found.length>1?tr('名簿TIN重複','Duplicate roster TIN'):!match?tr('名簿にない結果TIN','Result TIN not in roster'):!match.id?tr('学生情報未確認','Student unconfirmed'):'',source:[match?.source,r.source].filter(Boolean).join(' | ')};
 });
 const notTaken=hasResults?students.filter(r=>!r.hasMatchedResult).sort((a,b)=>groupName(a).localeCompare(groupName(b),'ja',{numeric:true})||s(a.id).localeCompare(s(b.id),'ja',{numeric:true})):[];
 return {rows,students,notTaken,issues,roster,hasResults,unknown,allResults};
}


// Identify spare TINs from the student roster's explicit remarks.
const isSpareTIN=r=>/^(?:[←⇐⟵])?予備\(利用した場合学生証番号[・･]氏名を記入\)/.test(key(r.note).replace(/\s+/g,''));
// Shared evidence rule for the spare and unconfirmed-user reports.
const notScoredReason=v=>{const m=key(v).match(/^not\s*scored\s*\(\s*(\d+)\s*\)$/i);return m?'Not Scored ('+m[1]+')':null};
const tinActivity=r=>completed(r.status)||score(r.overall)!==null||s(r.date)!==''||!!notScoredReason(r.overall)||!!notScoredReason(r.status)||/^(validated|unscorable|not scored|error|upload pending|in progress|started|inprogress|late[ _-]*hang[ _-]*up)$/i.test(key(r.status));
const tinIdle=r=>/^(assigned|unassigned|not started|unused|未受験|未開始|割当済み)$/i.test(key(r.status))||!s(r.status);
// Four mutually exclusive spare categories; "unused" means no evidence in the loaded results.
function spareTINCategory(r,rosterMatches,resultMatches){
 if(!r.tin||rosterMatches!==1||resultMatches.length>1)return 'review';
 if(resultMatches.some(tinActivity))return r.id?'known':'unknown';
 if(resultMatches.some(x=>!tinIdle(x)))return 'review';
 return 'unused';
}
const spareTINLabel=k=>({known:tr('予備TIN（使用者確認済み）','Spare TIN (user identified)'),unknown:tr('予備TIN（使用者不明）','Spare TIN (user unidentified)'),unused:tr('予備TIN（未使用）','Spare TIN (no activity found)'),review:tr('予備TIN（要確認）','Spare TIN (review)')})[k];
function spareTINUsers(roster,results,issues){
 const current=new Map(),hits=new Map(),out=[];
 for(const r of roster)if(r.tin)add(current,r.tin,r);
 for(const r of results)if(r.tin)add(hits,r.tin,r);
 const used=tinActivity,idle=tinIdle;
 for(const [tin,cs] of current){
  const marked=cs.filter(isSpareTIN);if(!marked.length)continue;
  const rs=hits.get(tin)||[],r=marked[0],hit=rs.length===1?rs[0]:null;
  const evidence=rs.some(used),otherStatus=rs.some(x=>!idle(x)),assigned=marked.some(x=>s(x.id)||s(x.name)),duplicate=cs.length>1||rs.length>1;
  if(!assigned&&!evidence&&!otherStatus&&!duplicate)continue;
  const notes=[];
  if(duplicate)notes.push(tr('名簿・受験結果のTIN重複','Duplicate roster or result TIN')+' ('+cs.length+'/'+rs.length+')');
  if(!r.id)notes.push(tr('学生証番号未確認','Student ID unconfirmed'));
  if(r.id&&!r.name)notes.push(tr('氏名未確認','Name unconfirmed'));
  const category=spareTINCategory(r,cs.length,rs),state=spareTINLabel(category);
  const item={course:r.course,cls:r.cls,teacher:r.teacher,tin,id:cs.length===1?r.id:'',name:cs.length===1?r.name:'',state,category,note:r.note,source:r.source,...resultValues(duplicate?null:hit),status:rs.length>1?tr('結果重複','Duplicate results'):hit?.status||'',flags:notes.join(' / '),used:category==='known'||category==='unknown'};
  out.push(item);
  if(notes.length)issues.push({...item,type:tr('予備TIN照合要確認','Check spare TIN matching'),detail:notes.join(' / ')});
 }
 return out.sort((a,b)=>groupName(a).localeCompare(groupName(b),'ja',{numeric:true})||s(a.id).localeCompare(s(b.id),'ja',{numeric:true})||s(a.tin).localeCompare(s(b.tin)));
}

// Disjoint student-course-class counts; review issues are separate, overlapping diagnostics.
function studentCountBreakdown(students){
 const total=students.length,completed=students.filter(r=>r.count>0).length,incomplete=students.filter(r=>!(r.count>0)&&r.hasMatchedResult).length,notTaken=students.filter(r=>!(r.count>0)&&!r.hasMatchedResult).length;
 return {total,completed,incomplete,notTaken};
}

// Reconcile physical merged-roster rows with the student-course-class aggregation.
// One row per student group is retained, preferring a non-spare row when present.
function rosterCountBreakdown(roster,results=null){
 const m=new Map(),spareRows={retained:[],extra:[],blank:[]};let blankSpare=0,blankOther=0,registeredSpare=0,extraSpare=0,extraOther=0,studentOnlySpare=0;
 for(const r of roster){
  const spare=isSpareTIN(r);
  if(!r.id){if(spare){blankSpare++;spareRows.blank.push(r)}else blankOther++;continue}
  if(spare)registeredSpare++;
  add(m,JSON.stringify([group(r),r.id]),r);
 }
 for(const rs of m.values()){
  const sr=rs.filter(isSpareTIN),regular=rs.length-sr.length,spare=sr.length;
  if(regular){extraOther+=regular-1;extraSpare+=spare;spareRows.extra.push(...sr)}
  else{studentOnlySpare++;extraSpare+=spare-1;spareRows.retained.push(sr[0]);spareRows.extra.push(...sr.slice(1))}
 }
 const students=m.size,blank=blankSpare+blankOther,extra=extraSpare+extraOther,total=roster.length;
 let spareBreakdown=null;
 if(results!==null){
  const rm=new Map(),tm=new Map();for(const r of roster)if(r.tin)add(tm,r.tin,r);for(const r of results)if(r.tin)add(rm,r.tin,r);
  const classify=r=>spareTINCategory(r,(tm.get(r.tin)||[]).length,rm.get(r.tin)||[]);
  const tally=rows=>{const x={known:0,unknown:0,unused:0,review:0,total:rows.length};for(const r of rows)x[classify(r)]++;return x};
  spareBreakdown=Object.fromEntries(Object.entries(spareRows).map(([k,rs])=>[k,tally(rs)]));
  spareBreakdown.total=tally([...spareRows.retained,...spareRows.extra,...spareRows.blank]);
 }
 return {total,students,extraSpare,extraOther,blankSpare,blankOther,blank,extra,registeredRows:total-blank,registeredSpare,markedSpare:registeredSpare+blankSpare,studentOnlySpare,spareBreakdown};
}

// The unidentified-user list counts distinct TINs, not physical roster rows.
function unknownTINBreakdown(roster,unknown){
 const map=new Map();for(const r of roster)if(r.tin)add(map,r.tin,r);
 const ids=new Set(unknown.map(r=>r.tin)),counts={spare:0,other:0,outside:0,ambiguous:0,total:ids.size};
 for(const tin of ids){const rs=map.get(tin)||[];if(rs.length>1)counts.ambiguous++;else if(!rs.length)counts.outside++;else if(isSpareTIN(rs[0]))counts.spare++;else counts.other++}
 return counts;
}

// A single cross-tab partitions every merged-roster row exactly once.
// Student status uses all TINs for that student; the columns describe the representative row only.
function unifiedCountBreakdown(roster,students,results=null){
 const hasResults=results!==null,columns=hasResults?['regular','known','unknown','unused','review']:['regular','spare'];
 const keys=hasResults?['completed','incomplete','notTaken','unclassified','extra','blank']:['registered','extra','blank'];
 const empty=()=>Object.fromEntries([...columns.map(k=>[k,0]),['total',0]]);
 const rows=Object.fromEntries(keys.map(k=>[k,empty()])),groups=new Map(),tm=new Map(),rm=new Map(),sm=new Map();
 const sk=r=>JSON.stringify([group(r),r.id]);
 for(const r of roster)if(r.tin)add(tm,r.tin,r);
 for(const r of results||[])if(r.tin)add(rm,r.tin,r);
 for(const r of students)sm.set(sk(r),r);
 const col=r=>!isSpareTIN(r)?'regular':!hasResults?'spare':spareTINCategory(r,(tm.get(r.tin)||[]).length,rm.get(r.tin)||[]);
 const put=(k,r)=>{rows[k][col(r)]++;rows[k].total++};
 for(const r of roster){if(!r.id)put('blank',r);else add(groups,sk(r),r)}
 for(const [id,rs] of groups){
  const first=rs.find(r=>!isSpareTIN(r))||rs[0],st=sm.get(id);
  const k=!hasResults?'registered':!st?'unclassified':st.count>0?'completed':st.hasMatchedResult?'incomplete':'notTaken';
  put(k,first);for(const r of rs)if(r!==first)put('extra',r);
 }
 const sum=ks=>{const x=empty();for(const k of ks)for(const col of [...columns,'total'])x[col]+=rows[k][col];return x};
 const includedKeys=keys.filter(k=>k!=='extra'&&k!=='blank');
 const included=sum(includedKeys),excluded=sum(['extra','blank']),total=sum(keys),count=studentCountBreakdown(students);
 const consistent=total.total===roster.length&&included.total===students.length&&included.total+excluded.total===total.total&&(!hasResults||(!rows.unclassified.total&&rows.completed.total===count.completed&&rows.incomplete.total===count.incomplete&&rows.notTaken.total===count.notTaken));
 return {hasResults,columns,rows,includedKeys,included,excluded,total,consistent};
}

// Compact view uses the same disjoint partition as the detailed reconciliation.
function compactCountBreakdown(x){
 const students=x.hasResults?['completed','incomplete','notTaken',...(x.rows.unclassified.total?['unclassified']:[])].map(k=>[k,x.rows[k].total]):[['registered',x.included.total]];
 const extra=x.rows.extra,blank=x.rows.blank;
 const excluded=[['extraSpare',extra.total-extra.regular],['extraOther',extra.regular],...(x.hasResults?[['blankUnknown',blank.unknown],['blankUnused',blank.unused],['blankReview',blank.review]]:[['blankSpare',blank.spare]]),['blankOther',blank.regular]];
 const spare=x.hasResults?['known','unknown','unused','review'].map(k=>[k,x.total[k]]):[['spareRegistered',x.included.spare+x.rows.extra.spare],['blankSpare',blank.spare]];
 const sum=ls=>ls.reduce((n,[,v])=>n+v,0),spareTotal=x.total.total-x.total.regular;
 return {students,excluded,spare,spareTotal,studentsOK:sum(students)===x.included.total,excludedOK:sum(excluded)===x.excluded.total,spareOK:sum(spare)===spareTotal};
}

// Student-level spare usage, independent of representative roster rows and number of attempts.
// A confirmed spare activity takes precedence; otherwise unresolved spare records are kept separate.
function studentSpareBreakdown(roster,students,results){
 const tm=new Map(),rm=new Map(),sp=new Map(),sk=r=>JSON.stringify([group(r),r.id]);
 for(const r of roster)if(r.tin)add(tm,r.tin,r);
 for(const r of results)if(r.tin)add(rm,r.tin,r);
 for(const r of roster)if(r.id&&isSpareTIN(r))add(sp,sk(r),r);
 const empty=()=>({used:0,noActivity:0,review:0,total:0});
 const out={completed:empty(),incomplete:empty(),notTaken:empty(),total:empty()};
 for(const st of students){
  const categories=(sp.get(sk(st))||[]).map(r=>spareTINCategory(r,(tm.get(r.tin)||[]).length,rm.get(r.tin)||[]));
  const usage=categories.includes('known')?'used':categories.includes('review')?'review':'noActivity';
  const state=st.count>0?'completed':st.hasMatchedResult?'incomplete':'notTaken';
  for(const target of [out[state],out.total]){target[usage]++;target.total++}
 }
 return out;
}

// For incomplete students, allocation is inferred from a uniquely identified spare row
// in the returned roster, not from the presence of a test result.
function studentSpareAllocation(roster,students,state='incomplete'){
 const tm=new Map(),sp=new Map(),sk=r=>JSON.stringify([group(r),r.id]);
 for(const r of roster){if(r.tin)add(tm,r.tin,r);if(r.id&&isSpareTIN(r))add(sp,sk(r),r)}
 const out={allocated:0,initialOnly:0,review:0,total:0};
 for(const st of students){
  if(st.count>0||(state==='notTaken'?st.hasMatchedResult:!st.hasMatchedResult))continue;
  const rows=sp.get(sk(st))||[];
  const k=rows.some(r=>r.tin&&(tm.get(r.tin)||[]).length===1)?'allocated':rows.length?'review':'initialOnly';
  out[k]++;out.total++;
 }
 return out;
}
// Each spare category is shown once, with its total and its excluded subset.
function mergedExclusionBreakdown(x){
 const spareKeys=x.columns.filter(k=>k!=='regular');
 const spare=spareKeys.map(k=>({key:k,total:x.total[k],excluded:x.excluded[k],included:x.included[k]}));
 const other=[{key:'extraOther',excluded:x.rows.extra.regular},{key:'blankOther',excluded:x.rows.blank.regular}];
 const sum=(ls,k)=>ls.reduce((n,r)=>n+r[k],0);
 const spareTotal=sum(spare,'total'),spareExcluded=sum(spare,'excluded'),spareIncluded=sum(spare,'included'),otherExcluded=sum(other,'excluded');
 return {spare,other,spareTotal,spareExcluded,spareIncluded,otherExcluded,excluded:spareExcluded+otherExcluded,consistent:spare.every(r=>r.total===r.excluded+r.included)&&spareTotal===spareExcluded+spareIncluded&&spareExcluded+otherExcluded===x.excluded.total};
}

// Recovery workflow: initial completion takes precedence; a spare completion
// counts as recovery only when there is no confirmed initial completion.
function retryWorkflow(roster,students,results){
 const tm=new Map(),rm=new Map(),byStudent=new Map(),sk=r=>JSON.stringify([group(r),r.id]);
 for(const r of roster){if(r.tin)add(tm,r.tin,r);if(r.id)add(byStudent,sk(r),r)}
 for(const r of results)if(r.tin)add(rm,r.tin,r);
 const out={students:students.length,initialCompleted:0,recovered:0,completionReview:0,allocated:0,allocatedIncomplete:0,allocatedInitialCompleted:0,allocatedReview:0,allocationUnknown:0,usedStudents:0,knownCompletedTIN:0,knownIncompleteTIN:0,unknownCompletedTIN:0,unknownIncompleteTIN:0,unusedAllocatedTIN:0,unusedUnallocatedTIN:0,reviewTIN:0,noInitialRow:0};
 for(const r of roster){
  if(!isSpareTIN(r))continue;
  const hits=rm.get(r.tin)||[],cat=spareTINCategory(r,(tm.get(r.tin)||[]).length,hits),done=hits.length===1&&completed(hits[0].status);
  if(cat==='known')out[done?'knownCompletedTIN':'knownIncompleteTIN']++;
  else if(cat==='unknown')out[done?'unknownCompletedTIN':'unknownIncompleteTIN']++;
  else if(cat==='unused')out[r.id?'unusedAllocatedTIN':'unusedUnallocatedTIN']++;
  else out.reviewTIN++;
 }
 for(const st of students){
  const rows=byStudent.get(sk(st))||[],initial=rows.filter(r=>!isSpareTIN(r)),spares=rows.filter(isSpareTIN),allocated=spares.some(r=>r.tin&&(tm.get(r.tin)||[]).length===1);
  const initialDone=st.attempts.some(r=>!isSpareTIN(r)),spareDone=st.attempts.some(isSpareTIN);
  // An ambiguous initial result could change attribution of recovery.
  const initialAmbiguous=initial.some(r=>!r.tin||(tm.get(r.tin)||[]).length!==1||(rm.get(r.tin)||[]).length>1);
  if(!initial.length)out.noInitialRow++;
  if(initialDone)out.initialCompleted++;
  else if(spareDone&&initial.length&&!initialAmbiguous)out.recovered++;
  else if(st.count>0)out.completionReview++;
  if(allocated){
   out.allocated++;
   if(initialDone)out.allocatedInitialCompleted++;
   else if(st.count>0&&(!initial.length||initialAmbiguous))out.allocatedReview++;
   else if(!st.count)out.allocatedIncomplete++;
  }else if(spares.length)out.allocationUnknown++;
  if(spares.some(r=>spareTINCategory(r,(tm.get(r.tin)||[]).length,rm.get(r.tin)||[])==='known'))out.usedStudents++;
 }
 out.retryEligible=out.recovered+out.allocatedIncomplete;
 out.initialRate=out.students?100*out.initialCompleted/out.students:null;
 out.allocationRate=out.students?100*out.allocated/out.students:null;
 out.recoveryRate=out.retryEligible?100*out.recovered/out.retryEligible:null;
 out.finalRate=out.students?100*(out.initialCompleted+out.recovered+out.completionReview)/out.students:null;
 return out;
}

// Partition spare roster rows by their identified student's final status.
// Unidentified or unlinked rows are kept separate, never assigned to a student.
function integratedRetryBreakdown(roster,students,results){
 const tm=new Map(),rm=new Map(),sm=new Map(),sk=r=>JSON.stringify([group(r),r.id]);
 for(const r of roster)if(r.tin)add(tm,r.tin,r);
 for(const r of results)if(r.tin)add(rm,r.tin,r);
 for(const r of students)sm.set(sk(r),r);
 const empty=()=>({completed:0,incomplete:0,unused:0,review:0,total:0});
 const out={completed:empty(),incomplete:empty(),notTaken:empty(),unlinked:empty(),total:empty()};
 for(const r of roster){
  if(!isSpareTIN(r))continue;
  const st=r.id?sm.get(sk(r)):null,rs=rm.get(r.tin)||[],cat=spareTINCategory(r,(tm.get(r.tin)||[]).length,rs);
  const bucket=st?(st.count>0?'completed':st.hasMatchedResult?'incomplete':'notTaken'):'unlinked';
  const k=cat==='review'||(!st&&r.id)?'review':cat==='unused'?'unused':rs.length===1&&completed(rs[0].status)?'completed':'incomplete';
  for(const v of [out[bucket],out.total]){v[k]++;v.total++}
 }
 return out;
}

// Allocation is evidenced by a registered ID or actual test activity.
// Assigned/idle records alone are not evidence of distribution.
function spareAllocationSummary(roster,results){
 const tm=new Map(),rm=new Map();
 for(const r of roster)if(r.tin)add(tm,r.tin,r);
 for(const r of results)if(r.tin)add(rm,r.tin,r);
 const out={completed:0,incomplete:0,unknownUser:0,registeredNoActivity:0,allocationUnknown:0,review:0,confirmedReview:0,unknownReview:0,total:0,confirmed:0,unknown:0};
 for(const r of roster){
  if(!isSpareTIN(r))continue;
  const hits=rm.get(r.tin)||[],cat=spareTINCategory(r,(tm.get(r.tin)||[]).length,hits),evidence=!!r.id||hits.some(tinActivity);
  out.total++;
  if(cat==='review'){out.review++;out[evidence?'confirmedReview':'unknownReview']++}
  else if(cat==='known')out[completed(hits[0].status)?'completed':'incomplete']++;
  else if(cat==='unknown')out.unknownUser++;
  else out[r.id?'registeredNoActivity':'allocationUnknown']++;
 }
 out.confirmed=out.completed+out.incomplete+out.unknownUser+out.registeredNoActivity;
 out.unknown=out.allocationUnknown;
 return out;
}

// Disjoint student counts for pending completion, not spare TIN row counts.
function pendingRetryBreakdown(roster,students,results){
 const tm=new Map(),rm=new Map(),sp=new Map(),sk=r=>JSON.stringify([group(r),r.id]);
 for(const r of roster){if(r.tin)add(tm,r.tin,r);if(r.id&&isSpareTIN(r))add(sp,sk(r),r)}
 for(const r of results)if(r.tin)add(rm,r.tin,r);
 const empty=()=>({retried:0,registered:0,initialOnly:0,review:0,total:0});
 const out={incomplete:empty(),notTaken:empty()};
 for(const st of students){
  if(st.count>0)continue;
  const rows=sp.get(sk(st))||[],cats=rows.map(r=>spareTINCategory(r,(tm.get(r.tin)||[]).length,rm.get(r.tin)||[]));
  const k=cats.includes('known')?'retried':cats.includes('review')?'review':rows.length?'registered':'initialOnly';
  const v=out[st.hasMatchedResult?'incomplete':'notTaken'];v[k]++;v.total++;
 }
 return out;
}

// Report observed non-completed, non-idle Status values by TIN, not by student.
// Keep ambiguous TINs and duplicate result records out of the status totals.
function incompleteStatusBreakdown(roster,results){
 const tm=new Map(),rm=new Map(),rows=new Map();
 for(const r of roster)if(r.tin)add(tm,r.tin,r);
 const relevant=r=>!completed(r.status)&&(!tinIdle(r)||tinActivity(r));
 let missingTIN=0,duplicateResults=0;
 for(const r of results){if(r.tin)add(rm,r.tin,r);else if(relevant(r))missingTIN++}
 const totals={initial:0,spare:0,unclassified:0,total:0};
 for(const [tin,hits] of rm){
  if(!hits.some(relevant))continue;
  if(hits.length!==1){duplicateResults++;continue}
  const r=hits[0],matches=tm.get(tin)||[],kind=matches.length!==1?'unclassified':isSpareTIN(matches[0])?'spare':'initial';
  const label=key(r.status).replace(/\s+/g,' '),k=label.toLowerCase();
  if(!rows.has(k))rows.set(k,{status:label,initial:0,spare:0,unclassified:0,total:0,details:[]});
  const x=rows.get(k);x[kind]++;x.total++;totals[kind]++;totals.total++;
  if(k==='unscorable'){
   const reason=notScoredReason(r.overall),detail=reason||'';
   let child=x.details.find(d=>d.reason===detail);
   if(!child){child={reason:detail,initial:0,spare:0,unclassified:0,total:0};x.details.push(child)}
   child[kind]++;child.total++;
  }
 }
 for(const x of rows.values())x.details.sort((a,b)=>!a.reason?1:!b.reason?-1:a.reason.localeCompare(b.reason,'en',{numeric:true}));
 return {rows:[...rows.values()].sort((a,b)=>b.total-a.total||a.status.localeCompare(b.status)),totals,missingTIN,duplicateResults};
}
