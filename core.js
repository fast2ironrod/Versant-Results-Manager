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
 const used=r=>completed(r.status)||score(r.overall)!==null||s(r.date)!==''||/^(in progress|started|inprogress)$/i.test(key(r.status));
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
  students.push({...first,name:names.join(' / '),teacher:teachers.join(' / '),tins:rs.map(x=>x.tin).filter(Boolean).join(' / '),count:attempts.length,grade:hasResults?(rs.some(x=>x.matched)?gradeSettings.matched:gradeSettings.unmatched):null,status:!hasResults?'':attempts.length?[...new Set(attempts.map(x=>x.status))].join(' / '):rs.some(x=>x.matched)?[...new Set(rs.filter(x=>x.matched).map(x=>x.status||tr('Statusなし','No status')))].join(' / '):tr('未照合（未受験）','Unmatched (not taken)'),statuses:rs.map(x=>x.tin+': '+x.status).join(' / '),attempts,orderKnown,latest:attempts.length&&orderKnown?attempts.at(-1).overall:null,best:scores.length?Math.max(...scores):null,flags:flags.join(' / ')});
 }
 const allResults=results.map(r=>{
  const found=tm.get(r.tin)||[],match=found.length===1?found[0]:null;
  return {...(match||{}),...r,flags:!r.tin?tr('結果TINなし','Missing result TIN'):found.length>1?tr('名簿TIN重複','Duplicate roster TIN'):!match?tr('名簿にない結果TIN','Result TIN not in roster'):!match.id?tr('学生情報未確認','Student unconfirmed'):'',source:[match?.source,r.source].filter(Boolean).join(' | ')};
 });
 return {rows,students,issues,roster,hasResults,unknown,allResults};
}

// Only an original, pre-assignment roster can establish spare-TIN identity.
function spareTINUsers(original,roster,results,issues){
 const origins=new Map(),current=new Map(),hits=new Map(),out=[];
 for(const r of original||[])if(r.tin)add(origins,r.tin,r);
 for(const r of roster)if(r.tin)add(current,r.tin,r);
 for(const r of results)if(r.tin)add(hits,r.tin,r);
 const used=r=>completed(r.status)||score(r.overall)!==null||s(r.date)!==''||/^(in progress|started|inprogress|late[ _-]*hang[ _-]*up)$/i.test(key(r.status));
 const idle=r=>/^(assigned|not started|unused|未受験|未開始|割当済み)$/i.test(key(r.status))||!s(r.status);
 const flag=(r,detail)=>issues.push({...r,type:tr('予備TIN照合要確認','Check spare TIN matching'),detail});
 for(const [tin,os] of origins){
  if(!os.some(r=>!s(r.id)&&!s(r.name)))continue;
  const cs=current.get(tin)||[],rs=hits.get(tin)||[],o=os[0],r=cs.length===1?cs[0]:null,hit=rs.length===1?rs[0]:null;
  const evidence=rs.some(used),otherStatus=rs.some(x=>!idle(x)),assigned=cs.some(x=>s(x.id)||s(x.name));
  const duplicate=os.length!==1||cs.length>1||rs.length>1;
  if(!assigned&&!evidence&&!otherStatus&&!duplicate)continue;
  const conflict=!!r&&['course','cls','teacher'].some(k=>s(o[k])&&s(r[k])&&key(o[k])!==key(r[k])&&!(k==='cls'&&(o.inferred||r.inferred)));
  const notes=[];
  if(duplicate)notes.push(tr('元名簿・記入済み名簿・受験結果のTIN重複','Duplicate TIN in original, returned roster or results')+' ('+os.length+'/'+cs.length+'/'+rs.length+')');
  if(conflict)notes.push(tr('元名簿と所属情報が異なる','Original and returned roster group details differ'));
  if(!r&&cs.length===0)notes.push(tr('記入済み名簿にTINなし','TIN absent from returned roster'));
  if(!r?.id)notes.push(tr('学生証番号未確認','Student ID unconfirmed'));
  if(r?.id&&!r.name)notes.push(tr('氏名未確認','Name unconfirmed'));
  const verified=os.length===1&&!s(o.id)&&!s(o.name)&&cs.length<=1&&!conflict;
  const state=!verified||duplicate?tr('要確認','Review'):evidence?tr('使用の形跡あり','Test activity'):otherStatus?tr('Status要確認','Check status'):assigned?tr('割当済・使用未確認','Assigned; use unconfirmed'):tr('未確認','Unconfirmed');
  const person=verified&&r&&cs.length===1?r:null;
  const item={course:person?.course||o.course,cls:person?.cls||o.cls,teacher:person?.teacher||o.teacher,tin,id:person?.id||'',name:person?.name||'',state,originalSource:o.source||'',source:person?.source||'',...resultValues(rs.length===1?hit:null),status:rs.length>1?tr('結果重複','Duplicate results'):hit?.status||'',flags:notes.join(' / '),used:verified&&evidence&&!duplicate};
  out.push(item);
  if(notes.length)flag(item,notes.join(' / '));
 }
 return out.sort((a,b)=>groupName(a).localeCompare(groupName(b),'ja',{numeric:true})||s(a.id).localeCompare(s(b.id),'ja',{numeric:true})||s(a.tin).localeCompare(s(b.tin)));
}
