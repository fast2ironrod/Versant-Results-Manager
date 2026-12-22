
let lang='ja', data=null, raw=null, tab='students', logs=[];
let gradeSettings={matched:10,unmatched:0};
const tr=(ja,en)=>lang==='ja'?ja:en, $=id=>document.getElementById(id);
const aliases={no:['No.','No'],tin:['TIN(Test Identification Number)','Test Identification Number','TIN'],course:['開設科目名称','科目名','科目','Course','Course Name'],cls:['授業クラス','クラス','Class'],teacher:['成績担当教員_氏名','担当教員','教員名','Teacher','Instructor'],id:['学生証番号','学籍番号','学生番号','Student ID','Student Number'],name:['学生_氏名','学生氏名','氏名','Student Name','Name'],note:['備考','Notes','Remarks'],status:['Status'],date:['Completion Date'],overall:['Overall']};
Object.assign(aliases,Object.fromEntries(resultColumns.map(([k,label])=>[k,[label]])));
const col=(row,k)=>row.findIndex(v=>aliases[k].some(a=>h(a)===h(v)));
async function readFiles(files,kind){
 const out=[];
 for(const f of files){
  let wb;
  try{wb=XLSX.read(await f.arrayBuffer(),{type:'array',cellDates:false})}
  catch(e){const msg=String(e?.message??e),label=kind==='result'?tr('Versant受験結果','Versant test results'):tr('学生名簿','Student roster');
   const hint=/encrypt|password|protec|EncryptionInfo|DataSpaces/i.test(msg)?tr('暗号化・パスワード・秘密度ラベルなどの保護形式に対応していない可能性があります。Excelで開けるか確認し、大学の情報管理ルールに従って利用可能な形式について管理者に確認してください。','This file may use unsupported encryption, password protection or a sensitivity label. Check whether it opens in Excel and consult your administrator about permitted formats under your institution’s data handling policy.'):tr('Excelで正常に開けるか、ファイル形式が正しいか確認してください。','Check whether the file opens normally in Excel and uses a supported format.');
   throw Error(label+' / '+f.name+'：'+hint+' ('+msg+')');
  }
  let count=0,found=0;
  for(const sh of wb.SheetNames){
   const ws=wb.Sheets[sh];if(!ws['!ref'])continue;
   const range=XLSX.utils.decode_range(ws['!ref']);
   const a=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true,blankrows:true,range:{s:{r:0,c:0},e:range.e}});
   const needed=kind==='result'?['tin','status','overall']:['tin','id','name'];
   const indices=kind==='result'?[5,...Array.from({length:Math.min(50,a.length)},(_,i)=>i).filter(i=>i!==5)]:Array.from({length:Math.min(50,a.length)},(_,i)=>i);
   const row=indices.find(i=>a[i]&&needed.every(k=>col(a[i],k)>=0));
   if(row===undefined){logs.push({f:f.name,sh,skip:true});continue}
   found++;
   const ks=kind==='result'?['tin',...resultColumns.map(([k])=>k)]:fields;
   const cols=Object.fromEntries(ks.map(k=>[k,col(a[row],k)])),start=out.length;
   for(let i=row+1;i<a.length;i++){
    const r={source:f.name+' / '+sh+' / '+(i+1)};
    for(const k of ks){
     const j=cols[k],cell=j<0?null:ws[XLSX.utils.encode_cell({r:i,c:j})];
     let v=j<0?'':a[i]?.[j]??'';
     if(k==='tin'||k==='id'){if(cell?.t==='n'&&/^0\d+$/.test(s(cell.w)))v=cell.w;r[k]=key(v)}
     else if(k==='date'||k==='assignment')r[k]=cell?.w&&typeof v==='number'&&/[\/:-]/.test(cell.w)?cell.w:v;
     else r[k]=['overall','listening','manner','speaking','fluency','pronunciation'].includes(k)?v:s(v);
    }
    if(kind==='result'?![r.tin,...resultColumns.map(([k])=>r[k])].some(v=>s(v)!==''):![r.tin,r.id,r.name].some(Boolean))continue;
    if(kind!=='result'&&!r.cls){r.cls=wb.SheetNames.length===1&&files.length>1?f.name.replace(/\.[^.]+$/,''):sh;r.inferred=true}
    out.push(r);
   }
   count+=out.length-start;logs.push({f:f.name,sh,row:row+1,count:out.length-start});
  }
  if(!found)throw Error(f.name+': '+tr('必要なヘッダーが見つかりません','Required headers not found'));
  if(!count)logs.push({f:f.name,sh:'',empty:true});
 }
 return out;
}
function rerun(){
 const issues=[];const roster=mergeRoster(raw.base,raw.extra,issues);
 data=calculate(roster,raw.results,issues,raw.hasResults,gradeSettings);
 data.spareMarked=new Set(roster.filter(r=>r.tin&&isSpareTIN(r)).map(r=>r.tin)).size;data.spare=raw.hasResults?spareTINUsers(roster,raw.results,issues):[];
 const m=new Map();data.students.forEach(r=>add(m,group(r),r));
 data.classes=[...m.values()].map(rs=>{const points=rs.map(r=>r.latest).filter(x=>x!==null);return {course:rs[0].course,cls:rs[0].cls,total:rs.length,done:rs.filter(r=>r.count>0).length,avg:points.length?Math.round(points.reduce((a,b)=>a+b,0)/points.length*10)/10:null}});
}
const rh=()=>lang==='ja'?['No.','TIN(Test Identification Number)','開設科目名称','授業クラス','成績担当教員_氏名','学生証番号','学生_氏名','備考']:['No.','TIN(Test Identification Number)','Course','Class','Teacher','Student ID','Student Name','Notes'];
const rosterRow=r=>fields.map(k=>r[k]??'');
const resultHeads=()=>resultColumns.map(([,label])=>label);
const resultCells=r=>resultColumns.map(([k])=>r[k]??'');
function schema(t){
 if(t==='roster')return [rh(),rosterRow];
 if(t==='rows')return [[...rh(),...resultHeads(),tr('確認事項','Review notes'),tr('出典','Source')],r=>[...rosterRow(r),...resultCells(r),r.flags,r.source]];
 if(t==='unknown'||t==='allResults')return [[tr('科目','Course'),tr('クラス','Class'),tr('担当教員','Instructor'),'Test Identification Number',tr('学生証番号','Student ID'),tr('氏名','Student Name'),...resultHeads(),tr('確認事項','Review notes'),tr('出典','Source')],r=>[r.course,r.cls,r.teacher,r.tin,r.id,r.name,...resultCells(r),r.flags,r.source]];
 if(t==='notTaken')return [[tr('科目','Course'),tr('クラス','Class'),tr('担当教員','Instructor'),tr('学生証番号','Student ID'),tr('氏名','Student Name'),tr('TIN一覧','TINs'),'Status',tr('成績換算','Grade points'),tr('確認事項','Review notes')],r=>[r.course,r.cls,r.teacher,r.id,r.name,r.tins,r.status,r.grade??'',r.tins?r.flags:[tr('TIN未登録・確認が必要','No TIN registered; review required'),r.flags].filter(Boolean).join(' / ')]];
 if(t==='spare')return [[tr('科目','Course'),tr('クラス','Class'),tr('担当教員','Instructor'),tr('学生証番号','Student ID'),tr('氏名','Student Name'),tr('予備TIN','Spare TIN'),tr('使用・割当状況','Activity / assignment'),'Status','Completion Date','Overall',tr('確認事項','Review notes'),tr('備考','Remarks'),tr('出典','Source')],r=>[r.course,r.cls,r.teacher,r.id,r.name,r.tin,r.state,r.status,r.date,r.overall,r.flags,r.note,r.source]];
 if(t==='issues')return [[tr('確認事項','Issue'),'TIN',tr('学生証番号','Student ID'),tr('氏名','Name'),tr('科目','Course'),tr('クラス','Class'),tr('詳細','Details'),tr('出典','Source')],r=>[r.type,r.tin,r.id,r.name,r.course,r.cls,r.detail,r.source]];
 if(t==='classes')return [[tr('科目','Course'),tr('クラス','Class'),tr('学生数','Students'),tr('受験済','Completed'),tr('未完了・要確認','Incomplete / review'),tr('受験率','Completion rate'),tr('最新点平均','Mean latest score')],r=>[r.course,r.cls,r.total,data.hasResults?r.done:'',data.hasResults?r.total-r.done:'',data.hasResults&&r.total?Math.round(r.done/r.total*1000)/10+'%':'',r.avg??'']];
 const n=Math.max(0,...data.students.map(r=>r.attempts.length));
 return [[...rh().slice(2,7),tr('TIN一覧','TINs'),tr('受験回数','Completed attempts'),'Status',...Array.from({length:n},(_,i)=>tr((i+1)+'回目 Overall','Attempt '+(i+1)+' Overall')),tr('最新Overall','Latest Overall'),tr('最高Overall','Best Overall'),tr('TIN別Status','Status by TIN'),tr('確認事項','Review notes'),tr('成績換算','Grade points')],r=>[r.course,r.cls,r.teacher,r.id,r.name,r.tins,data.hasResults?r.count:'',r.status,...Array.from({length:n},(_,i)=>r.orderKnown?r.attempts[i]?.overall??'':''),r.latest??'',r.best??'',r.statuses,r.flags,r.grade??'']];
}
const names={students:['学生別集計','Students'],notTaken:['未受験者（未照合）','Not taken (unmatched)'],rows:['TIN別一覧','TIN results'],roster:['統合名簿','Merged roster'],issues:['要確認一覧','Review'],unknown:['TIN使用者未確認','Unconfirmed TIN users'],spare:['予備TIN使用者','Spare TIN users'],allResults:['Versant全結果','All Versant results'],classes:['クラス別集計','Class summary'],analysis:['統計分析','Statistics']};
function options(el,items,all){const prev=el.value;el.replaceChildren();if(all)el.add(new Option(tr('すべて','All'),''));for(const [v,t] of items)el.add(new Option(t,v));if([...el.options].some(o=>o.value===prev))el.value=prev}
function setup(){
 const groups=new Map();data.roster.forEach(r=>groups.set(group(r),groupName(r)));
 const items=[...groups].sort((a,b)=>a[1].localeCompare(b[1],'ja'));
 options($('filter'),items,true);options($('classOut'),items,false);
 options($('teacher'),[...new Set(data.roster.map(r=>r.teacher).filter(Boolean))].sort().map(x=>[x,x]),true);
 $('out').hidden=false;$('mode').querySelector('option[value="spare"]').disabled=!data.hasResults;$('mode').querySelector('option[value="notTaken"]').disabled=!data.hasResults;cmRender();cmFilters();renderExportColumns();render();
}
const columnChoices=new Map(),exportChoices=new Map();
function defaultColumns(t,headers){return headers.map((_,i)=>i).filter(i=>t!=='students'||i<8||i===headers.length-1)}
function hiddenColumns(t,headers,choices){return choices.get(t)||new Set(headers.map((_,i)=>i).filter(i=>!defaultColumns(t,headers).includes(i)))}
function visibleColumns(headers){
 const hidden=hiddenColumns(tab,headers,columnChoices);
 return headers.map((_,i)=>i).filter(i=>!hidden.has(i));
}
function renderColumns(headers){
 const el=$('columnChoices');el.replaceChildren();
 const hidden=hiddenColumns(tab,headers,columnChoices);columnChoices.set(tab,hidden);
 headers.forEach((name,i)=>{
  const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=!hidden.has(i);
  check.onchange=()=>{if(!check.checked&&visibleColumns(headers).length===1){check.checked=true;return}if(check.checked)hidden.delete(i);else hidden.add(i);render()};
  label.append(check,document.createTextNode(name));el.append(label);
 });
 $('showAllColumns').onclick=()=>{columnChoices.set(tab,new Set());render()};
 $('basicColumns').onclick=()=>{
  const preferred=tab==='students'?defaultColumns(tab,headers):tab==='rows'?[1,3,5,6,9,10,11,17]:['unknown','allResults'].includes(tab)?[0,1,2,3,4,5,7,8,9,15]:headers.map((_,i)=>i);
  columnChoices.set(tab,new Set(headers.map((_,i)=>i).filter(i=>!preferred.includes(i))));render();
 };
}
function renderResultSummary(){
 const count=studentCountBreakdown(data.students),fmt=n=>Number(n).toLocaleString(lang==='ja'?'ja-JP':'en-US');
 const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
 const root=$('stats'),summary=el('div','student-summary'),heading=el('div','student-summary-heading');
 heading.append(el('div','student-summary-label',tr('学生数（科目・クラス別）','Student-course-class records')),el('strong','student-summary-total',fmt(count.total)),el('span','muted',tr(' 全体（絞り込み前）',' · Before filters')));
 summary.append(heading);
 if(data.hasResults){
  const parts=[
   ['completed',tr('受験済み（完了）','Completed'),count.completed,tr('完了した受験が1件以上','At least one completed attempt')],
   ['incomplete',tr('未完了・要確認（照合済み）','Incomplete / review (matched)'),count.incomplete,tr('照合あり・完了なし','Matched result, no completed attempt')],
   ['not-taken',tr('未受験（未照合）','Not taken (unmatched)'),count.notTaken,tr('正規・予備TINとも未照合','No matching regular or spare TIN')]
  ];
  const bar=el('div','student-summary-bar');bar.setAttribute('role','img');bar.setAttribute('aria-label',parts.map(p=>p[1]+': '+fmt(p[2])).join(' / '));
  if(count.total)for(const [kind,label,n] of parts){const segment=el('div','student-segment '+kind);segment.style.width=(100*n/count.total)+'%';segment.title=label+': '+fmt(n);bar.append(segment)}
  const cards=el('div','student-summary-parts');
  for(const [kind,label,n,note] of parts){
   const card=el('div','student-part '+kind),name=el('div','student-part-label',label),value=el('div','student-part-value');
   value.append(el('strong','',fmt(n)),el('span','muted',count.total?(100*n/count.total).toFixed(1)+'%':'—'));
   card.append(name,value,el('small','',note));cards.append(card);
  }
  const equation=el('div','student-summary-equation');parts.forEach(([kind,label,n],i)=>{if(i)equation.append(el('span','student-operator','+'));const term=el('span','student-equation-term '+kind,fmt(n));term.title=label;equation.append(term)});
  equation.append(el('span','student-operator','='),el('strong','',fmt(count.total)),el('span','muted',tr(' 学生数と一致',' Matches total')));
  summary.append(bar,cards,equation);
 }else summary.append(el('p','muted',tr('名簿統合モード：受験状況は受験結果処理で表示します。','Roster consolidation: run test result processing to see the breakdown.')));
 const rc=rosterCountBreakdown(data.roster,data.hasResults?raw.results:null),reconcile=el('div','student-summary roster-reconcile'),rh=el('div','student-summary-heading');
 rh.append(el('div','student-summary-label',tr('名簿行数から学生数への照合','Reconcile roster rows to student count')),el('strong','student-summary-total',fmt(rc.total)),el('span','muted',tr(' 行（統合名簿）',' merged roster rows')));
 reconcile.append(rh);
 const sp=rc.spareBreakdown;
 const rosterParts=[
  ['retained',tr('学生数に算入','Counted student records'),rc.students,tr('科目・クラス・学生証番号ごとに1行','One row per course, class and student ID')],
  ['extra-spare',tr('追加の予備TIN行','Additional spare TIN rows'),rc.extraSpare,tr('同じ学生の2行目以降','Extra rows for the same student')],
  ['extra-other',tr('その他の追加行','Other additional rows'),rc.extraOther,tr('同じ学生の非予備TIN追加行','Extra non-spare rows for the same student')],
  ...(sp?[
   ['blank-other',tr('予備TIN（使用者不明）','Spare TIN (user unidentified)'),sp.blank.unknown,tr('使用形跡あり・報告待ち','Test activity; user report pending')],
   ['blank-spare',tr('予備TIN（未使用）','Spare TIN (no activity found)'),sp.blank.unused,tr('学生証番号なし・使用形跡なし','No student ID or test activity')],
   ['extra-other',tr('予備TIN（要確認）','Spare TIN (review)'),sp.blank.review,tr('学生証番号なし・重複等','No student ID; duplicate or unclear status')]
  ]:[['blank-spare',tr('予備TIN（学生証番号未記入）','Spare TIN (no student ID)'),rc.blankSpare,tr('受験結果処理で使用状況を確認','Run result processing to identify activity')]]),
  ['blank-other',tr('学生証番号なし（その他）','No student ID (other)'),rc.blankOther,tr('記入漏れ等は要確認','Review missing student details')]
 ];
 const rb=el('div','student-summary-bar');rb.setAttribute('role','img');rb.setAttribute('aria-label',rosterParts.map(p=>p[1]+': '+fmt(p[2])).join(' / '));
 if(rc.total)for(const [kind,label,n] of rosterParts){const seg=el('div','student-segment '+kind);seg.style.width=(100*n/rc.total)+'%';seg.title=label+': '+fmt(n);rb.append(seg)}
 const rgrid=el('div','student-summary-parts roster-parts');
 for(const [kind,label,n,note] of rosterParts){const card=el('div','student-part '+kind),value=el('div','student-part-value');value.append(el('strong','',fmt(n)),el('span','muted',rc.total?(100*n/rc.total).toFixed(1)+'%':'—'));card.append(el('div','student-part-label',label),value,el('small','',note));rgrid.append(card)}
 const calculated=rc.total-rc.extraSpare-rc.extraOther-rc.blankSpare-rc.blankOther,ok=calculated===count.total&&rc.students===count.total;
 const eq=el('div','student-summary-equation');eq.append(el('strong','',fmt(rc.total)));
 for(const [kind,label,n] of rosterParts.slice(1)){eq.append(el('span','student-operator','−'));const t=el('span','student-equation-term '+kind,fmt(n));t.title=label;eq.append(t)}
 eq.append(el('span','student-operator','='),el('strong','',fmt(calculated)),el('span',ok?'reconcile-ok':'reconcile-error',ok?tr('✓ 学生数と一致','✓ Matches student total'):tr('不一致：学生別集計 '+fmt(count.total)+' 件','Mismatch: student report '+fmt(count.total))));
 reconcile.append(rb,rgrid,eq,el('p','muted',tr('同一学生に複数行ある場合、正規TIN等の非予備行を優先して1行を学生数に残します。予備TINしかない学生も1人として数えます（該当 '+fmt(rc.studentOnlySpare)+' 件）。学生証番号なしの行は、受験形跡があっても本人確認まで学生数に加えません。','One row is retained per student-course-class, preferring a non-spare row. Students with only spare rows are still counted ('+fmt(rc.studentOnlySpare)+'). Rows without an ID do not count until the student is identified.')));
 const spareCheck=el('div','roster-spare-check');
 spareCheck.append(el('strong','',tr('予備TINの内訳（名簿行数）','Spare TIN breakdown (roster rows)')+' '+fmt(rc.markedSpare)));
 if(sp){
  const categories=[
   ['known','completed',tr('使用者確認済み','User identified'),tr('使用形跡あり・学生証番号あり','Activity and student ID')],
   ['unknown','not-taken',tr('使用者不明','User unidentified'),tr('使用形跡あり・学生証番号なし','Activity but no student ID')],
   ['unused','retained',tr('未使用','No activity found'),tr('使用形跡なし','No test activity in loaded results')],
   ['review','incomplete',tr('要確認','Review'),tr('TIN重複・欠落・不明なStatus等','Duplicate/missing TIN or unclear status')]
  ];
  const cards=el('div','student-summary-parts spare-category-grid');
  for(const [k,color,label,note] of categories){const card=el('div','student-part '+color),value=el('div','student-part-value');value.append(el('strong','',fmt(sp.total[k])),el('span','muted',rc.markedSpare?(100*sp.total[k]/rc.markedSpare).toFixed(1)+'%':'—'));card.append(el('div','student-part-label',label),value,el('small','',note));cards.append(card)}
  spareCheck.append(cards);
  const table=el('table','spare-reconcile-table'),thead=table.createTHead(),head=thead.insertRow();
  [tr('学生数への扱い','Treatment in student count'),...categories.map(x=>x[2]),tr('行数合計','Rows')].forEach(x=>head.append(el('th','',x)));
  const rows=[
   [tr('学生数に算入（予備TINのみの学生）','Counted (student has only spare rows)'),sp.retained,'retained'],
   [tr('追加予備TIN行（学生数から除外）','Extra spare rows (deducted)'),sp.extra,'extra-spare'],
   [tr('学生証番号未記入（学生数から除外）','No student ID (deducted)'),sp.blank,'blank-spare'],
   [tr('予備TIN行数合計','Total spare-marked rows'),sp.total,'total']
  ];
  const body=table.createTBody();
  for(const [label,n,kind] of rows){const r=body.insertRow();r.className=kind==='total'?'spare-total':'';r.append(el('th','',label));for(const k of ['known','unknown','unused','review','total']){const cell=r.insertCell();cell.textContent=fmt(n[k]);if(k==='unknown'&&n[k])cell.className='spare-unconfirmed'}}
  const scroll=el('div','spare-reconcile-scroll');scroll.append(table);spareCheck.append(scroll);
  const consistent=sp.total.total===rc.markedSpare&&sp.retained.total===rc.studentOnlySpare&&sp.extra.total===rc.extraSpare&&sp.blank.total===rc.blankSpare&&categories.reduce((sum,[k])=>sum+sp.total[k],0)===rc.markedSpare;
  const checks=el('div','spare-reconcile-equations');
  const eq1=el('div','student-summary-equation');eq1.append(el('span','muted',tr('全予備TIN行：','All spare rows: ')),el('strong','',categories.map(([k])=>fmt(sp.total[k])).join(' + ')+' = '+fmt(rc.markedSpare)),el('span',consistent?'reconcile-ok':'reconcile-error',consistent?tr('✓ 一致','✓ Matches'):tr('不一致','Mismatch')));
  const eq2=el('div','student-summary-equation');eq2.append(el('span','muted',tr('使用の形跡あり：','Test activity: ')),el('strong','',fmt(sp.total.known)+' + '+fmt(sp.total.unknown)+' = '+fmt(sp.total.known+sp.total.unknown)),el('span','muted',tr('（使用者確認済み ＋ 使用者不明）',' (identified + unidentified)')));
  const eq3=el('div','student-summary-equation');eq3.append(el('span','muted',tr('学生数から差し引く予備TIN行：','Spare rows deducted: ')),el('strong','',fmt(sp.extra.total)+' + '+fmt(sp.blank.total)+' = '+fmt(rc.extraSpare+rc.blankSpare)),el('span','muted',tr('（追加行 ＋ 学生証番号未記入）',' (extra + no ID)')));
  const pending=el('div','spare-pending '+(sp.total.unknown?'reconcile-error':'reconcile-ok'),sp.total.unknown?tr('使用者不明：'+fmt(sp.total.unknown)+' 件 — 担当教員への確認が必要です（目標 0 件）。','Unidentified users: '+fmt(sp.total.unknown)+' — confirm with instructors (target: 0).'):tr('使用者不明：0 件','Unidentified users: 0'));
  checks.append(eq1,eq2,eq3,pending);spareCheck.append(checks);
  spareCheck.append(el('small','',tr('使用者確認済みは使用形跡があり、学生証番号が登録されている行です。未使用は読み込んだ結果に使用の形跡がないことを示し、未報告の結果までは判定できません。学生証番号が登録済みでも未使用の行は未使用に含みます。重複・欠落等は要確認です。','Identified means activity with a registered student ID. No activity found means no evidence in the loaded results, not proof of non-use. Registered rows without activity are included there. Duplicate or missing TINs and unclear statuses require review.')));
 }else spareCheck.append(el('small','',tr('受験結果処理で4区分の使用状況を表示します。','Run test result processing to see the four activity categories.')));
 reconcile.append(spareCheck);
 const diagnostics=el('div','student-diagnostics'),label=el('div','student-diagnostics-label',tr('参考・確認用件数（学生数の照合式には加えない）','Reference and review counts (not added to student reconciliation)'));
 const items=[
  [tr('TIN使用者未確認','Unconfirmed TIN users'),data.hasResults?new Set(data.unknown.map(r=>r.tin)).size:null,tr('TIN件数','TINs')],
  [tr('要確認一覧','Review items'),data.issues.length,tr('指摘件数・重複あり','Issue count; overlaps possible')]
 ];
 const grid=el('div','student-diagnostic-grid');for(const [title,n,note] of items){const cell=el('div','student-diagnostic');cell.append(el('span','',title),el('strong','',n===null?'—':fmt(n)),el('small','',note));grid.append(cell)}
 diagnostics.append(label,grid);
 if(data.hasResults){
  const u=unknownTINBreakdown(data.roster,data.unknown),uBlock=el('div','roster-spare-check'),uGrid=el('div','student-diagnostic-grid unknown-breakdown');
  uBlock.append(el('strong','',tr('TIN使用者未確認一覧の内訳（異なるTINの件数）','Unconfirmed users (distinct TINs)')+' '+fmt(u.total)));
  for(const [title,n] of [[tr('名簿内の予備TIN','Spare TIN in roster'),u.spare],[tr('名簿内のその他TIN','Other TIN in roster'),u.other],[tr('名簿外TIN','TIN outside roster'),u.outside],[tr('名簿TIN重複','Duplicate roster TIN'),u.ambiguous]]){const card=el('div','student-diagnostic');card.append(el('span','',title),el('strong','',fmt(n)));uGrid.append(card)}
  const eq=el('div','student-summary-equation');eq.append(el('strong','',[u.spare,u.other,u.outside,u.ambiguous].map(fmt).join(' + ')+' = '+fmt(u.total)),el('span','reconcile-ok',tr('✓ 一覧件数と一致','✓ Matches list count')));
  uBlock.append(uGrid,eq,el('small','',tr('この一覧はTIN単位です。名簿外TINには名簿行がないため、学生数への照合式には加えません。重複TINは要確認です。','This list counts distinct TINs. TINs outside the roster have no roster row and cannot be included in the student-count equation. Review duplicates.')));diagnostics.append(uBlock);
 }
 root.replaceChildren(summary,reconcile,diagnostics);
}
function render(){
 if(!data)return;
 renderResultSummary();
 document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.textContent=tr(...names[b.dataset.tab])+(b.dataset.tab==='unknown'&&data.hasResults?' ('+new Set(data.unknown.map(r=>r.tin)).size+')':b.dataset.tab==='spare'&&data.hasResults?' ('+data.spare.filter(r=>r.used).length+')':b.dataset.tab==='notTaken'&&data.hasResults?' ('+data.notTaken.length+')':'');if(['unknown','spare','notTaken','allResults','analysis'].includes(b.dataset.tab))b.hidden=!data.hasResults});
 const isAnalysis=tab==='analysis';
 $('notTakenNotice').hidden=tab!=='notTaken';$('notTakenNotice').textContent=tr('正規・予備TINのいずれにも受験結果が照合されない学生のみ（科目・クラス・学生証番号単位）。Statusや得点の有無にかかわらず、照合済みの学生は除外します。TIN未登録や使用者未確認の予備TINがある場合は、未受験の確定前に要確認一覧も確認してください。','Only student-course-class records with no matching result for any regular or spare TIN. Matched students are excluded regardless of status or score. Review missing TINs and unidentified spare TIN users before confirming nonattendance.');
 $('spareNotice').hidden=tab!=='spare';$('spareNotice').textContent=tr('備考欄で識別した予備TIN: ','Spare TINs identified by remarks: ')+data.spareMarked+tr(' 件 / 使用の形跡あり: ',' / With test activity: ')+data.spare.filter(r=>r.used).length+tr(' 件 / 割当・要確認を含む一覧: ',' / Listed assignments and review rows: ')+data.spare.length+tr(' 件。未割当・未使用は一覧から除外します。',' . Unassigned unused TINs are omitted.')+(!data.spareMarked?tr(' 備考欄に所定の予備TIN表記が見つかりません。学生名簿の備考欄を確認してください。',' No spare markers found. Check the student roster remarks.'): '');
 $('analysisPanel').hidden=!isAnalysis;$('columns').hidden=isAnalysis;$('tableWrap').hidden=isAnalysis;$('search').hidden=isAnalysis;$('incompleteWrap').hidden=tab!=='students';$('shown').hidden=isAnalysis;
 if(isAnalysis){updateAnalysisSection();return}
 const [headers,row]=schema(tab),q=key($('search').value).toLowerCase(),g=$('filter').value,t=$('teacher').value;
 const subset=data[tab].filter(r=>(!g||group(r)===g)&&(!t||tab==='classes'||s(r.teacher).split(' / ').includes(t))&&(!q||row(r).some(x=>key(x).toLowerCase().includes(q)))&&(!($('incomplete').checked&&tab==='students'&&data.hasResults)||!r.count||!!r.flags));
 const visible=visibleColumns(headers);renderColumns(headers);
 const table=$('table');table.replaceChildren();
 const hd=table.createTHead().insertRow();visible.forEach(i=>{const th=document.createElement('th');th.textContent=headers[i];hd.append(th)});
 const body=table.createTBody();for(const r of subset){const line=body.insertRow();if(r.flags&& !r.flags.startsWith('未使用')&&!r.flags.startsWith('Spare'))line.className='warn';const values=row(r);visible.forEach(i=>{line.insertCell().textContent=values[i]??''})}
 $('shown').textContent=subset.length+' / '+data[tab].length;
 $('log').textContent=logs.map(x=>x.f+' / '+x.sh+' : '+(x.skip?tr('ヘッダーなし・スキップ','Skipped: no header'):x.empty?tr('データなし','No records'):tr('ヘッダー行 ','Header row ')+x.row+' / '+x.count)).join('\n');
}
function safeSheet(n,wb){const base=s(n).replace(/[:\\\/?*\[\]]/g,'_').slice(0,31)||'Sheet';let name=base,i=2;while(wb.SheetNames.some(x=>x.toLowerCase()===name.toLowerCase())){const suf='_'+i++;name=base.slice(0,31-suf.length)+suf}return name}
function exportColumns(t,headers){const hidden=hiddenColumns(t,headers,exportChoices);return headers.map((_,i)=>i).filter(i=>!hidden.has(i))}
function renderExportColumns(){
 const types=data.hasResults?['students','notTaken','rows','roster','spare','unknown','allResults','issues','classes']:['roster','issues'];
 options($('exportType'),types.map(t=>[t,tr(...names[t])]),false);
 const t=$('exportType').value,[headers]=schema(t),hidden=hiddenColumns(t,headers,exportChoices),el=$('exportColumnChoices');
 exportChoices.set(t,hidden);el.replaceChildren();
 headers.forEach((name,i)=>{
  const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=!hidden.has(i);
  check.onchange=()=>{if(!check.checked&&exportColumns(t,headers).length===1){check.checked=true;return}if(check.checked)hidden.delete(i);else hidden.add(i)};
  label.append(check,document.createTextNode(name));el.append(label);
 });
 $('exportAll').onclick=()=>{exportChoices.set(t,new Set());renderExportColumns()};
 $('exportDefault').onclick=()=>{exportChoices.delete(t);renderExportColumns()};
 $('exportFromScreen').onclick=()=>{exportChoices.set(t,new Set(hiddenColumns(t,headers,columnChoices)));renderExportColumns()};
}
function append(wb,t,rows,name,teacherOnly=false){
 const [heads,row]=schema(t);
 const cols=teacherOnly&&t==='students'?exportColumns(t,heads).filter(i=>defaultColumns('students',heads).includes(i)):exportColumns(t,heads);
 if(!cols.length)throw Error(tr('教員配布用の成績処理列を1つ以上選択してください。','Select at least one grading column for instructor distribution.'));
 const headers=cols.map(i=>heads[i]),values=rows.map(r=>{const v=row(r);return cols.map(i=>v[i])});
 const ws=XLSX.utils.aoa_to_sheet([headers,...values]);ws['!cols']=headers.map((x,i)=>({wch:Math.min(45,Math.max(12,s(x).length+3,...values.slice(0,100).map(v=>s(v[i]).length+2)))}));
 ws['!autofilter']={ref:ws['!ref']};
 if(teacherOnly&&t==='students'){
  const note=tr('受験履歴あり: '+gradeSettings.matched+'点 (未受験以外のエラーも含む)、受験履歴なし: '+gradeSettings.unmatched+'点','Test record present: '+gradeSettings.matched+' points (including errors other than not taking the test); no test record: '+gradeSettings.unmatched+' points');
  const r=values.length+1;
  XLSX.utils.sheet_add_aoa(ws,[[note]],{origin:{r,c:0}});
  if(headers.length>1)ws['!merges']=[{s:{r,c:0},e:{r,c:headers.length-1}}];
  const width=ws['!cols'].reduce((sum,c)=>sum+c.wch,0),needed=Array.from(note).reduce((n,c)=>n+(/[^\x00-\x7f]/.test(c)?2:1),0)+4;
  if(width<needed)ws['!cols'][0].wch+=needed-width;
 }
 XLSX.utils.book_append_sheet(wb,ws,safeSheet(name||tr(...names[t]),wb))
}
function workbook(g=null,onlyRoster=false){
 const wb=XLSX.utils.book_new();for(const t of onlyRoster?['roster','issues']:data.hasResults?['students','notTaken','rows','roster','spare','unknown','allResults','issues','classes']:['roster','issues']){
  append(wb,t,data[t].filter(r=>g===null||group(r)===g));
 }return wb;
}
function classReportType(){return data.hasResults?'students':'roster'}
function appendClassReport(wb,g,name){
 const t=classReportType();
 append(wb,t,data[t].filter(r=>group(r)===g),name,data.hasResults);
}
function classWorkbook(g){
 const wb=XLSX.utils.book_new();appendClassReport(wb,g);return wb;
}
const cleanFile=x=>s(x).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,100)||'class';
function classFilenames(groups,roster){
 const used=new Set(['review_all.xlsx','versant_all.xlsx','merged_roster.xlsx']),out=new Map();
 const clean=x=>s(x).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,80)||'Unknown';
 for(const [g] of groups){
  const rows=roster.filter(r=>group(r)===g);
  const names=[...new Set(rows.map(r=>s(r.teacher)).filter(Boolean))].sort();
  const teacher=clean(names.length?names.join('_'):tr('担当教員未設定','Unknown instructor'));
  const cls=clean(s(rows[0]?.cls)||tr('クラス未設定','Unknown class'));
  const stem=teacher+'_'+cls;
  let filename=stem+'_versant.xlsx',i=2;
  while(used.has(filename.toLowerCase()))filename=stem+'_'+i+++'_versant.xlsx';
  used.add(filename.toLowerCase());out.set(g,filename);
 }return out;
}
function saveBlob(blob,name){const a=document.createElement('a');const url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)}
async function download(){
 if(!data)return;const mode=$('mode').value;
 if(mode==='notTaken'){if(!data.hasResults)throw Error(tr('受験結果処理を実行してください','Run test result processing first'));const wb=XLSX.utils.book_new();append(wb,'notTaken',data.notTaken);XLSX.writeFile(wb,'Versant_Not_Taken.xlsx');return}
 if(mode==='spare'){if(!data.hasResults)throw Error(tr('受験結果処理を実行してください','Run test result processing first'));const wb=XLSX.utils.book_new();append(wb,'spare',data.spare);XLSX.writeFile(wb,'Versant_Spare_TIN_Users.xlsx');return}
 if(mode==='all'||mode==='roster'){XLSX.writeFile(workbook(null,mode==='roster'),mode==='roster'?'Merged_Roster.xlsx':'Versant_All.xlsx');return}
 const groups=[...new Map(data.roster.map(r=>[group(r),groupName(r)]))],filenames=classFilenames(groups,data.roster);
 if(mode==='class'){const g=$('classOut').value;XLSX.writeFile(classWorkbook(g),filenames.get(g)||'versant.xlsx');return}
 if(mode==='sheets'){const wb=XLSX.utils.book_new();for(const [g,name] of groups)appendClassReport(wb,g,name+'_'+tr(...names[classReportType()]));XLSX.writeFile(wb,'Versant_By_Class.xlsx');return}
 if(mode==='zip'){if(!window.JSZip)throw Error(tr('ZIPライブラリを読み込めません','ZIP library unavailable'));const zip=new JSZip();for(const [g] of groups)zip.file(filenames.get(g),XLSX.write(classWorkbook(g),{bookType:'xlsx',type:'array'}));saveBlob(await zip.generateAsync({type:'blob'}),'Versant_By_Class.zip')}
}
function localize(){
 document.documentElement.lang=lang;document.querySelectorAll('[data-ja]').forEach(el=>{el.textContent=tr(el.dataset.ja,el.dataset.en)});
 $('search').placeholder=tr('氏名・学生証番号・TINなど','Name, student ID, TIN...');
 $('lang').value=lang;$('gradeMessage').textContent='';updateMode();if(raw){rerun();setup()}else cmRender(); 
}
function taskMode(){return document.querySelector('[name=taskMode]:checked').value}
function updateMode(){
 const merge=taskMode()==='merge';
 $('resultBox').hidden=merge;$('gradeSettings').hidden=merge;
 $('rosterTitle').textContent=merge?tr('先生から回収した名簿（予備TIN記入済み）','Returned class rosters (spare TIN details included)'):tr('学生名簿（予備TIN記入済み）','Student roster (spare TIN details included)');
}
document.querySelectorAll('[name=taskMode]').forEach(el=>el.onchange=()=>{$('reset').click();const isMerge=taskMode()==='merge';document.querySelector('[name=sourceMode][value="'+(isMerge?'files':'sheets')+'"]').checked=true;$('roster').multiple=isMerge;updateMode()});
$('lang').onchange=()=>{lang=$('lang').value;localize()};
document.querySelectorAll('[name=sourceMode]').forEach(el=>el.onchange=()=>{$('roster').value='';$('roster').multiple=document.querySelector('[name=sourceMode]:checked').value==='files'});
$('run').onclick=async()=>{const b=$('run');b.disabled=true;$('out').hidden=true;raw=null;data=null;logs=[];$('msg').textContent=tr('読み込み中','Reading files');try{
 if(!window.XLSX)throw Error(tr('Excelライブラリを読み込めません。通信を確認してください','Excel library unavailable; check connection'));
 const merge=taskMode()==='merge';
 const rosterEl=$('roster'),resultEl=$('result');
 if(!rosterEl||(!merge&&!resultEl))throw Error(tr('画面と処理プログラムのバージョンが一致していません。ページを再読み込みしてください。','The page and script versions do not match. Reload this page.'));
 const rosterFiles=Array.from(rosterEl.files||[]),resultFiles=merge?[]:Array.from(resultEl.files||[]);
 if(!rosterFiles.length)throw Error(tr('学生名簿を選択してください','Select a student roster'));
 if(!merge&&!resultFiles.length)throw Error(tr('Versant受験結果を選択してください','Select Versant test results'));
 const input=await readFiles(rosterFiles,'roster'),base=merge?[]:input,extra=merge?input:[],results=merge?[]:await readFiles(resultFiles,'result');

 if(!base.length&&!extra.length)throw Error(tr('学生名簿を選択してください','Select a student roster'));
 raw={base,extra,results,hasResults:!merge};columnChoices.clear();exportChoices.clear();rerun();tab=raw.hasResults?'students':'roster';$('mode').value=merge?'roster':'all';$('mode').onchange();setup();$('msg').textContent=tr('処理完了','Complete');
 }catch(e){$('msg').textContent=e.message;raw=null;data=null}finally{b.disabled=false}};
