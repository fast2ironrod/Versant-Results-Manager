/* Skill profiles and exploratory comparisons. */
const skills=metrics.filter(([k])=>k!=='overall');
const pFmt=v=>v==null?'—':Number(v.toFixed(2)).toString();
const pRound=v=>v==null?'':Math.round(v*10000)/10000;
const pValue=(r,k)=>score(r[k]);
const pGroup=(r,g)=> (cmLabel(r,g)??(g==='class'?groupName(r):g==='course'?r.course:g==='teacher'?r.teacher:g==='delivery'?r.delivery:tr('全体','Overall')))||tr('不明','Unknown');
function profileStats(records,target){
 return skills.map(([k,label])=>{
  const vals=records.map(r=>pValue(r,k)).filter(v=>v!==null),d=describe(vals);
  return {k,label,...d,missing:records.length-d.n,below:vals.filter(v=>v<target).length,rate:d.n?vals.filter(v=>v<target).length/d.n*100:null};
 });
}
// Mean of individual standardized scores, equivalent to standardizing the selected mean.
function profileZ(stats,base){
 return stats.map((r,i)=>({...r,z:r.mean!==null&&base[i].mean!==null&&base[i].sd>0?(r.mean-base[i].mean)/base[i].sd:null,referenceMean:base[i].mean,referenceSD:base[i].sd,referenceN:base[i].n}));
}
function profileGroups(a,target){
 return analysisBuckets(a.records,a.grouping).map(g=>({...g,stats:profileStats(g.rs,target)}));
}
function paired(records,k,l){
 const pts=records.flatMap(r=>{const x=pValue(r,k),y=pValue(r,l);return x===null||y===null?[]:[[x,y]]});
 const n=pts.length;if(n<2)return {n,r:null,pts};
 const mx=pts.reduce((s,p)=>s+p[0],0)/n,my=pts.reduce((s,p)=>s+p[1],0)/n;
 let xx=0,yy=0,xy=0;for(const [x,y] of pts){xx+=(x-mx)**2;yy+=(y-my)**2;xy+=(x-mx)*(y-my)}
 return {n,r:xx&&yy?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null,pts};
}
function profileScale(records){
 let min=10,max=90,out=0;
 for(const r of records)for(const [k] of metrics){const v=pValue(r,k);if(v===null)continue;if(v<10||v>90)out++;min=Math.min(min,v);max=Math.max(max,v)}
 return {min:Math.floor(min/10)*10,max:Math.ceil(max/10)*10,out};
}
function profileContext(a){
 const target=Number($('profileTarget').value),validTarget=$('profileTarget').value!==''&&Number.isFinite(target)&&target>=10&&target<=90;
 const delivery=$('statDelivery').value;
 const baseline=analysisRecords(data,a.mode).filter(r=>!delivery||s(r.delivery)===delivery);
 const t=validTarget?target:null;
 const stats=profileStats(a.records,t??-Infinity),groups=profileGroups(a,t??-Infinity),base=profileStats(baseline,t??-Infinity);
 return {a,target:t,stats,groups,base,scale:profileScale(a.records)};
}
function pTable(id,headers,rows,style){
 const table=$(id);table.replaceChildren();const head=table.createTHead().insertRow();headers.forEach(h=>{const th=document.createElement('th');th.textContent=h;head.append(th)});
 const body=table.createTBody();rows.forEach((row,i)=>{const tr=body.insertRow();row.forEach((v,j)=>{const td=tr.insertCell();td.textContent=v??'—';if(style)style(td,i,j)})});
}
function pBar(stats,field,scale,title){
 const w=780,h=stats.length*42+68,svg=graphBase(w,h,title),left=210,right=85;
 const vals=stats.map(s=>s[field]).filter(v=>v!==null);
 const isZ=field==='z',isRate=field==='rate',min=isZ?-Math.max(2,Math.ceil(Math.max(0,...vals.map(Math.abs)))):isRate?0:scale.min,max=isZ?-min:isRate?100:scale.max,x=v=>left+(v-min)/(max-min)*(w-left-right);
 const start=isZ?0:min;
 for(let i=0;i<=4;i++){const v=min+(max-min)*i/4;svg.append(svgNode('line',{x1:x(v),x2:x(v),y1:34,y2:h-29,stroke:isZ&&v===0?'#76899b':'#e1e8ed','stroke-width':isZ&&v===0?1.8:1}),svgNode('text',{x:x(v),y:h-12,'text-anchor':'middle',fill:'#526779'},pFmt(v)))}
 stats.forEach((r,i)=>{const y=50+i*42,v=r[field];svg.append(svgNode('text',{x:left-10,y:y+4,'text-anchor':'end',fill:'#18344d'},r.label));if(v===null){svg.append(svgNode('text',{x:left+8,y:y+4},'—'));return}
  const color=isZ?(v<0?'#a21c2b':'#008653'):isRate?'#c46b42':'#528eaf';
  svg.append(svgNode('rect',{x:Math.min(x(start),x(v)),y:y-10,width:Math.max(1,Math.abs(x(v)-x(start))),height:20,rx:2,fill:color}),svgNode('text',{x:x(v)+(isZ&&v<0?-6:6),y:y+4,'text-anchor':isZ&&v<0?'end':'start',fill:'#18344d'},(isZ&&v>0?'+':'')+pFmt(v)+(isRate?'%':'')+' (n='+ r.n+')'));
 });return svg;
}
function heatColors(v,mode,contrast='standard'){
 if(v==null||!Number.isFinite(v))return {background:'#e5e7eb',color:'#49515a'};
 const gamma=({standard:1,strong:.55,extra:.30})[contrast]??1;
 const t=mode==='diff'?Math.max(-1,Math.min(1,v/15)):Math.max(0,Math.min(1,(v-10)/80));
 const base=mode==='diff'?[255,255,255]:[240,249,247];
 const end=t<0?[162,28,43]:[0,87,80],f=Math.pow(Math.abs(t),gamma);
 const rgb=base.map((x,i)=>Math.round(x+(end[i]-x)*f));
 const lin=x=>{const c=x/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4};
 const luminance=.2126*lin(rgb[0])+.7152*lin(rgb[1])+.0722*lin(rgb[2]);
 return {background:'rgb('+rgb.join(',')+')',color:luminance>.179?'#000000':'#ffffff'};
}
function pHeatColor(td,v,mode,contrast='standard'){
 Object.assign(td.style,heatColors(v,mode,contrast));td.style.textAlign='center';
}
function renderHeatLegend(mode,contrast){
 const el=$('heatLegend');el.replaceChildren();
 const values=mode==='diff'?[-15,-10,-5,0,5,10,15]:[10,20,30,40,50,60,70,80,90];
 for(const v of values){
  const item=document.createElement('div'),swatch=document.createElement('div'),label=document.createElement('small');
  item.className='heat-legend-item';swatch.className='heat-legend-swatch';Object.assign(swatch.style,heatColors(v,mode,contrast));
  label.textContent=mode==='diff'?(v===-15?'≤−15':v===15?'≥+15':v>0?'+'+v:String(v)):v===10?'≤10':v===90?'≥90':String(v);
  item.append(swatch,label);el.append(item);
 }
 const item=document.createElement('div'),swatch=document.createElement('div'),label=document.createElement('small');item.className='heat-legend-item';swatch.className='heat-legend-swatch';Object.assign(swatch.style,heatColors(null,mode,contrast));label.textContent=tr('欠損','Missing');item.append(swatch,label);el.append(item);
 $('heatWeakWrap').hidden=mode!=='diff';
}
const radarSelected=new Set();let radarInitialized=false,radarGroupSignature='';
const radarStyles=[['#2166AC','none','circle'],['#C05B2D','none','circle'],['#23816B','none','circle'],['#8654A2','none','circle'],['#A52B53','none','circle'],['#374151','none','circle']];
function radarModeLabel(mode){return mode==='iqr15'?tr('外れ値除外（1.5 × IQR）','Exclude outliers (1.5 × IQR)'):mode==='iqr3'?tr('極端な外れ値除外（3 × IQR）','Exclude extreme outliers (3 × IQR)'):tr('全件','Include all')}
function radarReference(a){const delivery=$('statDelivery').value;return analysisRecords(data,a.mode).filter(r=>!delivery||s(r.delivery)===delivery)}
function radarData(series,reference,mode){
 const rules=skills.map(([k])=>iOutlierRule(reference,k,mode));
 const lines=series.map(({name,rs})=>({name,stats:skills.map(([k,label],i)=>{
 const vals=rs.map(r=>score(r[k])).filter(v=>v!==null),d=describe(vals.filter(rules[i].keep));return {k,label,mean:d.mean,n:d.n,before:vals.length,removed:vals.length-d.n};
 })}));
 return {lines,rules,mode,scale:profileScale(reference)};
}
function radarMark(x,y,style,size=3){
 const [c,,shape]=style,attrs={stroke:c,'stroke-width':2,fill:'#fff'};
 if(shape==='square')return svgNode('rect',{...attrs,x:x-size,y:y-size,width:2*size,height:2*size});
 if(shape==='diamond')return svgNode('polygon',{...attrs,points:[[x,y-size-1],[x+size+1,y],[x,y+size+1],[x-size-1,y]].map(p=>p.join(',')).join(' ')});
 if(shape==='triangle')return svgNode('polygon',{...attrs,points:[[x,y-size-1],[x+size+1,y+size],[x-size-1,y+size]].map(p=>p.join(',')).join(' ')});
 if(shape==='cross')return svgNode('path',{d:'M'+(x-size)+' '+y+' H'+(x+size)+' M'+x+' '+(y-size)+' V'+(y+size),stroke:c,'stroke-width':3,fill:'none'});
 if(shape==='hexagon')return svgNode('polygon',{...attrs,points:Array.from({length:6},(_,i)=>[x+size*Math.cos(i*Math.PI/3),y+size*Math.sin(i*Math.PI/3)].join(',')).join(' ')});
 return svgNode('circle',{...attrs,cx:x,cy:y,r:size});
}
function drawRadar(r,title){
 const w=850,h=425+Math.ceil(r.lines.length/2)*30,cx=425,cy=225,R=155,svg=graphBase(w,h,title+' — '+radarModeLabel(r.mode));
 const {min,max}=r.scale,point=(i,v)=>[cx+R*(v-min)/(max-min)*Math.sin(i*Math.PI*2/5),cy-R*(v-min)/(max-min)*Math.cos(i*Math.PI*2/5)],path=vs=>vs.map((v,i)=>point(i,v).join(',')).join(' ');
 for(let j=1;j<=4;j++){const v=min+(max-min)*j/4;svg.append(svgNode('polygon',{points:path(Array(5).fill(v)),fill:'none',stroke:'#cbd5df'}),svgNode('text',{x:cx+5,y:point(0,v)[1]+13,fill:'#526779'},pFmt(v)))}
 skills.forEach(([,label],i)=>{const [x,y]=point(i,max),a=Math.sin(i*Math.PI*2/5),b=Math.cos(i*Math.PI*2/5);svg.append(svgNode('line',{x1:cx,y1:cy,x2:x,y2:y,stroke:'#cbd5df'}),svgNode('text',{x:x+18*a,y:y-18*b+4,'text-anchor':a>.2?'start':a<-.2?'end':'middle',fill:'#18344d','font-weight':600},label))});
 r.lines.forEach((g,i)=>{const style=radarStyles[i],vs=g.stats.map(s=>s.mean);if(vs.every(v=>v!==null))svg.append(svgNode('polygon',{points:path(vs),fill:'none',stroke:style[0],'stroke-width':2.2,'stroke-dasharray':style[1],'stroke-linejoin':'round'}));});
 r.lines.forEach((g,i)=>{const style=radarStyles[i];g.stats.forEach((s,j)=>{if(s.mean===null)return;const [x,y]=point(j,s.mean),dot=radarMark(x,y,style);dot.append(svgNode('title',{},g.name+' / '+s.label+': '+pFmt(s.mean)+' (n='+s.n+'/'+s.before+', '+tr('除外','removed')+'='+s.removed+')'));svg.append(dot)});
 const lx=25+(i%2)*420,ly=425+Math.floor(i/2)*30;
 svg.append(svgNode('line',{x1:lx,x2:lx+35,y1:ly,y2:ly,stroke:style[0],'stroke-width':2.2,'stroke-dasharray':style[1]}),radarMark(lx+17.5,ly,style,3));
 const txt=svgNode('text',{x:lx+44,y:ly+4,fill:'#18344d','font-weight':600},g.name.length>30?g.name.slice(0,29)+'…':g.name);txt.append(svgNode('title',{},g.name));svg.append(txt);
 });return svg;
}
function profileRadarData(ctx){
 const selected=ctx.groups.filter(g=>radarSelected.has(g.name)).slice(0,6);
 const series=selected.length?selected:[{name:tr('選択対象全体','Selected total'),rs:ctx.a.records}];
 return radarData(series,radarReference(ctx.a),$('radarOutliers').value);
}
function radarDetails(id,r){
 pTable(id,[tr('グループ','Group'),'Skill',tr('平均','Mean'),tr('除外前N','Before N'),'N',tr('除外数','Removed')],r.lines.flatMap(g=>g.stats.map(s=>[g.name,s.label,pFmt(s.mean),s.before,s.n,s.removed])));
}
function radarExport(wb,name,r){
 const rows=[['Outlier mode',r.mode],['Rule','Faculty-wide per-skill fences; fixed groups; skip N<4 or IQR=0'],['Skill','Reference N','Q1','Q3','Lower fence','Upper fence','Removed N'],...r.rules.map((v,i)=>[skills[i][1],v.n,pRound(v.q1),pRound(v.q3),pRound(v.low),pRound(v.high),v.removed]),[],['Group','Skill','Mean','Before N','N','Removed'],...r.lines.flatMap(g=>g.stats.map(s=>[g.name,s.label,pRound(s.mean),s.before,s.n,s.removed]))];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),name);
}
function pScatter(records,k,l,scale){
 const p=paired(records,k,l),w=660,h=350,svg=graphBase(w,h,metrics.find(x=>x[0]===k)[1]+' × '+metrics.find(x=>x[0]===l)[1]),left=55,right=25,top=40,bottom=55;
 const x=v=>left+(v-scale.min)/(scale.max-scale.min)*(w-left-right),y=v=>h-bottom-(v-scale.min)/(scale.max-scale.min)*(h-top-bottom);
 for(let i=0;i<=4;i++){const v=scale.min+(scale.max-scale.min)*i/4;svg.append(svgNode('line',{x1:x(v),x2:x(v),y1:top,y2:h-bottom,stroke:'#e2e8ef'}),svgNode('line',{x1:left,x2:w-right,y1:y(v),y2:y(v),stroke:'#e2e8ef'}),svgNode('text',{x:x(v),y:h-bottom+18,'text-anchor':'middle'},pFmt(v)),svgNode('text',{x:left-8,y:y(v)+4,'text-anchor':'end'},pFmt(v)))}
 const counts=new Map();p.pts.forEach(([a,b])=>{const k=JSON.stringify([a,b]);counts.set(k,(counts.get(k)||0)+1)});
 for(const [key,n] of counts){const [a,b]=JSON.parse(key),dot=svgNode('circle',{cx:x(a),cy:y(b),r:Math.min(11,2.6+Math.sqrt(n)),fill:'#287e9c','fill-opacity':.48});dot.append(svgNode('title',{},a+', '+b+' (n='+n+')'));svg.append(dot)}
 svg.append(svgNode('text',{x:70,y:34,fill:'#18344d'},'Pearson r = '+pFmt(p.r)+' / n = '+p.n));return svg;
}
function renderProfiles(a){
 const ctx=profileContext(a),{groups,base,scale,target}=ctx,detail=analysisDetail(a),stats=profileStats(detail.rs,target??-Infinity);
 $('profileScaleNote').textContent=scale.out?tr('10〜90の範囲外の得点が '+scale.out+' 件あります。図の軸を拡張しています。元データと尺度を確認してください。','There are '+scale.out+' scores outside 10–90. Axes expanded; verify source scales.'):tr('得点軸は10〜90。Fluency・Pronunciationは元データの値を表示（尺度要確認）。','Score axes: 10–90. Fluency and Pronunciation use source values; verify their scale.');
 $('profileBars').replaceChildren(pBar(stats,'mean',scale,tr('技能別平均','Skill means')+' / '+detail.name));
 const zs=profileZ(stats,base);
 $('profileZ').replaceChildren(pBar(zs,'z',scale,tr('技能別標準得点（学部基準）','Skill z-scores (faculty reference)')+' / '+detail.name));
 $('profileTargetPlot').replaceChildren(pBar(target===null?stats.map(r=>({...r,rate:null})):stats,'rate',scale,tr('目標点未達率','Below target (%)')+' / '+detail.name));
 pTable('profileTable',[tr('グループ','Group'),'Skill','N',tr('欠損','Missing'),tr('平均','Mean'),tr('SD','SD'),tr('中央値','Median'),tr('学部平均','Faculty mean'),tr('学部SD','Faculty SD'),tr('学部N','Faculty N'),'z-score',tr('未達率','Below target')],analysisSets(a).flatMap(g=>profileZ(profileStats(g.rs,target??-Infinity),base).map(r=>[g.name,r.label,r.n,r.missing,pFmt(r.mean),pFmt(r.sd),pFmt(r.median),pFmt(r.referenceMean),pFmt(r.referenceSD),r.referenceN,pFmt(r.z),target===null||r.rate===null?'—':pFmt(r.rate)+'%'])));
 const mode=$('heatMode').value,contrast=$('heatContrast').value,showValues=$('heatNumbers').checked,highlight=$('heatWeak').checked;
 renderHeatLegend(mode,contrast);
 const heat=groups.map(g=>g.stats.map((r,i)=>mode==='diff'?(r.mean===null||base[i].mean===null?null:r.mean-base[i].mean):r.mean));
 pTable('profileHeat',[tr('グループ','Group'),...skills.map(x=>x[1])],groups.map((g,i)=>[g.name,...heat[i].map(pFmt)]),(td,i,j)=>{if(j){const r=groups[i].stats[j-1];const v=heat[i][j-1],formatted=v===null?'—':(mode==='diff'&&v>0?'+':'')+pFmt(v);pHeatColor(td,v,mode,contrast);
 td.title=r.label+': '+formatted+' / n='+r.n+' / '+tr('全体平均','Reference mean')+'='+pFmt(base[j-1].mean);td.setAttribute('aria-label',td.title);td.style.fontVariantNumeric='tabular-nums';td.style.fontWeight='600';
 const weak=mode==='diff'&&highlight&&v!==null&&v<=-8;if(weak)td.style.boxShadow='inset 0 0 0 2px '+(heatColors(v,mode,contrast).color);td.textContent=showValues?((weak?'▼ ':'')+formatted):weak?'▼':v===null?'—':''}else{td.style.cursor='pointer';td.tabIndex=0;td.onclick=()=>{$('profileDrill').value=groups[i].name;renderProfiles(a)};td.onkeydown=e=>{if(e.key==='Enter')td.click()}}});
 const signature=JSON.stringify([a.grouping,groups.map(g=>g.name)]);
 if(!radarInitialized||signature!==radarGroupSignature){radarSelected.clear();groups.slice(0,6).forEach(g=>radarSelected.add(g.name));radarInitialized=groups.length>0;radarGroupSignature=signature}
 const choices=$('radarChoices');choices.replaceChildren();groups.forEach(g=>{const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=radarSelected.has(g.name);c.disabled=!c.checked&&radarSelected.size>=6;c.onchange=()=>{if(c.checked)radarSelected.add(g.name);else radarSelected.delete(g.name);renderProfiles(a)};l.append(c,document.createTextNode(g.name));choices.append(l)});
 const rd=profileRadarData(ctx);$('profileRadar').replaceChildren(drawRadar(rd,tr('技能プロフィール','Skill profile')));radarDetails('profileRadarTable',rd);
 options($('profileDrill'),groups.map(g=>[g.name,g.name]),true);
 const g=groups.find(g=>g.name===$('profileDrill').value),rs=g?g.rs:a.records;
 $('profileBoxes').replaceChildren(drawBoxplot({groups:skills.map(([k,label])=>({name:label,...describe(rs.map(r=>pValue(r,k)).filter(v=>v!==null))}))},g?g.name:tr('選択対象全体','Selected total')));
 const corr=metrics.map(([k])=>metrics.map(([l])=>paired(detail.rs,k,l)));
 pTable('profileCorr',['Pearson r',...metrics.map(x=>x[1])],metrics.map(([,label],i)=>[label,...corr[i].map(p=>pFmt(p.r)+' (n='+p.n+')')]),(td,i,j)=>{if(j){const v=corr[i][j-1].r;pHeatColor(td,v===null?null:v*15,'diff')}});
 $('profileScatter').replaceChildren(pScatter(detail.rs,$('scatterX').value,$('scatterY').value,scale));
 const pair=[$('scatterX').value,$('scatterY').value];pTable('profileCorrGroups',[tr('グループ','Group'),'Pearson r','N'],analysisSets(a).map(g=>{const r=paired(g.rs,...pair);return [g.name,pFmt(r.r),r.n]}));
}
function appendProfileExport(wb,a){
 const ctx=profileContext(a),{stats,groups,base,target}=ctx;
 const rows=[['Z-score reference','All loaded records with the same attempt mode and Delivery, before class/instructor filters; sample SD (n−1)'],['Z-score formula','(Group skill mean − reference skill mean) / reference skill sample SD; undefined if SD is zero or missing'],[],['Group','Skill','N','Missing','Mean','Sample SD','Median','Reference mean','Reference sample SD','Reference N','Z-score','Difference from reference','Target','Below target N','Below target %']];
 const addRows=(name,rs)=>profileZ(rs,base).forEach(r=>rows.push([name,r.label,r.n,r.missing,pRound(r.mean),pRound(r.sd),pRound(r.median),pRound(r.referenceMean),pRound(r.referenceSD),r.referenceN,pRound(r.z),r.mean===null||r.referenceMean===null?'':pRound(r.mean-r.referenceMean),target??'',target===null?'':r.below,target===null?'':pRound(r.rate)]));
 analysisSets(a).forEach(g=>addRows(g.name,profileStats(g.rs,target??-Infinity)));
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Skill profiles');
 radarExport(wb,'Group radar',profileRadarData(ctx));
 const cr=[['Group','Skill X','Skill Y','Pearson r','Paired N']];analysisSets(a).forEach(g=>metrics.forEach(([k,x])=>metrics.forEach(([l,y])=>{const p=paired(g.rs,k,l);cr.push([g.name,x,y,pRound(p.r),p.n])})));
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(cr),'Correlations');
}
