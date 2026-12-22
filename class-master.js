/* Local class metadata only. No institution-specific defaults or student records. */
const cmStorage='versant-results-class-master-v1';
const cmBlank=()=>({active:'Default',profiles:[{name:'Default',order:'',rows:[]}]});
function cmValidate(x){
 if(!x||!Array.isArray(x.profiles)||!x.profiles.length)throw Error('Invalid class master');
 const names=new Set();
 const profiles=x.profiles.map(p=>{
  const name=s(p.name);if(!name||names.has(name)||!Array.isArray(p.rows))throw Error('Invalid or duplicate profile name');names.add(name);
  const seen=new Set(),rows=p.rows.map(r=>{const row={course:s(r.course),cls:s(r.cls),level:s(r.level),major:s(r.major)};if(!row.cls||seen.has(group(row)))throw Error('Missing or duplicate class key');seen.add(group(row));return row});
  return {name,order:s(p.order),rows};
 });
 return {active:names.has(x.active)?x.active:profiles[0].name,profiles};
}
let cmState=cmBlank(),cmLoadError=false;
function cmLoad(){try{const v=localStorage.getItem(cmStorage);if(v)cmState=cmValidate(JSON.parse(v))}catch(e){cmLoadError=true}}
const cmProfile=()=>cmState.profiles.find(p=>p.name===cmState.active);
let cmMap=new Map();
function cmReindex(){cmMap=new Map(cmProfile().rows.map(r=>[group(r),r]))}
function cmAttr(r,k){return cmMap.get(group(r))?.[k]||''}
function cmLabel(r,g){const u=tr('未設定','Unassigned');return g==='level'?cmAttr(r,'level')||u:g==='major'?cmAttr(r,'major')||u:g==='majorLevel'?[cmAttr(r,'major')||u,cmAttr(r,'level')||u].join(' / '):null}
function cmOrderValues(){return [...new Set(cmProfile().order.normalize('NFKC').split(/[,、\n→]+/).map(s).filter(Boolean))]}
function cmRank(v){const order=cmOrderValues(),label=s(v).normalize('NFKC'),i=order.indexOf(label);return i<0?order.length:i}
function cmCompare(a,b,g,ra=null,rb=null){
 const natural=(x,y)=>x.localeCompare(y,undefined,{numeric:true});
 const levelCompare=(x,y)=>cmRank(x)-cmRank(y)||natural(x,y);
 if(g==='level')return levelCompare(a,b);
 if(g==='majorLevel'){const split=v=>{const i=v.lastIndexOf(' / ');return [v.slice(0,i),v.slice(i+3)]},x=split(a),y=split(b);return levelCompare(x[1],y[1])||natural(x[0],y[0])}
 if(g==='class'&&ra&&rb)return levelCompare(cmAttr(ra,'level')||tr('未設定','Unassigned'),cmAttr(rb,'level')||tr('未設定','Unassigned'))||natural(a,b);
 return natural(a,b);
}
function cmSave(){
 cmReindex();try{localStorage.setItem(cmStorage,JSON.stringify(cmState));cmLoadError=false;$('cmMessage').textContent=tr('このブラウザに保存しました。','Saved in this browser.')}
 catch(e){$('cmMessage').textContent=tr('ブラウザに保存できません。Excelでバックアップしてください。','Browser storage unavailable. Export an Excel backup.')}
}
function cmCurrentRows(){
 const map=new Map(cmProfile().rows.map(r=>[group(r),{...r,current:false}]));
 if(data)for(const r of data.roster){if(!s(r.cls))continue;const id=group(r);if(!map.has(id))map.set(id,{course:s(r.course),cls:s(r.cls),level:'',major:'',current:true});else map.get(id).current=true}
 return [...map.values()].sort((a,b)=>groupName(a).localeCompare(groupName(b),undefined,{numeric:true}));
}
function cmSet(row,field,value){
 const id=group(row),p=cmProfile();let item=p.rows.find(r=>group(r)===id);
 if(!item){item={course:row.course,cls:row.cls,level:'',major:''};p.rows.push(item)}
 item[field]=s(value);
}
function cmRender(){
 options($('cmProfile'),cmState.profiles.map(p=>[p.name,p.name]),false);$('cmProfile').value=cmState.active;$('cmOrder').value=cmProfile().order;
 const rows=cmCurrentRows(),current=rows.filter(r=>r.current),selected=$('cmCurrentOnly').checked&&data?current:rows;
 $('cmSummary').textContent=tr('読込クラス','Loaded classes')+': '+current.length+' / '+tr('レベル・専攻設定済み','Both assigned')+': '+current.filter(r=>r.level&&r.major).length+' / '+tr('保存済み対応','Saved mappings')+': '+cmProfile().rows.length;
 for(const field of ['level','major']){const list=$(field==='level'?'cmLevels':'cmMajors');list.replaceChildren();[...new Set([...cmProfile().rows.map(r=>r[field]),...(field==='level'?cmOrderValues():[])].filter(Boolean))].forEach(v=>{const o=document.createElement('option');o.value=v;list.append(o)})}
 const table=$('cmTable');table.replaceChildren();const head=table.createTHead().insertRow();for(const label of [tr('選択','Select'),tr('科目','Course'),tr('クラス','Class'),tr('レベル','Level'),tr('専攻','Major'),tr('読込中','Loaded')]){const th=document.createElement('th');th.textContent=label;head.append(th)}
 const body=table.createTBody();selected.forEach(row=>{const r=body.insertRow(),check=document.createElement('input');check.type='checkbox';check.dataset.cmKey=group(row);r.insertCell().append(check);r.insertCell().textContent=row.course;r.insertCell().textContent=row.cls;
 for(const field of ['level','major']){const el=document.createElement('input');el.type='text';el.value=row[field];el.setAttribute('list',field==='level'?'cmLevels':'cmMajors');el.placeholder=tr('未設定','Unassigned');el.onchange=()=>{cmSet(row,field,el.value);cmSave();cmRefreshAnalysis();cmRender()};r.insertCell().append(el)}
 r.insertCell().textContent=row.current?'✓':'—';
 });
}
function cmRefreshAnalysis(){if(!data)return;cmFilters();if(tab==='analysis')renderAnalysis()}
function cmFilters(){
 const rows=cmCurrentRows().filter(r=>r.current);for(const [field,id] of [['level','statLevel'],['major','statMajor']]){const values=[...new Set(rows.map(r=>r[field]).filter(Boolean))].sort((a,b)=>cmCompare(a,b,field));options($(id),values.map(v=>[v,v]),true)}
}
function cmMatches(r){const level=$('statLevel').value,major=$('statMajor').value;return (!level||cmAttr(r,'level')===level)&&(!major||cmAttr(r,'major')===major)}
function cmChangeProfile(copy){
 const name=s($('cmNewName').value);if(!name||cmState.profiles.some(p=>p.name===name)){$('cmMessage').textContent=tr('未使用の設定名を入力してください。','Enter a unique profile name.');return}
 const old=cmProfile();cmState.profiles.push({name,order:copy?old.order:'',rows:copy?old.rows.map(r=>({...r})):[]});cmState.active=name;$('cmNewName').value='';cmSave();cmRender();cmRefreshAnalysis();
}
function cmExport(){
 const p=cmProfile(),wb=XLSX.utils.book_new(),rows=[['Course','Class','Level','Major'],...cmCurrentRows().map(r=>[r.course,r.cls,r.level,r.major])];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Class Master');XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Profile',p.name],['Level order',p.order]]),'Settings');
 XLSX.writeFile(wb,'Class_Master.xlsx');
}
async function cmImport(file){
 if(!file)return;try{
 const wb=XLSX.read(await file.arrayBuffer(),{type:'array'}),ws=wb.Sheets['Class Master']||wb.Sheets[wb.SheetNames[0]],a=XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:false}),header=a[0]||[],aliases=[['Course','科目','開設科目名称'],['Class','クラス','授業クラス'],['Level','レベル','クラスレベル'],['Major','専攻']],idx=aliases.map(names=>header.findIndex(v=>names.some(n=>h(n)===h(v))));
 if(idx.some(i=>i<0))throw Error(tr('Course / Class / Level / Major の列が必要です。','Course / Class / Level / Major columns are required.'));
 const rows=a.slice(1).filter(r=>r.some(v=>s(v))).map(r=>Object.fromEntries(['course','cls','level','major'].map((k,i)=>[k,s(r[idx[i]])])));
 const settings=wb.Sheets.Settings?XLSX.utils.sheet_to_json(wb.Sheets.Settings,{header:1,defval:''}):[],order=s(settings.find(r=>r[0]==='Level order')?.[1]),name=s($('cmNewName').value)||s(settings.find(r=>r[0]==='Profile')?.[1])||'Imported';
 let unique=name,i=2;while(cmState.profiles.some(p=>p.name===unique))unique=name+' ('+i+++')';
 const validated=cmValidate({active:unique,profiles:[{name:unique,order,rows}]});cmState.profiles.push(validated.profiles[0]);cmState.active=unique;$('cmNewName').value='';cmSave();cmRender();cmRefreshAnalysis();
 }catch(e){$('cmMessage').textContent=tr('読み込み失敗：','Import failed: ')+e.message}
}
function cmInit(){
 cmLoad();cmReindex();cmRender();
 if(cmLoadError)$('cmMessage').textContent=tr('保存済み設定を読み込めませんでした。Excelから復元してください。','Stored configuration could not be read. Restore from Excel.');
 $('cmProfile').onchange=()=>{cmState.active=$('cmProfile').value;cmSave();cmRender();cmRefreshAnalysis()};
 $('cmNew').onclick=()=>cmChangeProfile(false);$('cmCopy').onclick=()=>cmChangeProfile(true);
 $('cmDelete').onclick=()=>{if(!confirm(tr('選択中の設定を削除しますか？','Delete the selected profile?')))return;cmState.profiles=cmState.profiles.filter(p=>p.name!==cmState.active);if(!cmState.profiles.length)cmState=cmBlank();else cmState.active=cmState.profiles[0].name;cmSave();cmRender();cmRefreshAnalysis()};
 $('cmOrder').onchange=()=>{cmProfile().order=s($('cmOrder').value);cmSave();cmRender();cmRefreshAnalysis()};
 $('cmCurrentOnly').onchange=cmRender;$('cmSelectAll').onclick=()=>document.querySelectorAll('#cmTable input[data-cm-key]').forEach(el=>el.checked=true);
 $('cmBulk').onclick=()=>{const keys=new Set([...document.querySelectorAll('#cmTable input[data-cm-key]:checked')].map(el=>el.dataset.cmKey)),field=$('cmBulkField').value,val=$('cmBulkValue').value;if(!keys.size){$('cmMessage').textContent=tr('クラスを選択してください。','Select classes first.');return}cmCurrentRows().filter(r=>keys.has(group(r))).forEach(r=>cmSet(r,field,val));cmSave();cmRender();cmRefreshAnalysis()};
 $('cmExport').onclick=()=>{try{cmExport()}catch(e){$('cmMessage').textContent=e.message}};
 $('cmImport').onchange=async()=>{await cmImport($('cmImport').files[0]);$('cmImport').value=''};
}

