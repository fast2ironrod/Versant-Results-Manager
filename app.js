
let lang='ja', data=null, raw=null, tab='students', logs=[];
let gradeSettings={matched:10,unmatched:0};
const tr=(ja,en)=>lang==='ja'?ja:en, $=id=>document.getElementById(id);
const aliases={no:['No.','No'],tin:['TIN(Test Identification Number)','Test Identification Number','TIN'],course:['開設科目名称','科目名','科目','Course','Course Name'],cls:['授業クラス','クラス','Class'],teacher:['成績担当教員_氏名','担当教員','教員名','Teacher','Instructor'],id:['学生証番号','学籍番号','学生番号','Student ID','Student Number'],name:['学生_氏名','学生氏名','氏名','Student Name','Name'],note:['備考','Notes','Remarks'],status:['Status'],date:['Completion Date'],overall:['Overall']};
Object.assign(aliases,Object.fromEntries(resultColumns.map(([k,label])=>[k,[label]])));
const col=(row,k)=>row.findIndex(v=>aliases[k].some(a=>h(a)===h(v)));
async function readFiles(files,kind,importLogs=logs){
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
   if(row===undefined){importLogs.push({f:f.name,sh,skip:true});continue}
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
   count+=out.length-start;importLogs.push({f:f.name,sh,row:row+1,count:out.length-start});
  }
  if(!found)throw Error(f.name+': '+tr('必要なヘッダーが見つかりません','Required headers not found'));
  if(!count)importLogs.push({f:f.name,sh:'',empty:true});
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
function renderDetailedResultSummary(target){
 const x=unifiedCountBreakdown(data.roster,data.students,data.hasResults?raw.results:null),fmt=n=>Number(n).toLocaleString(lang==='ja'?'ja-JP':'en-US');
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
 const summary=el('div','student-summary unified-summary'),head=el('div','student-summary-heading');
 head.append(el('div','student-summary-label',tr('学生数・受験状況・TIN照合','Student count, test status and TIN reconciliation')),el('span','muted',tr('全体（絞り込み前）','Before filters')));
 summary.append(head);
 const columns={regular:tr('非予備TIN行','Non-spare rows'),spare:tr('予備TIN行','Spare rows'),known:tr('使用者確認済み','User identified'),unknown:tr('使用者不明','User unidentified'),unused:tr('未使用','No activity found'),review:tr('要確認','Review')};
 const rowLabels={completed:tr('受験済み（完了）','Completed'),incomplete:tr('受験未完了（TIN照合済み）','Incomplete (matched)'),notTaken:tr('未受験（未照合）','Not taken (unmatched)'),unclassified:tr('学生集計との不一致','Unclassified'),registered:tr('学生数に算入','Counted students'),extra:tr('同一学生の追加行','Additional rows for same student'),blank:tr('学生証番号未記入の行','Rows with no student ID')};
 const table=el('table','unified-count-table'),thead=table.createTHead(),h1=thead.insertRow(),h2=x.hasResults?thead.insertRow():null;
 const addHead=(row,label,span=1,depth=1)=>{const th=el('th','',label);th.colSpan=span;th.rowSpan=depth;row.append(th);return th};
 addHead(h1,tr('区分','Category'),1,x.hasResults?2:1);
 addHead(h1,columns.regular,1,x.hasResults?2:1);
 if(x.hasResults){addHead(h1,tr('予備TIN行の内訳','Spare TIN rows'),4);for(const k of x.columns.slice(1))addHead(h2,columns[k])}else addHead(h1,columns.spare);
 addHead(h1,tr('合計','Total'),1,x.hasResults?2:1).className='unified-total-col';
 const body=table.createTBody();
 const row=(label,v,cls='',note='')=>{const r=body.insertRow();r.className=cls;const name=el('th','',label);name.scope='row';if(note)name.append(el('small','unified-row-note',note));r.append(name);
  for(const k of [...x.columns,'total']){const td=r.insertCell();td.textContent=fmt(v[k]);if(k==='total')td.classList.add('unified-total-col');if(k==='unknown'&&v[k])td.classList.add('spare-unconfirmed');if(!v[k])td.classList.add('zero-count')}
  return r;
 };
 const groupTitle=label=>{const r=body.insertRow();r.className='unified-section';const th=el('th','',label);th.colSpan=x.columns.length+2;r.append(th)};
 groupTitle(tr('① 学生数に算入（1学生・科目・クラスにつき1行）','① Counted: one row per student-course-class'));
 for(const k of x.includedKeys){if(k==='unclassified'&&!x.rows[k].total)continue;row(rowLabels[k],x.rows[k],'unified-detail '+k)}
 row(tr('学生数 小計','Student subtotal'),x.included,'unified-student-total');
 groupTitle(tr('② 学生数に算入しない名簿行','② Roster rows excluded from student count'));
 row(rowLabels.extra,x.rows.extra,'unified-detail',tr('重複する学生の2行目以降','Second and subsequent rows'));
 row(rowLabels.blank,x.rows.blank,'unified-detail',tr('使用者不明・未使用の予備TIN等','Includes unidentified or unused spares'));
 row(tr('除外行 小計','Excluded rows subtotal'),x.excluded,'unified-subtotal');
 row(tr('統合名簿 総行数（①＋②）','Merged roster total (① + ②)'),x.total,'unified-grand-total');
 const scroll=el('div','unified-scroll');scroll.append(table);summary.append(scroll);
 const check=el('div','unified-checks');
 const equation=(label,values,target,ok)=>{const r=el('div','student-summary-equation');r.append(el('span','muted',label),el('strong','',values+' = '+fmt(target)),el('span',ok?'reconcile-ok':'reconcile-error',ok?tr('✓ 一致','✓ Matches'):tr('不一致','Mismatch')));check.append(r)};
 equation(tr('名簿総行数 − 除外行 ＝ 学生数：','Roster rows − excluded = students: '),fmt(x.total.total)+' − '+fmt(x.excluded.total),data.students.length,x.consistent);
 if(x.hasResults){
  equation(tr('受験状況の合計：','Student status total: '),['completed','incomplete','notTaken'].map(k=>fmt(x.rows[k].total)).join(' + '),data.students.length,x.consistent);
  const spareTotal=x.columns.slice(1).reduce((n,k)=>n+x.total[k],0);
  equation(tr('予備TIN行の合計：','Spare row total: '),x.columns.slice(1).map(k=>fmt(x.total[k])).join(' + '),data.roster.filter(isSpareTIN).length,spareTotal===data.roster.filter(isSpareTIN).length);
  check.append(el('p','spare-pending '+(x.total.unknown?'reconcile-error':'reconcile-ok'),x.total.unknown?tr('予備TIN（使用者不明）：'+fmt(x.total.unknown)+' 件 — 担当教員への確認が必要です（目標 0 件）。','Unidentified spare TIN users: '+fmt(x.total.unknown)+' — confirm with instructors (target: 0).'):tr('予備TIN（使用者不明）：0 件','Unidentified spare TIN users: 0')));
 }
 summary.append(check,el('small','unified-note',tr('①は学生の全TINから受験状況を判定し、非予備行を優先して代表1行を残しています。横のTIN内訳はその代表行または除外行の分類です。例えば予備TINで完了した学生でも正規TIN行があれば①の非予備TIN列に計上し、使用済み予備TIN行は②に計上します。未使用は読み込んだ結果に使用形跡がないことを指します。','Student status in ① uses all TINs; one representative row is retained, preferring non-spare. The columns classify that row or excluded rows. A student completing a spare TIN may be counted under non-spare in ①, with the used spare row in ②. No activity found refers only to loaded results.')));
 const details=el('details','unified-diagnostics'),label=el('summary','',tr('その他の確認事項（学生数には加えない）','Other review counts (not added to student count)'));details.append(label);
 if(data.hasResults){const u=unknownTINBreakdown(data.roster,data.unknown);
 details.append(el('p','',tr('TIN使用者未確認：','Unconfirmed TIN users: ')+fmt(u.total)+tr(' 件 ＝ 名簿内予備 ',' = roster spare ')+fmt(u.spare)+tr(' ＋ 名簿内その他 ',' + roster other ')+fmt(u.other)+tr(' ＋ 名簿外 ',' + outside roster ')+fmt(u.outside)+tr(' ＋ 重複 ',' + duplicate ')+fmt(u.ambiguous)));
 }
 details.append(el('p','muted',tr('要確認一覧：','Review issues: ')+fmt(data.issues.length)+tr(' 件（指摘件数。学生・TINと重複するため合計には加えません。）',' (issue count; may overlap student/TIN counts.)')));
 summary.append(details);target.replaceChildren(summary);
}
function renderResultSummary(){
 const root=$('stats'),wasOpen=!!root.querySelector('.compact-details')?.open,x=unifiedCountBreakdown(data.roster,data.students,data.hasResults?raw.results:null),v=compactCountBreakdown(x),fmt=n=>Number(n).toLocaleString(lang==='ja'?'ja-JP':'en-US');
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
 const summary=el('div','student-summary compact-summary'),head=el('div','student-summary-heading');
 head.append(el('div','student-summary-label',tr('学生数の照合','Student count reconciliation')),el('span','muted',tr('全体（絞り込み前）','Before filters')));summary.append(head);
 const formula=el('div','compact-formula'),term=(label,n,unit,kind)=>{const e=el('div','compact-term '+kind),num=el('div','compact-number');num.append(el('strong','',fmt(n)),el('span','compact-unit',unit));e.append(el('div','compact-term-label',label),num);return e};
 formula.append(term(tr('TIN総数（名簿行数）','TIN total (roster rows)'),x.total.total,tr('行',' rows'),'roster'),el('span','compact-operator','−'),term(x.excluded.regular===0&&x.included.total===x.included.regular?tr('予備TIN数','Spare TIN count'):tr('予備TIN等の除外行','Excluded rows (spares etc.)'),x.excluded.total,tr('行',' rows'),'excluded'),el('span','compact-operator','＝'),term(tr('学生数','Students'),data.students.length,tr('人',''),'students'),el('span',x.consistent&&v.excludedOK?'reconcile-ok':'reconcile-error',x.consistent&&v.excludedOK?tr('✓ 一致','✓ Matches'):tr('不一致','Mismatch')));summary.append(formula);
 const labels={
  completed:[tr('受験済み（完了）','Completed'),'done'],
  incomplete:[tr('受験未完了（照合済み）','Incomplete (matched)'),'warn'],
  notTaken:[tr('受験履歴未確認（未照合）','Test history unconfirmed (unmatched)'),'danger'],
  unclassified:[tr('学生集計との不一致','Unclassified'),'danger'],
  registered:[tr('学生数に算入','Counted students'),''],
  extraSpare:[tr('追加行（予備TIN）','Extra spare rows'),''],
  extraOther:[tr('追加行（その他）','Extra other rows'),''],
  blankUnknown:[tr('使用者不明の予備TIN','Unidentified spare TIN'),'danger'],
  blankUnused:[tr('未使用の予備TIN（IDなし）','Unused spare (no ID)'),''],
  blankReview:[tr('要確認の予備TIN（IDなし）','Spare review (no ID)'),'warn'],
  blankSpare:[tr('予備TIN（IDなし）','Spare (no ID)'),''],
  blankOther:[tr('学生証番号なし（その他）','Other rows without ID'),'warn'],
  known:[tr('使用者確認済み','User identified'),'done'],
  unknown:[tr('使用者不明','User unidentified'),'danger'],
  unused:[tr('未使用','No activity found'),''],
  review:[tr('要確認','Review'),'warn'],
  spareRegistered:[tr('学生証番号あり','ID registered'),'']
 };
 const retry=x.hasResults?retryWorkflow(data.roster,data.students,raw.results):null,merged=mergedExclusionBreakdown(x);
 const grid=el('div','compact-group-grid simple-summary-grid');
 const section=(title,n,unit,kind)=>{const box=el('section','compact-group '+kind),top=el('div','compact-group-top'),total=el('div','compact-group-total');total.append(el('strong','',fmt(n)),el('span','compact-unit',unit));top.append(el('div','compact-group-label',title),total);box.append(top);grid.append(box);return box};
 const row=(label,n,cls='',child=false)=>{const r=el('div','compact-list-row '+cls+(n===0?' zero':'')+(child?' simple-child':'')),num=el('div','compact-list-num');num.append(el('strong','',fmt(n)));r.append(el('span','compact-list-label',label),num);return r};
 const rate=(r,label,value,n,total,unit=tr('人',' students'))=>{const info=el('div','inline-retry-rate');info.append(el('span','',label),el('strong','',value===null?'—':value.toFixed(1)+'%'),el('small','',fmt(n)+' / '+fmt(total)+unit));r.append(info);return r};
 const eq=(values,total,ok)=>{const r=el('div','compact-group-equation');r.append(el('span','',values.map(fmt).join(' + ')+' = '+fmt(total)),el('span',ok?'reconcile-ok':'reconcile-error',ok?'✓':tr('不一致','Mismatch')));return r};
 const students=section(tr('① 学生数の内訳','① Students'),data.students.length,tr('人',' students'),'students'),sl=el('div','compact-list');
 const doneGroup=el('div','student-status-group done-group'),pendingGroup=el('div','student-status-group pending-group');
 if(retry){
  const completedRows=[[tr('初回TINで完了','Completed on initial TIN'),retry.initialCompleted,'done'],[tr('予備TINで完了','Recovered on spare TIN'),retry.recovered,'done'],...(retry.completionReview?[[tr('完了経路要確認','Completion route review'),retry.completionReview,'warn']]:[])];
  const unconfirmedRows=v.students.filter(([k])=>k!=='completed').map(([k,n])=>[labels[k][0],n,labels[k][1]]);
  const done=x.rows.completed.total,unconfirmed=unconfirmedRows.reduce((n,r)=>n+r[1],0);
  doneGroup.append(rate(row(tr('受験完了（本人確認済み）','Completed (student identified)'),done,'done'),tr('最終完了率','Final completion rate'),retry.finalRate,done,retry.students));
  for(const [i,[label,n,cls]] of completedRows.entries()){
   const r=row(label,n,cls,true);
   if(i===0)rate(r,tr('初回完了率','Initial completion rate'),retry.initialRate,retry.initialCompleted,retry.students);
   if(i===1)rate(r,tr('再受験完了率（本人特定済み）','Recovery rate (identified students)'),retry.recoveryRate,retry.recovered,retry.retryEligible);
   doneGroup.append(r);
  }
  pendingGroup.append(row(tr('受験完了未確認','Completion not yet confirmed'),unconfirmed,'danger'));
  const pendingCounts=pendingRetryBreakdown(data.roster,data.students,raw.results);
  for(const [key,n] of v.students.filter(([k])=>k!=='completed')){
   const [label,cls]=labels[key];
   pendingGroup.append(row(label,n,cls,true));
   const b=pendingCounts[key];if(!b)continue;
   const sub=el('div','pending-retry-detail');
   const items=[['initialOnly',tr('初回TINのみ配布','Initial TIN only')],['registered',tr('予備TIN配布済み・再受験履歴なし','Spare allocated; no retest activity')],['retried',tr('予備TINで再受験・未完了','Retested on spare; incomplete')]];
   for(const [k,l] of items)if(k!=='retried'||key==='incomplete'||b[k])sub.append(row(l,b[k],k==='retried'?'warn':'',true));
   if(b.review)sub.append(row(tr('予備TIN要確認','Spare TIN review'),b.review,'warn',true));
   if(b.total!==n||b.retried+b.registered+b.initialOnly+b.review!==n)sub.append(el('small','reconcile-error',tr('内訳不一致','Breakdown mismatch')));
   pendingGroup.append(sub);
  }
  pendingGroup.append(el('small','compact-reference',tr('「初回TINのみ配布」は本人に紐付く予備TIN登録がない学生の暫定分類です。使用者不明の予備TINは本人特定後に反映します。','Initial TIN only is provisional when no spare TIN is registered to the student. Unidentified spare records are reflected after matching.')));
  sl.append(doneGroup,pendingGroup);
  students.append(sl,eq([done,unconfirmed],data.students.length,v.studentsOK&&done+unconfirmed===data.students.length&&completedRows.reduce((n,r)=>n+r[1],0)===done));
 }else{
  sl.append(row(tr('学生数に算入','Counted students'),data.students.length));
  students.append(sl,eq([data.students.length],data.students.length,v.studentsOK));
 }
 const spare=section(tr('② 予備TINの内訳','② Spare TINs'),merged.spareTotal,tr('件',' rows'),'spare'),tl=el('div','compact-list');
 if(retry){
  const d=spareAllocationSummary(data.roster,raw.results);
  const pending=el('div','student-unknown-reference '+(d.unknownUser?'pending':'clear'));
  const title=el('div','student-unknown-heading');
  title.append(el('span','',tr('参考：受験履歴あり・使用者不明','Reference: test activity, user unidentified')));
  const count=el('div','student-unknown-count');count.append(el('strong','',fmt(d.unknownUser)),el('small','',tr('件',' TIN rows')));title.append(count);pending.append(title);
  const sub=el('div','student-spare-sub');
  for(const [l,n] of [[tr('再受験完了','Retest completed'),retry.unknownCompletedTIN],[tr('再受験未完了','Retest incomplete'),retry.unknownIncompleteTIN]]){
   const b=el('div','student-spare-cell');b.append(el('span','',l),el('strong','',fmt(n)));sub.append(b);
  }
  pending.append(sub,el('small','compact-reference',tr('既存学生の再受験記録（件数）です。本人特定後に学生の受験状況を更新します。学生数の合計には加算しません。','Retest records of existing students (TIN rows). Student status is updated after identification; these rows are not added to student totals.')));
  if(d.unknownUser){const b=el('button','compact-link',tr('使用者未確認一覧','Unconfirmed users'));b.type='button';b.onclick=()=>{tab='unknown';render()};pending.append(b)}
  pendingGroup.append(pending);
  tl.append(row(tr('配布確認済み','Confirmed allocation'),d.confirmed,'done'));
  for(const [l,n,cls] of [[tr('受験完了・使用者確認済み','Completed; user identified'),d.completed,'done'],[tr('受験未完了・使用者確認済み','Incomplete; user identified'),d.incomplete,'warn'],[tr('使用者不明（①参照）','User unidentified (see ①)'),d.unknownUser,'danger'],[tr('名簿登録あり・受験履歴なし','Roster registration; no activity'),d.registeredNoActivity,'']]){
   const r=row(l,n,cls,true);if(cls==='danger')r.classList.add('simple-unknown');tl.append(r);
  }
  tl.append(row(tr('配布状況不明','Allocation unknown'),d.unknown));
  if(d.review){tl.append(row(tr('要確認（重複・Status等）','Review (duplicates or status)'),d.review,'warn'));tl.append(el('small','compact-reference',tr('要確認のうち配布の形跡あり：'+fmt(d.confirmedReview)+' 件。重複等の確認後に振り分けます。','Review rows with allocation evidence: '+fmt(d.confirmedReview)+'. Classify after resolving issues.')))}
  spare.append(tl,eq([d.confirmed,d.unknown,...(d.review?[d.review]:[])],merged.spareTotal,d.total===merged.spareTotal&&d.confirmed+d.unknown+d.review===d.total));
  const registration=el('div','inline-registration');
  registration.append(rate(row(tr('予備TIN登録済み学生','Students with registered spare TIN'),retry.allocated,'done'),tr('予備TIN登録率（学生）','Spare registration rate (students)'),retry.allocationRate,retry.allocated,retry.students));
  registration.append(el('small','compact-reference',tr('学生単位の参考情報（上のTIN件数には加算しない）。','Student-level reference; not included in the TIN totals above.')));spare.append(registration);
  spare.append(el('small','compact-reference',tr('配布確認＝受験の形跡または名簿への学生証番号登録。Assigned等の未開始状態だけでは配布を確認しません。使用者不明の記録は学生数に加算しません。','Allocation is confirmed by test activity or student ID registration. Assigned/idle status alone is not evidence. Unidentified records are not added to student counts.')));
  const errors=incompleteStatusBreakdown(data.roster,raw.results),ep=el('section','status-breakdown-panel'),eh=el('div','status-breakdown-heading'),en=el('div','status-breakdown-count');
  en.append(el('strong','',fmt(errors.totals.total)),el('small','',tr('件',' TINs')));
  eh.append(el('span','',tr('エラー・未完了の内訳（Status別）','Error / incomplete status breakdown')),en);ep.append(eh);
  if(errors.rows.length){
   const table=el('table','status-breakdown-table'),thead=el('thead'),hr=el('tr'),body=el('tbody'),foot=el('tfoot'),showOther=errors.totals.unclassified>0;
   for(const l of ['Status',tr('初回TIN','Initial TIN'),tr('予備TIN','Spare TIN'),...(showOther?[tr('区分不明','Unclassified')]:[]),tr('合計','Total')])hr.append(el('th','',l));
   thead.append(hr);table.append(thead);
   const keys=['initial','spare',...(showOther?['unclassified']:[]),'total'];
   const statusHelp=(status,reason=null)=>{
    if(reason!==null){
     if(reason==='Not Scored (1)')return tr('音声や回答の質が採点に適さない状態。小声、不明瞭な発話、騒音、英語以外の発話、無関係な回答などが考えられます。','Audio or response quality is unsuitable for scoring; possible causes include quiet or unclear speech, noise, non-English speech or irrelevant responses.');
     if(reason==='Not Scored (2)')return tr('採点に必要な回答音声が不足。回答数の少なさ、沈黙、小さすぎる声などが考えられます。','Insufficient response audio for scoring; possible causes include too few answers, silence or very quiet speech.');
     return tr('Overallから公式ガイドに記載されたタイプ1・2の理由を特定できません。元の結果や回答音声を確認してください。','The Overall field does not identify a type 1 or 2 reason described in the guide. Check the original result or response audio.');
    }
    const k=key(status).toLowerCase().replace(/[\s_-]+/g,'');
    const notes={
     latehangup:tr('途中終了して再開できない状態、またはアプリ等で終了後の回答データが未送信の状態です。通信障害とは限りません。','Interrupted without a resumption option, or response data not uploaded after completion in an app/client. Not necessarily a network failure.'),
     inprogress:tr('受験中、または再開可能な一時中断の状態です。','Test in progress or temporarily paused with possible resumption.'),
     started:tr('受験開始を示す記録です。終了状況は別途確認してください。','Start recorded; check completion separately.'),
     validated:tr('TINの認証が済み、システム上は使用済み扱いです。受験完了を意味しません。','TIN validated and treated as used by the system; not proof of completion.'),
     unscorable:tr('受験は終了したものの採点不可と判定された状態です。OverallのNot Scored区分で理由を確認できます。','Test ended but could not be scored. Check the Not Scored category in Overall.'),
     error:tr('採点がシステム上の問題で完了しなかった状態です。','Scoring did not finish because of a system problem.'),
     uploadpending:tr('回答データの送信待ちです。公式FAQの案内に従って受験端末で送信状況を確認してください。','Response upload pending. Check upload on the test device using the official FAQ.'),
     '':tr('Statusの記録がありません。得点・日時などの使用形跡があるため表示しています。','Status missing; included because other activity evidence exists.')
    };
    return notes[k]||tr('このStatusの詳細は公式ガイドで確認できていません。元の結果や販売元の案内を確認してください。','This status is not documented in the referenced guide. Check the original results or provider guidance.');
   };
   const appendStatus=(parent,label,r,child=false,help=null)=>{const line=el('tr',child?'status-detail-row':''),th=el('th','status-name',label);
    if(help){const d=el('details','status-help'),q=el('summary','', '?'),p=el('div','status-help-text',help);q.title=help;q.setAttribute('aria-label',label+' '+tr('の説明',' explanation'));d.append(q,p);th.append(d)}
    line.append(th);for(const k of keys)line.append(el('td',(k==='total'?'status-total ':'')+(r[k]===0?'status-zero':''),fmt(r[k])));parent.append(line)};
   for(const r of errors.rows){
    appendStatus(body,r.status||tr('Statusなし','No status'),r,false,statusHelp(r.status));
    for(const d of r.details)appendStatus(body,d.reason||tr('詳細不明（その他・空欄）','Reason unspecified (other/blank)'),d,true,statusHelp(r.status,d.reason));
   }
   appendStatus(foot,tr('合計','Total'),errors.totals);table.append(body,foot);const wrap=el('div','status-breakdown-scroll');wrap.append(table);ep.append(wrap);
  }else ep.append(el('div','status-empty',tr('該当する記録はありません。','No relevant records.')));
  if(errors.duplicateResults||errors.missingTIN)ep.append(el('small','reconcile-error',tr('集計外（要確認）：結果重複 '+fmt(errors.duplicateResults)+' TIN／TINなし '+fmt(errors.missingTIN)+' 行','Excluded for review: duplicate results '+fmt(errors.duplicateResults)+' TINs / missing TIN '+fmt(errors.missingTIN)+' rows')));
  ep.append(el('small','compact-reference',tr('結果ファイルのStatusをTIN単位で集計。Unscorableの下位行はOverallの内訳で、合計に重複加算しません。各行の「？」で説明を表示。完了・未開始のみの記録は除外。In Progress等の未完了も含み、すべてが技術的エラーとは限りません。後に再受験で完了した学生の初回エラーも含みます。','Counts by TIN and recorded Status. Unscorable subrows partition Overall reasons and are not added again. Select ? for explanations. Completed and idle-only records are excluded. Includes incomplete statuses such as In Progress, not necessarily technical errors. Initial errors are included even if a later retest was completed.')));
  const sources=el('div','status-guide-links');
  sources.append(el('span','',tr('説明の出典：','Definitions: ')));
  for(const [label,url] of [[tr('管理者ガイド p.15','Administrator guide p.15'),'https://www.versant.jp/_common/_js/pdfjs/web/tool_T1_SK3_UserGuide_Brief.pdf#page=15'],[tr('公式FAQ','Official FAQ'),'https://www.versant.jp/forcorporate/faq']]){
   const link=el('a','',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';sources.append(link);
  }
  ep.append(sources);spare.append(ep);

 }else{
  for(const [k,n] of v.spare)tl.append(row(labels[k][0],n,labels[k][1]));
  spare.append(tl,eq(v.spare.map(r=>r[1]),merged.spareTotal,merged.consistent&&v.spare.reduce((n,r)=>n+r[1],0)===merged.spareTotal));
 }
 if(merged.spareIncluded||merged.otherExcluded)spare.append(el('small','reconcile-error',tr('例外：初回名簿行なし '+fmt(merged.spareIncluded)+' 人／その他の除外行 '+fmt(merged.otherExcluded)+' 行。詳細集計を確認してください。','Exception: missing initial roster row '+fmt(merged.spareIncluded)+' students / other excluded rows '+fmt(merged.otherExcluded)+'. Check details.')));
 summary.append(grid);

 if(retry){
  students.append(el('small','compact-reference',tr('再受験完了率の分母は、予備TINが本人に紐付け済みで初回完了が確認されておらず、完了経路を判定できる学生（再受験完了＋完了未確認）。使用者不明の記録は含めないため暫定値です。完了はStatusで判定し、得点の有無とは区別します。','Recovery denominator: spare TIN linked to the student, no confirmed initial completion, and classifiable completion route (recovered + completion unconfirmed). Unidentified records are excluded, so rates are provisional. Completion uses Status, not score availability.')));
  if(retry.allocatedInitialCompleted||retry.allocatedReview||retry.allocationUnknown||retry.noInitialRow)students.append(el('small','reconcile-error',tr('運用・照合要確認：初回完了後も予備TIN登録 '+fmt(retry.allocatedInitialCompleted)+' 人／完了経路不明の配布者 '+fmt(retry.allocatedReview)+' 人／配布記録要確認 '+fmt(retry.allocationUnknown)+' 人／初回名簿行なし '+fmt(retry.noInitialRow)+' 人','Review: initial completion with spare registration '+fmt(retry.allocatedInitialCompleted)+' / ambiguous recovery route '+fmt(retry.allocatedReview)+' / ambiguous allocation '+fmt(retry.allocationUnknown)+' / no initial row '+fmt(retry.noInitialRow))));
 }

 const details=el('details','compact-details');details.open=wasOpen;details.append(el('summary','',tr('詳細なクロス集計・その他の確認事項','Detailed cross-tab and review counts')));const target=el('div','compact-detail-target');details.append(target);summary.append(details);
 // Keep detailed table available but out of the main view.
 renderDetailedResultSummary(target);root.replaceChildren(summary);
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
$('run').onclick=async()=>{historyClear();const b=$('run');b.disabled=true;$('out').hidden=true;raw=null;data=null;logs=[];$('msg').textContent=tr('読み込み中','Reading files');try{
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
$('reset').onclick=()=>{historyClear();for(const id of ['roster','result','search'])$(id).value='';raw=null;data=null;logs=[];$('out').hidden=true;$('msg').textContent='';$('table').replaceChildren();$('stats').replaceChildren();$('log').textContent='';$('filter').replaceChildren();$('teacher').replaceChildren();$('classOut').replaceChildren();$('incomplete').checked=false;cmRender()};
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
 for(const [k,id] of [['distribution','distributionPanel'],['strength','strengthPanel'],['comparison','comparisonPanel'],['relationships','relationshipPanel'],['benchmark','benchmarkPanel'],['inference','inferencePanel'],['faculty','facultyPanel'],['history','historyPanel']])$(id).hidden=v!==k;
 $('historyStandardControls').hidden=v==='history';$('historyStandardNote').hidden=v==='history';$('historyStandardCoverage').hidden=v==='history';$('historyStandardExport').hidden=v==='history';
 $('statMetricWrap').hidden=v!=='distribution';$('statDetailWrap').hidden=['comparison','inference'].includes(v);$('radarOutlierWrap').hidden=!['comparison','benchmark'].includes(v);renderAnalysis();
}
$('analysisSection').onchange=updateAnalysisSection;
$('cmResetAnalysisFilters').onclick=()=>{for(const id of ['filter','teacher','statLevel','statMajor','statDelivery'])$(id).value='';renderAnalysis()};
for(const id of ['statMetric','statMode','statGroup','statDetail','statDelivery','statBin','heatMode','heatContrast','heatNumbers','heatWeak','profileDrill','scatterX','scatterY','profileTarget','benchPercent','benchQuantile','benchCorrGroup','benchCorrX','benchCorrY','inferCorrection','inferDisplay','inferMetric','inferContrast','inferOutliers','radarOutliers','facultyGoal','facultyClassMetric','facultyClassView','facultySignificance','statLevel','statMajor'])$(id).onchange=renderAnalysis;
for(const [id,chart] of [['profileBarsExport','profileBars'],['profileZExport','profileZ'],['profileRadarExport','profileRadar'],['profileBoxesExport','profileBoxes'],['profileScatterExport','profileScatter'],['profileTargetExport','profileTargetPlot'],['benchRadarExport','benchRadar'],['benchGapExport','benchGap'],['benchQuartileExport','benchQuartile'],['facultyDistributionExport','facultyDistribution'],['facultyAttainmentExport','facultyAttainment'],['facultyGapExport','facultyGap'],['facultyClassChartExport','facultyClassChart']])$(id).onclick=()=>exportChart(chart);
$('statExport').onclick=exportAnalysis;$('verificationExport').onclick=exportVerification;$('statBoxExport').onclick=()=>exportChart('statBox');$('statHistExport').onclick=()=>exportChart('statHist');
historyInit();cmInit();localize();