$('reset').onclick=()=>{for(const id of ['roster','result','search'])$(id).value='';raw=null;data=null;logs=[];$('out').hidden=true;$('msg').textContent='';$('table').replaceChildren();$('stats').replaceChildren();$('log').textContent='';$('filter').replaceChildren();$('teacher').replaceChildren();$('classOut').replaceChildren();$('incomplete').checked=false;cmRender()};
document.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>{tab=el.dataset.tab;render()});
for(const id of ['filter','teacher','incomplete'])$(id).onchange=render;$('search').oninput=render;
$('exportType').onchange=renderExportColumns;
$('mode').onchange=()=>{$('classOut').hidden=$('mode').value!=='class'};
$('download').onclick=async()=>{const b=$('download');b.disabled=true;try{await download()}catch(e){$('msg').textContent=e.message}finally{b.disabled=false}};
function applyGradeSettings(){
 const matched=$('gradeMatched'),unmatched=$('gradeUnmatched');
 if(!matched.validity.valid||!unmatched.validity.valid||!Number.isFinite(matched.valueAsNumber)||!Number.isFinite(unmatched.valueAsNumber)){
  $('gradeMessage').textContent=tr('0以上の数値を入力してください。未適用です。','Enter nonnegative numbers. Changes not applied.');return false;
 }
 gradeSettings={matched:matched.valueAsNumber,unmatched:unmatched.valueAsNumber};
 $('gradeMessage').textContent=tr('設定を反映しました。','Settings applied.');
 if(raw){rerun();render()}return true;
}
$('gradeApply').onclick=applyGradeSettings;
$('gradeDefault').onclick=()=>{$('gradeMatched').value='10';$('gradeUnmatched').value='0';applyGradeSettings()};
for(const id of ['gradeMatched','gradeUnmatched'])$(id).oninput=()=>{$('gradeMessage').textContent=tr('変更後は「適用」を押してください。','Click Apply to use the new values.')};
function updateAnalysisSection(){
 const v=$('analysisSection').value;
 for(const [k,id] of [['distribution','distributionPanel'],['strength','strengthPanel'],['comparison','comparisonPanel'],['relationships','relationshipPanel'],['benchmark','benchmarkPanel'],['inference','inferencePanel'],['faculty','facultyPanel']])$(id).hidden=v!==k;
 $('statMetricWrap').hidden=v!=='distribution';$('statDetailWrap').hidden=['comparison','inference'].includes(v);$('radarOutlierWrap').hidden=!['comparison','benchmark'].includes(v);renderAnalysis();
}
$('analysisSection').onchange=updateAnalysisSection;
$('cmResetAnalysisFilters').onclick=()=>{for(const id of ['filter','teacher','statLevel','statMajor','statDelivery'])$(id).value='';renderAnalysis()};
for(const id of ['statMetric','statMode','statGroup','statDetail','statDelivery','statBin','heatMode','heatContrast','heatNumbers','heatWeak','profileDrill','scatterX','scatterY','profileTarget','benchPercent','benchQuantile','benchCorrGroup','benchCorrX','benchCorrY','inferCorrection','inferDisplay','inferMetric','inferContrast','inferOutliers','radarOutliers','facultyGoal','facultyClassMetric','statLevel','statMajor'])$(id).onchange=renderAnalysis;
for(const [id,chart] of [['profileBarsExport','profileBars'],['profileZExport','profileZ'],['profileRadarExport','profileRadar'],['profileBoxesExport','profileBoxes'],['profileScatterExport','profileScatter'],['profileTargetExport','profileTargetPlot'],['benchRadarExport','benchRadar'],['benchGapExport','benchGap'],['benchQuartileExport','benchQuartile'],['facultyDistributionExport','facultyDistribution'],['facultyAttainmentExport','facultyAttainment'],['facultyGapExport','facultyGap'],['facultyClassChartExport','facultyClassChart']])$(id).onclick=()=>exportChart(chart);
$('statExport').onclick=exportAnalysis;$('verificationExport').onclick=exportVerification;$('statBoxExport').onclick=()=>exportChart('statBox');$('statHistExport').onclick=()=>exportChart('statHist');
cmInit();localize();