function cmLevelCoverage(roster,eligible,filtered){
 const m=new Map(),u=tr('未設定','Unassigned'),ensure=level=>{if(!m.has(level))m.set(level,{level,classes:new Set(),eligible:0,selected:0,valid:0});return m.get(level)};
 for(const r of roster){if(!s(r.cls))continue;ensure(cmAttr(r,'level')||u).classes.add(group(r))}
 for(const r of eligible)ensure(cmAttr(r,'level')||u).eligible++;
 for(const r of filtered){const x=ensure(cmAttr(r,'level')||u);x.selected++;if(score(r.overall)!==null)x.valid++}
 return [...m.values()].sort((a,b)=>cmCompare(a.level,b.level,'level')).map(x=>({level:x.level,classes:x.classes.size,eligible:x.eligible,selected:x.selected,valid:x.valid}));
}
function cmRenderCoverage(a){
 const eligible=analysisRecords(data,a.mode),rows=cmLevelCoverage(data.roster,eligible,a.records);
 pTable('cmCoverageTable',[tr('レベル','Level'),tr('名簿クラス数','Roster classes'),tr('集計モード対象件数（絞り込み前）','Attempt-mode records before filters'),tr('絞り込み後件数','Records after filters'),tr('有効Overall件数','Valid Overall scores')],rows.map(r=>[r.level,r.classes,r.eligible,r.selected,r.valid]));
 const absent=rows.filter(r=>r.classes&&r.selected===0);
 $('cmCoverageNotice').textContent=absent.length?tr('現在の分析対象に含まれないレベル：','Levels absent from the current analysis: ')+absent.map(r=>r.level+(r.eligible?tr('（絞り込み条件）',' (filters)'):tr('（集計モード対象なし）',' (no eligible attempts)'))).join(' / '):tr('名簿にある各レベルの集計件数を表示しています。','Showing analysis counts for each roster level.');
}
