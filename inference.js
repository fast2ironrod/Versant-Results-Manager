/* Each class versus all other eligible classes. */
function iLogGamma(z){
 const p=[676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];
 if(z<.5)return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-iLogGamma(1-z);
 z--;let x=.99999999999980993;for(let i=0;i<p.length;i++)x+=p[i]/(z+i+1);const t=z+7.5;return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(x);
}
function iBetaCF(a,b,x){
 const tiny=1e-300;let c=1,d=1-(a+b)*x/(a+1);if(Math.abs(d)<tiny)d=tiny;d=1/d;let h=d;
 for(let m=1;m<=400;m++){
 let aa=m*(b-m)*x/((a+2*m-1)*(a+2*m));d=1+aa*d;c=1+aa/c;if(Math.abs(d)<tiny)d=tiny;if(Math.abs(c)<tiny)c=tiny;d=1/d;h*=d*c;
 aa=-(a+m)*(a+b+m)*x/((a+2*m)*(a+2*m+1));d=1+aa*d;c=1+aa/c;if(Math.abs(d)<tiny)d=tiny;if(Math.abs(c)<tiny)c=tiny;d=1/d;const delta=d*c;h*=delta;if(Math.abs(delta-1)<3e-14)break;
 }return h;
}
function iBeta(x,a,b){
 if(x<=0)return 0;if(x>=1)return 1;const f=Math.exp(iLogGamma(a+b)-iLogGamma(a)-iLogGamma(b)+a*Math.log(x)+b*Math.log1p(-x));
 return Math.max(0,Math.min(1,x<(a+1)/(a+b+2)?f*iBetaCF(a,b,x)/a:1-f*iBetaCF(b,a,1-x)/b));
}
function iTP(t,df){return iBeta(df/(df+t*t),df/2,.5)}
function iCritical(df){let lo=0,hi=1;while(iTP(hi,df)>.05&&hi<1e6)hi*=2;for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(iTP(mid,df)>.05)lo=mid;else hi=mid}return (lo+hi)/2}
function iWelch(a,b){
 const n=a.n,m=b.n,d=a.mean===null||b.mean===null?null:a.mean-b.mean,r={n,m,mean:a.mean,rest:b.mean,d,t:null,df:null,p:null,adj:null,g:null,lo:null,hi:null};
 if(n<2||m<2)return r;
 const v=a.sd*a.sd/n,w=b.sd*b.sd/m,se=Math.sqrt(v+w),pool=Math.sqrt(((n-1)*a.sd*a.sd+(m-1)*b.sd*b.sd)/(n+m-2));
 if(pool>0)r.g=(1-3/(4*(n+m-2)-1))*d/pool;
 if(!(se>0))return r;
 const df=(v+w)**2/(v*v/(n-1)+w*w/(m-1)),t=d/se,margin=iCritical(df)*se;
 return {...r,t,df,p:iTP(t,df),lo:d-margin,hi:d+margin};
}
function iAdjust(rows,method){
 const sorted=rows.filter(r=>r.p!==null&&Number.isFinite(r.p)).sort((a,b)=>a.p-b.p),m=sorted.length;
 if(method==='bh'){let prev=1;for(let i=m-1;i>=0;i--){prev=Math.min(prev,sorted[i].p*m/(i+1));sorted[i].adj=prev}}
 else if(method==='none')sorted.forEach(r=>r.adj=r.p);
 else {let prev=0;sorted.forEach((r,i)=>{prev=Math.max(prev,Math.min(1,r.p*(m-i)));r.adj=prev})}return m;
}
function iOutlierRule(records,k,mode){
 const values=records.map(r=>score(r[k])).filter(v=>v!==null),d=describe(values);
 const multiplier=mode==='iqr3'?3:mode==='iqr15'?1.5:null;
 const applied=multiplier!==null&&d.n>=4&&d.iqr>0;
 const low=applied?d.q1-multiplier*d.iqr:null,high=applied?d.q3+multiplier*d.iqr:null;
 const keep=v=>!applied||v>=low&&v<=high;
 return {k,n:d.n,q1:d.q1,q3:d.q3,low,high,applied,removed:values.filter(v=>!keep(v)).length,keep};
}
function iClassResults(records,method,outlierMode='none'){
 const eligible=records.filter(r=>s(r.id)&&s(r.cls)),counts=new Map();
 eligible.forEach(r=>counts.set(s(r.id).normalize('NFKC'),(counts.get(s(r.id).normalize('NFKC'))||0)+1));
 const clean=eligible.filter(r=>counts.get(s(r.id).normalize('NFKC'))===1),excluded=records.length-clean.length;
 const groups=new Map();clean.forEach(r=>add(groups,group(r),r));
 const rules=metrics.map(([k])=>iOutlierRule(clean,k,outlierMode));
 const results=[...groups].sort((a,b)=>groupName(a[1][0]).localeCompare(groupName(b[1][0]),undefined,{numeric:true})).map(([id,rs])=>({id,name:groupName(rs[0]),tests:metrics.map(([k,label])=>{
 const rule=rules.find(r=>r.k===k),ownValues=rs.map(r=>score(r[k])).filter(v=>v!==null),otherValues=clean.filter(r=>group(r)!==id).map(r=>score(r[k])).filter(v=>v!==null);
 const own=describe(ownValues.filter(rule.keep)),other=describe(otherValues.filter(rule.keep));
 return {k,label,originalN:ownValues.length,originalM:otherValues.length,removedN:ownValues.length-own.n,removedM:otherValues.length-other.n,...iWelch(own,other)};
 })}));const family=iAdjust(results.flatMap(g=>g.tests),method);return {results,family,excluded,n:clean.length,rules,outlierMode};
}
function iContext(a){
 const method=$('inferCorrection').value,outlierMode=$('inferOutliers').value,mode=a.mode,valid=['latest','first','best'].includes(mode);
 if(!valid)return {valid:false,method,mode,results:[],family:0,excluded:0,n:0,shown:[],rules:[],outlierMode};
 const delivery=$('statDelivery').value,records=analysisRecords(data,mode).filter(r=>!delivery||s(r.delivery)===delivery),ctx=iClassResults(records,method,outlierMode),visible=new Set(a.records.map(group));
 return {...ctx,valid,method,mode,shown:ctx.results.filter(g=>visible.has(g.id))};
}
function iP(v){return v===null?'—':v<.0001?v.toExponential(2):v.toFixed(4)}
function iStars(v){return v===null?'':v<.001?'***':v<.01?'**':v<.05?'*':''}
function iHeaders(){return [tr('クラス','Class'),'Skill','N (class)','N (rest)',tr('除外前N（クラス）','Before N (class)'),tr('除外前N（その他）','Before N (rest)'),tr('外れ値除外（クラス）','Outliers removed (class)'),tr('外れ値除外（その他）','Outliers removed (rest)'),tr('クラス平均','Class mean'),tr('その他平均','Rest mean'),tr('平均差','Mean difference'),'95% CI lower','95% CI upper','Hedges’ g','t','df','p',tr('補正p','Adjusted p')]}
function iDetail(g,r,fmt,pfmt){return [g.name,r.label,r.n,r.m,r.originalN,r.originalM,r.removedN,r.removedM,fmt(r.mean),fmt(r.rest),fmt(r.d),fmt(r.lo),fmt(r.hi),fmt(r.g),fmt(r.t),fmt(r.df),pfmt(r.p),pfmt(r.adj)]}
function renderInference(a){
 const c=iContext(a);$('inferWarning').textContent=c.valid?tr('検定数（補正対象）','Tests in correction family')+': '+c.family+' / '+tr('有効な学生','Eligible students')+': '+c.n+' / '+tr('学生・クラス不明または複数記録のため除外','Excluded unidentified, unassigned or repeated records')+': '+c.excluded:tr('独立した学生単位で検定するため、集計対象を最新・初回・最高Overallのいずれかにしてください。','Select latest, first or best Overall per student; all-attempt modes are not supported.');
 $('inferOutlierSummary').textContent=c.valid?tr('外れ値の除外数（技能別・学部全体）','Outliers removed (faculty, by metric)')+': '+c.rules.map(r=>metrics.find(([k])=>k===r.k)[1]+' '+r.removed+(c.outlierMode!=='none'&&!r.applied?' ('+tr('判定なし','not screened')+')':'')).join(' / '):'';
 const gs=c.shown,mode=$('inferDisplay').value,field=mode==='effect'?'g':'d',contrast=$('inferContrast').value;
 $('inferLegend').textContent=mode==='effect'?tr('色：赤 −1.5以下 / 白 0 / 青緑 +1.5以上（Hedges’ g）','Color: red ≤−1.5 / white 0 / teal ≥+1.5 (Hedges’ g)'):tr('色：赤 −15点以下 / 白 0 / 青緑 +15点以上','Color: red ≤−15 / white 0 / teal ≥+15 points');
 pTable('inferHeat',[tr('クラス','Class'),...metrics.map(x=>x[1])],gs.map(g=>[g.name,...g.tests.map(r=>r[field]===null?'—':(r[field]>0?'+':'')+pFmt(r[field])+iStars(r.adj))]),(td,i,j)=>{if(j){const r=gs[i].tests[j-1],v=r[field];pHeatColor(td,v===null?null:v*(mode==='effect'?10:1),'diff',contrast);td.title=r.label+' / N='+r.n+' / '+r.m+' / '+tr('外れ値除外','Outliers removed')+'='+r.removedN+' / '+r.removedM+' / p='+iP(r.p)+' / adjusted p='+iP(r.adj)+' / g='+pFmt(r.g)+' / 95% CI ['+pFmt(r.lo)+', '+pFmt(r.hi)+']';td.setAttribute('aria-label',td.title);td.style.fontWeight='600'}});
 const chosen=$('inferMetric').value;pTable('inferTable',iHeaders(),gs.flatMap(g=>g.tests.filter(r=>!chosen||r.k===chosen).map(r=>iDetail(g,r,pFmt,iP))));
}
function appendInferenceExport(wb,a){
 const c=iContext(a),rows=[['Comparison','Each class vs all other eligible classes'],['Unit',c.mode],['Correction',c.method],['Outlier mode',c.outlierMode],['Outlier rule','One common faculty-wide fence per metric; inclusive boundaries; skip if N<4 or IQR=0; noniterative'],['Family tests',c.family],['Eligible students',c.n],['Excluded records',c.excluded],['95% CI','Unadjusted Welch mean difference'],['Hedges g','Pooled SD, approximate small-sample correction'],['Display','Class/instructor filters select displayed classes only; reference and correction family ignore these filters'],['Status',c.valid?'OK':'Unsupported all-attempt mode'],[],['Metric','Valid N before screening','Q1','Q3','Lower fence','Upper fence','Removed N','Screened'],...c.rules.map(r=>[metrics.find(([k])=>k===r.k)[1],r.n,pRound(r.q1),pRound(r.q3),pRound(r.low),pRound(r.high),r.removed,r.applied?'Yes':'No']),[],iHeaders(),...c.shown.flatMap(g=>g.tests.map(r=>iDetail(g,r,pRound,v=>v===null?'':v)))];
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'Class vs rest');
}
