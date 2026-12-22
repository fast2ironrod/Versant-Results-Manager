/* Export-time independent numeric verification. No student IDs or TINs in the verification data. */
const verificationR=String.raw`
# Versant Results Manager: independent computation from the frozen export.
# Run in the extracted folder: Rscript analysis.R
# Base R only. The CSV membership lists are the post-matching analysis inputs.
args <- commandArgs(trailingOnly=FALSE)
script <- sub("^--file=", "", grep("^--file=",args,value=TRUE))
if(length(script)) setwd(dirname(normalizePath(script[1])))
read <- function(f) read.csv(f, colClasses="character", na.strings=NULL,
                             check.names=FALSE, fileEncoding="UTF-8")
d <- read("data/analysis_data.csv")
defs <- read("data/sets.csv")
checks <- read("data/checks.csv")
tests <- read("data/tests.csv")
num <- function(x) suppressWarnings(as.numeric(x))
metrics <- c("overall","listening","manner","speaking","fluency","pronunciation")
for(k in metrics) d[[k]] <- num(d[[k]])
cache <- new.env(parent=emptyenv())
q <- function(x,p) if(length(x)) as.numeric(quantile(x,p,type=7,names=FALSE)) else NA_real_
vals <- function(s,k) { x <- s[[k]]; x[is.finite(x)] }
avg <- function(x) if(length(x)) mean(x) else NA_real_
stdev <- function(x) if(length(x)>1) sd(x) else NA_real_
getset <- function(id) {
  if(exists(id,cache,inherits=FALSE)) return(get(id,cache))
  z <- defs[match(id,defs$id),,drop=FALSE]
  if(nrow(z)!=1L || is.na(z$id)) stop(paste("Unknown set",id))
  if(z$kind=="base") x <- d[d$set==id,,drop=FALSE] else {
    x <- getset(z$parent)
    x <- x[is.finite(x$overall),,drop=FALSE]
    if(z$kind=="top" && nrow(x)) {
      cutoff <- sort(x$overall,decreasing=TRUE)[ceiling(nrow(x)*num(z$param)/100)]
      x <- x[x$overall>=cutoff,,drop=FALSE]
    }
    if(z$kind=="quartile" && nrow(x)) {
      cuts <- vapply(c(.25,.5,.75),function(p) q(x$overall,p),numeric(1))
      ix <- 1L + rowSums(outer(x$overall,cuts,">"))
      x <- x[ix==num(z$param),,drop=FALSE]
    }
  }
  assign(id,x,cache); x
}
fence <- function(x,mode) {
  lo <- q(x,.25); hi <- q(x,.75); i <- hi-lo
  mult <- switch(mode,iqr15=1.5,iqr3=3,NA_real_)
  if(length(x)<4 || is.na(i) || i<=0 || is.na(mult)) c(NA_real_,NA_real_) else c(lo-mult*i,hi+mult*i)
}
screen <- function(x,f) if(anyNA(f)) x else x[x>=f[1]&x<=f[2]]
welch <- function(x,y) {
 n <- length(x); m <- length(y); mx <- avg(x); my <- avg(y); delta <- mx-my
 r <- c(n=n,m=m,mean=mx,rest=my,d=delta,lo=NA,hi=NA,g=NA,t=NA,df=NA,p=NA)
 if(n<2 || m<2) return(r)
 sx <- sd(x); sy <- sd(y); pool <- sqrt(((n-1)*sx^2+(m-1)*sy^2)/(n+m-2))
 if(pool>0) r["g"] <- (1-3/(4*(n+m-2)-1))*delta/pool
 v <- sx^2/n; w <- sy^2/m; se <- sqrt(v+w)
 if(se>0) {
   df <- (v+w)^2/(v^2/(n-1)+w^2/(m-1)); t <- delta/se
   margin <- qt(.975,df)*se
   r[c("t","df","p","lo","hi")] <- c(t,df,2*pt(-abs(t),df),delta-margin,delta+margin)
 }
 r
}
testcalc <- function(z) {
 x <- vals(getset(z$own),z$metric); y <- vals(getset(z$rest),z$metric)
 f <- fence(vals(getset(z$ref),z$metric),z$outlier)
 xx <- screen(x,f); yy <- screen(y,f)
 c(welch(xx,yy),originalN=length(x),originalM=length(y),
   removedN=length(x)-length(xx),removedM=length(y)-length(yy))
}
tr <- lapply(seq_len(nrow(tests)),function(i) testcalc(tests[i,,drop=FALSE]))
p <- vapply(tr,function(x) unname(x["p"]),numeric(1))
adj <- rep(NA_real_,length(p))
if(any(is.finite(p))) {
 method <- switch(tests$correction[1],bh="BH",none="none","holm")
 adj[is.finite(p)] <- p.adjust(p[is.finite(p)],method=method)
}
bounds <- c(10,22,30,36,43,51,59,67,76,85,Inf)
calc <- function(z) {
 op <- z$op; k <- z$metric; param <- num(z$param)
 if(op=="test") {
   i <- match(z$set,tests$id)
   return(if(z$metric=="adj") adj[i] else unname(tr[[i]][z$metric]))
 }
 if(op=="family") return(sum(is.finite(p)))
 xset <- getset(z$set)
 x <- vals(xset,k)
 y <- if(nzchar(z$other)) vals(getset(z$other),k) else numeric()
 if(op=="records") return(nrow(xset))
 if(op=="n") return(length(x))
 if(op=="missing") return(nrow(xset)-length(x))
 if(op=="mean") return(avg(x))
 if(op=="sd") return(stdev(x))
 if(op=="min") return(if(length(x)) min(x) else NA_real_)
 if(op=="max") return(if(length(x)) max(x) else NA_real_)
 if(op=="q") return(q(x,param))
 if(op=="iqr") return(q(x,.75)-q(x,.25))
 if(op %in% c("lo","hi","outliers")) {
   if(!length(x)) return(if(op=="outliers") 0 else NA_real_)
   a <- q(x,.25); b <- q(x,.75); i <- b-a
   inside <- x[x>=a-1.5*i & x<=b+1.5*i]
   return(switch(op,lo=min(inside),hi=max(inside),outliers=length(x)-length(inside)))
 }
 if(op=="z") { sy<-stdev(y); return(if(is.finite(sy)&&sy>0) (avg(x)-avg(y))/sy else NA_real_) }
 if(op=="diff") return(avg(x)-avg(y))
 if(op=="pctdiff") return(q(y,param)-avg(x))
 if(op=="below") return(sum(x<param))
 if(op=="belowRate") return(if(length(x)) 100*mean(x<param) else NA_real_)
 if(op=="cutoff") return(if(length(x)) sort(x,decreasing=TRUE)[ceiling(length(x)*param/100)] else NA_real_)
 if(op %in% c("r","pairN")) {
   xx <- xset[[k]]; yy <- xset[[z$metric2]]; ok <- is.finite(xx)&is.finite(yy)
   if(op=="pairN") return(sum(ok))
   if(sum(ok)<2 || sd(xx[ok])==0 || sd(yy[ok])==0) return(NA_real_)
   return(cor(xx[ok],yy[ok],method="pearson"))
 }
 if(op %in% c("radarMean","radarN","radarRemoved","fenceLo","fenceHi","fenceRemoved")) {
   f <- fence(y,z$param)
   v <- screen(x,f)
   return(switch(op,radarMean=avg(v),radarN=length(v),radarRemoved=length(x)-length(v),
                 fenceLo=f[1],fenceHi=f[2],fenceRemoved=length(x)-length(v)))
 }
 if(op %in% c("gseN","gseInvalid","gseMean","gseMedian","gseSD","gseGap","gseAttain","gseBelow","gseRate","cefrN","cefrPct")) {
   v <- x[x>=10 & x<=90]; n <- length(v)
   count <- if(op %in% c("cefrN","cefrPct")) sum(v>=bounds[param+1] & v<bounds[param+2]) else 0
   return(switch(op,gseN=n,gseInvalid=length(x)-n,gseMean=avg(v),gseMedian=q(v,.5),gseSD=stdev(v),
       gseGap=avg(v)-param,gseAttain=sum(v>=param),gseBelow=sum(v<param),
       gseRate=if(n) 100*mean(v>=param) else NA_real_,cefrN=count,cefrPct=if(n) 100*count/n else NA_real_))
 }
 stop(paste("Unknown operation",op))
}
result <- vapply(seq_len(nrow(checks)),function(i) tryCatch(calc(checks[i,,drop=FALSE]),
  error=function(e) {message("ERROR ",checks$sheet[i],"!",checks$cell[i],": ",conditionMessage(e)); NaN}),numeric(1))
expected <- num(checks$expected)
tol <- ifelse(checks$precision=="full",1e-10+1e-7*abs(expected),5.1e-5)
ok <- (!is.nan(result)&is.na(expected)&is.na(result)) | (is.finite(expected)&is.finite(result)&abs(result-expected)<=tol)
ok[is.na(ok)] <- FALSE
report <- data.frame(sheet=checks$sheet,cell=checks$cell,operation=checks$op,
                     expected=expected,R=result,absolute_difference=abs(result-expected),
                     status=ifelse(ok,"PASS","FAIL"))
dir.create("verification",showWarnings=FALSE)
write.csv(report,"verification/verification_results.csv",row.names=FALSE,na="")
html <- function(x) {
 x <- as.character(x); x[is.na(x)] <- "—"
 x <- gsub("&","&amp;",x,fixed=TRUE)
 x <- gsub("<","&lt;",x,fixed=TRUE)
 x <- gsub(">","&gt;",x,fixed=TRUE)
 gsub('"',"&quot;",x,fixed=TRUE)
}
fmt <- function(x) ifelse(is.na(x),"—",format(x,digits=12,trim=TRUE,scientific=NA))
sheetids <- unique(checks$sheet)
summary <- vapply(sheetids,function(s) {
 i <- which(report$sheet==s); n <- sum(ok[i]); f <- length(i)-n
 paste0("<tr><td><a href='#s",match(s,sheetids),"'>",html(s),"</a></td><td>",length(i),"</td><td>",n,"</td><td>",f,"</td><td class='",if(f) "fail" else "pass","'>",if(f) "FAIL" else "PASS","</td></tr>")
},character(1))
sections <- vapply(sheetids,function(s) {
 i <- which(report$sheet==s)
 rows <- vapply(i,function(j) paste0("<tr class='",if(ok[j]) "ok" else "bad","'><td>",html(report$cell[j]),"</td><td><a href='../Methodology.html#op-",html(checks$op[j]),"'>",html(report$operation[j]),"</a></td><td>",html(checks$metric[j]),"</td><td>",html(fmt(expected[j])),"</td><td>",html(fmt(result[j])),"</td><td>",html(fmt(report$absolute_difference[j])),"</td><td class='",if(ok[j]) "pass" else "fail","'>",report$status[j],"</td></tr>"),character(1))
 paste0("<details id='s",match(s,sheetids),"'",if(any(!ok[i])) " open" else "","><summary>",html(s)," — ",sum(ok[i])," / ",length(i)," PASS</summary><div class='scroll'><table><thead><tr><th>セル</th><th>検証項目・数式</th><th>技能 / 項目</th><th>出力時Excel値</th><th>R</th><th>絶対誤差</th><th>判定</th></tr></thead><tbody>",paste(rows,collapse="\n"),"</tbody></table></div></details>")
},character(1))
page <- c("<!doctype html><html lang='ja'><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'><title>Verification report</title><style>body{font:15px/1.65 system-ui,sans-serif;color:#172b3a;background:#f5f7fa;max-width:1100px;margin:32px auto;padding:0 18px}h1{font-size:28px}h2{font-size:20px}a{color:#175c96}section,details{background:white;border:1px solid #dce3eb;border-radius:10px;padding:16px;margin:14px 0}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #e2e8f0;padding:8px;text-align:left}th{background:#edf2f7}td:nth-child(n+4){font-variant-numeric:tabular-nums}.pass{color:#126b48;font-weight:700}.fail{color:#a52539;font-weight:700}.bad{background:#fff0f0}.scroll{overflow:auto}summary{cursor:pointer;font-weight:650}.muted{color:#516579}.headline{font-size:32px;font-weight:750}</style><body>",
 "<p><a href='../README.html'>検証ガイド</a> · <a href='../Methodology.html'>数式・計算方法</a> · <a href='verification_results.csv'>CSV</a></p><h1>Versant 検証結果</h1>",
 paste0("<section><div class='headline ",if(all(ok)) "pass" else "fail","'>",sum(ok)," / ",length(ok)," PASS</div><p>不一致: ",sum(!ok)," セル · R ",html(as.character(getRversion()))," · ",html(format(Sys.time(),"%Y-%m-%d %H:%M:%S %Z")),"</p><p class='muted'>出力時に保存されたExcel数値のスナップショット（checks.csv）とRの計算結果を照合。後から編集したExcel自体の検証ではありません。</p></section>"),
 "<section><h2>シート別結果</h2><table><thead><tr><th>シート</th><th>検証数</th><th>一致</th><th>不一致</th><th>判定</th></tr></thead><tbody>",summary,"</tbody></table></section>",
 "<h2>セル別詳細</h2><p>検証項目をクリックすると、対応する数式・計算方法を表示します。</p>",sections,"</body></html>")
writeLines(enc2utf8(page),"verification/verification_report.html",useBytes=TRUE)
print(aggregate(cbind(PASS=as.integer(ok),FAIL=as.integer(!ok))~sheet,report,sum),row.names=FALSE)
cat(sprintf("\n%d / %d numeric cells passed. R %s\n",sum(ok),length(ok),getRversion()))
if(any(!ok)) { print(head(report[!ok,],30),row.names=FALSE); quit(status=1) }
`;
const verificationMethods=String.raw`# 計算方法・検証 / Methodology

このパッケージは出力時の統計Excelと、その数値セルをRで独立に再計算するためのデータ・条件をまとめたものです。R標準機能のみ使用します。

## 数式
- 算術平均: x̄ = Σxᵢ / n
- 標本標準偏差: s = √[Σ(xᵢ − x̄)² / (n − 1)]
- 四分位数: Type 7（h = 1 + (n − 1)p, j = floor(h), Q(p) = xⱼ + (h − j)(xⱼ₊₁ − xⱼ)）。端点は最小・最大値。
- IQR = Q(.75) − Q(.25)。箱ひげの範囲は Q1 − 1.5 IQR から Q3 + 1.5 IQR の内側にある最小・最大観測値。
- z-score = (対象技能平均 − 学部技能平均) / 学部技能標本SD。SD=0・算出不能なら欠損。
- Pearson r = Σ(xᵢ−x̄)(yᵢ−ȳ) / √[Σ(xᵢ−x̄)² Σ(yᵢ−ȳ)²]。ペアごとに欠損除外。
- 上位p%: Overall非欠損の降順 ceil(Np/100) 番目以上（同点全員）。四分位群はQ1/Q2/Q3境界以下を下の群に含める。
- Welch: t = (x̄−ȳ)/√(s₁²/n₁ + s₂²/n₂); df = (v+w)²/[v²/(n₁−1)+w²/(n₂−1)], v=s₁²/n₁, w=s₂²/n₂。両側p=2 P(T_df≥|t|)。95%CI = 平均差 ± qt(.975,df)√(v+w)。
- Hedges g = [1−3/(4(n₁+n₂−2)−1)] (x̄−ȳ)/s_p; s_p²=[(n₁−1)s₁²+(n₂−1)s₂²]/(n₁+n₂−2)。近似補正。
- Holm: 昇順pに (m−i+1) を掛け、累積最大、上限1。BH: 昇順pにm/iを掛け、逆方向累積最小、上限1。補正対象は全計算可能検定（表示フィルター前）。
- 外れ値除外: 共通参照集団の技能別 Q1−k IQR / Q3+k IQR（境界を含む）。k=1.5または3、N<4・IQR=0なら除外しない。反復なし。
- CEFR: GSE 10–90のみ、下限10,22,30,36,43,51,59,67,76,85（Pre-A1,A1,A2,A2+,B1,B1+,B2,B2+,C1,C2）。比率=100×該当件数/技能別有効N。目標到達率=100×目標以上の件数/有効N。平均差=平均−目標点。
- 欠損は技能ごと・相関ではペアごとに除外。空集合の平均/SD/比率等は欠損。統計Excelの4桁丸め値は絶対誤差0.000051、未丸めp値は絶対1e-10＋相対1e-7で照合。

## 実行
ZIPを展開し、そのフォルダで Rscript analysis.R を実行。verification_results.csv にシート名、セル番地、Excel値、R値、差分、PASS/FAILを出力します。
analysis_data.csv は計算用集合IDと得点のみ。sets.csv は集合定義（base、Overall有効、上位層、四分位群）。checks.csv は実際のExcelの数値セルと検証手順。tests.csv は多重比較対象の検定全体。Excel内の分析データからTINを除去しています。
Rは入力集合の得点から再計算します。名簿/TIN照合、受験選択、クラス属性付与、集合への所属はアプリの出力時点の結果を利用するため、これら前処理の正しさは検証対象外です。グラフの描画・目視上の表現・セルの文字列・集計方法自体の妥当性も検証対象外です。データは得点を含むので学内の情報管理規程に従い、公開しないでください。
`;
function vCsv(rows){
 return rows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
}
function verificationPlan(wb,a){
 const scoreRows=[['set',...metrics.map(([k])=>k)]],defs=[['id','kind','parent','param','label']],checks=[['sheet','cell','op','set','metric','other','metric2','param','expected','precision']],tests=[['id','own','rest','ref','metric','outlier','correction']];
 const byName=new Map();let seq=0;
 const base=(label,rs)=>{if(byName.has(label))return byName.get(label);const id='s'+(++seq);byName.set(label,id);defs.push([id,'base','','',label]);rs.forEach(r=>scoreRows.push([id,...metrics.map(([k])=>score(r[k])??'')]));return id};
 const derived=(label,kind,parent,param='')=>{const id='s'+(++seq);defs.push([id,kind,parent,param,label]);return id};
 const selected=base('Selected',a.records),referenceRows=radarReference(a),ref=base('Faculty reference',referenceRows);
 const ctx=profileContext(a),gp=ctx.groups.map(g=>({name:g.name,rs:g.rs,id:base('Selected group '+g.name,g.rs)}));
 const sheets={};for(const name of wb.SheetNames)sheets[name]=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:'',raw:true,blankrows:true});
 const header=(name,x,y,start=0)=>{const i=sheets[name].findIndex((r,i)=>i>=start&&r[0]===x&&(y===undefined||r[1]===y));if(i<0)throw Error('Verification header missing: '+name+' / '+x+' / '+y);return i+1};
 const check=(sheet,row,col,op,set,metric,other='',metric2='',param='',precision='rounded')=>{
  const v=sheets[sheet]?.[row]?.[col]??'';if(v!==''&&typeof v!=='number')throw Error('Non-numeric verification cell '+sheet+' '+row+','+col+': '+v);
  checks.push([sheet,XLSX.utils.encode_cell({r:row,c:col}),op,set,metric,other,metric2,param,v,precision]);
 };
 const fields=(sh,row,set,k,ops)=>ops.forEach(([col,op,other='',metric2='',param='',precision='rounded'])=>check(sh,row,col,op,set,k,other,metric2,param,precision));
 const basic=[[1,'n'],[2,'missing'],[3,'mean'],[4,'sd'],[5,'min'],[6,'q','','',.25],[7,'q','','',.5],[8,'q','','',.75],[9,'max'],[10,'iqr'],[11,'lo'],[12,'hi'],[13,'outliers']];
 const ds=[{name:a.summary.total.name,id:selected},...gp].filter((g,i)=>i===0||g.name!==a.summary.total.name||gp.length!==1);
 ds.forEach((g,i)=>fields('Statistics',i+1,g.id,a.metric,basic));
 const ps='Skill profiles',ph=header(ps,'Group','Skill');
 [{name:'Selected total',id:selected},...gp].forEach((g,i)=>skills.forEach(([k],j)=>{
  const row=ph+i*skills.length+j;
  fields(ps,row,g.id,k,[[2,'n'],[3,'missing'],[4,'mean'],[5,'sd'],[6,'q','','',.5],[10,'z',ref],[11,'diff',ref]]);
  fields(ps,row,ref,k,[[7,'mean'],[8,'sd'],[9,'n']]);
  if(ctx.target!==null)fields(ps,row,g.id,k,[[13,'below','','',ctx.target],[14,'belowRate','','',ctx.target]]);
 }));
 function correlations(sh,start,sets,band=false){let row=start;for(const id of sets)for(const [k] of metrics)for(const [l] of metrics){if(band)check(sh,row,1,'records',id,k);check(sh,row,band?4:2,'r',id,k,'',l);check(sh,row,band?5:3,'pairN',id,k,'',l);row++}}
 correlations('Correlations',1,[selected]);
 function radar(sh,sets){
  const mode=$('radarOutliers').value,first=header(sh,'Skill','Reference N');
  skills.forEach(([k],i)=>fields(sh,first+i,ref,k,[[1,'n'],[2,'q','','',.25],[3,'q','','',.75],[4,'fenceLo',ref,'',mode],[5,'fenceHi',ref,'',mode],[6,'fenceRemoved',ref,'',mode]]));
  const start=header(sh,'Group','Skill');
  sets.forEach((id,i)=>skills.forEach(([k],j)=>fields(sh,start+i*skills.length+j,id,k,[[2,'radarMean',ref,'',mode],[3,'n'],[4,'radarN',ref,'',mode],[5,'radarRemoved',ref,'',mode]])));
 }
 const chosen=gp.filter(g=>radarSelected.has(g.name)).slice(0,6);radar('Group radar',chosen.length?chosen.map(g=>g.id):[selected]);
 const b=benchmarkContext(a),g=$('benchClass').value,bs=base('Benchmark target before Overall exclusion',g?a.records.filter(r=>group(r)===g):a.records),br=derived('Benchmark ranked target','ranked',bs),fr=derived('Benchmark ranked faculty','ranked',ref),bt=derived('Benchmark target upper','top',bs,b.p),ft=derived('Benchmark faculty upper','top',ref,b.p),qs=[1,2,3,4].map(i=>derived('Faculty quartile '+i,'quartile',ref,i));
 const sh='Score bands',bh=header(sh,'Skill','Selected mean');
 [[4,br],[5,fr],[6,bt],[7,ft]].forEach(([row,id])=>check(sh,row,1,'records',id,'overall'));
 check(sh,8,1,'cutoff',br,'overall','','',b.p);check(sh,9,1,'cutoff',fr,'overall','','',b.p);
 metrics.forEach(([k],i)=>{const row=bh+i;
  [[br,1],[fr,3],[bt,5],[ft,7]].forEach(([id,col])=>fields(sh,row,id,k,[[col,'mean'],[col+1,'n']]));
  fields(sh,row,fr,k,[[9,'q','','',b.percentile/100],[10,'n']]);
  fields(sh,row,bt,k,[[11,'diff',br]]);fields(sh,row,ft,k,[[12,'diff',br]]);fields(sh,row,br,k,[[13,'pctdiff',fr,'',b.percentile/100]]);
 });
 radar('Score band radar',[br,fr,bt,ft]);
 const qsh='Quartile profiles';[.25,.5,.75].forEach((v,i)=>check(qsh,1,i,'q',fr,'overall','','',v));
 qs.forEach((id,i)=>metrics.forEach(([k],j)=>fields(qsh,3+i*metrics.length+j,id,k,[[1,'records'],[3,'n'],[4,'mean'],[5,'sd']])));
 correlations('Band correlations',1,[br,fr,bt,ft,...qs],true);
 const inf=iContext(a);
 if(inf.valid){
  const eligible=referenceRows.filter(r=>s(r.id)&&s(r.cls)),counts=new Map();eligible.forEach(r=>{const id=s(r.id).normalize('NFKC');counts.set(id,(counts.get(id)||0)+1)});
  const clean=eligible.filter(r=>counts.get(s(r.id).normalize('NFKC'))===1),ir=base('Inference eligible unique students',clean);
  const ish='Class vs rest',start=header(ish,tr('クラス','Class'),'Skill'),fstart=header(ish,'Metric','Valid N before screening'),mode=inf.outlierMode,testIds=new Map();
  check(ish,5,1,'family',ir,'overall');
  metrics.forEach(([k],i)=>fields(ish,fstart+i,ir,k,[[1,'n'],[2,'q','','',.25],[3,'q','','',.75],[4,'fenceLo',ir,'',mode],[5,'fenceHi',ir,'',mode],[6,'fenceRemoved',ir,'',mode]]));
  for(const gg of inf.results){const own=base('Inference group '+gg.id,clean.filter(r=>group(r)===gg.id)),rest=base('Inference rest '+gg.id,clean.filter(r=>group(r)!==gg.id));for(const [k] of metrics){const id='t'+tests.length;testIds.set(JSON.stringify([gg.id,k]),id);tests.push([id,own,rest,ir,k,mode,inf.method])}}
  const ops=['n','m','originalN','originalM','removedN','removedM','mean','rest','d','lo','hi','g','t','df','p','adj'];
  inf.shown.forEach((gg,i)=>metrics.forEach(([k],j)=>ops.forEach((op,l)=>check(ish,start+i*metrics.length+j,2+l,'test',testIds.get(JSON.stringify([gg.id,k])),op,'','','',l>=14?'full':'rounded'))));
 }
 const fc=facultyContext(a),fsh='Faculty attainment',fhead=header(fsh,'Metric','N'),fcefr=header(fsh,'Metric','Valid N');
 facultyMetrics.forEach((k,i)=>{
  fields(fsh,fhead+i,ref,k,[[1,'gseN'],[2,'missing'],[3,'gseInvalid'],[4,'gseMean'],[5,'gseMedian'],[6,'gseSD'],[8,'gseGap','','',fc.target],[9,'gseAttain','','',fc.target],[10,'gseBelow','','',fc.target],[11,'gseRate','','',fc.target]]);
  check(fsh,fcefr+i,1,'gseN',ref,k);
  facultyLevels.forEach((_,j)=>fields(fsh,fcefr+i,ref,k,[[2+j,'cefrN','','',j],[12+j,'cefrPct','','',j]]));
 });
 for(const [g,sh] of [['class','Class CEFR'],['level','Level CEFR'],['major','Major CEFR'],['majorLevel','Major Level CEFR']]){
  const gs=facultyClassGroups(fc,g),isClass=g==='class',start=header(sh,isClass?'Course':'Group',isClass?'Class':'Metric'),off=isClass?1:0;
  gs.forEach((gg,i)=>{const rs=fc.records.filter(r=>isClass?group(r)===gg.id:cmLabel(r,g)===gg.name),id=base('CEFR '+g+' '+gg.id,rs);facultyMetrics.forEach((k,j)=>{const row=start+i*facultyMetrics.length+j;fields(sh,row,id,k,[[2+off,'records'],[3+off,'gseN'],[4+off,'missing'],[5+off,'gseInvalid']]);facultyLevels.forEach((_,l)=>fields(sh,row,id,k,[[6+off+l,'cefrN','','',l],[16+off+l,'cefrPct','','',l]]))})});
 }
 return {scoreRows,defs,checks,tests};
}

const vEsc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
function vPage(title,body){
 return '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+vEsc(title)+'</title><style>body{font:15px/1.75 system-ui,sans-serif;background:#f5f7fa;color:#172b3a;max-width:1100px;margin:32px auto;padding:0 18px}h1{font-size:28px}h2{font-size:21px;margin-top:0}h3{font-size:16px}a{color:#175c96}section,details{background:white;border:1px solid #dce3eb;border-radius:10px;padding:18px;margin:16px 0}table{border-collapse:collapse;width:100%;font-size:13px}td,th{padding:8px;border-bottom:1px solid #e2e8f0;text-align:left;overflow-wrap:anywhere}th{background:#edf2f7}code,pre{font:13px/1.6 ui-monospace,SFMono-Regular,monospace}code{background:#edf2f7;padding:2px 4px;border-radius:3px}pre{background:#edf2f7;padding:12px;overflow:auto;border-radius:6px}.formula{padding:12px 16px;background:#f2f6fa;border-left:3px solid #3979a5;font:19px/1.8 Georgia,serif;overflow:auto}.formula math{font-size:1.12em}.muted{color:#516579}.scroll{overflow:auto}.toc{display:flex;flex-wrap:wrap;gap:8px 18px}summary{cursor:pointer;font-weight:650}dt{font-weight:650}dd{margin:0 0 8px 0}a:target,span:target{background:#fff1bc}section:target{outline:2px solid #3979a5}</style></head><body><p><a href="README.html">検証ガイド</a> · <a href="Methodology.html">数式・計算方法</a></p>'+body+'</body></html>';
}
const vMath=(s)=>'<div class="formula"><math xmlns="http://www.w3.org/1998/Math/MathML" display="block">'+s+'</math></div>';
function vMethodology(settings,plan){
 const groups=[
 {id:'descriptive',title:'1. 記述統計・箱ひげ図',sheets:'Statistics / Skill profiles / Quartile profiles',ops:'records n missing mean sd min max q iqr lo hi outliers',formula:vMath('<mrow><mover><mi>x</mi><mo>¯</mo></mover><mo>=</mo><mfrac><mrow><mo>∑</mo><msub><mi>x</mi><mi>i</mi></msub></mrow><mi>n</mi></mfrac><mspace width="2em"/><mi>s</mi><mo>=</mo><msqrt><mfrac><mrow><mo>∑</mo><msup><mrow><mo>(</mo><msub><mi>x</mi><mi>i</mi></msub><mo>−</mo><mover><mi>x</mi><mo>¯</mo></mover><mo>)</mo></mrow><mn>2</mn></msup></mrow><mrow><mi>n</mi><mo>−</mo><mn>1</mn></mrow></mfrac></msqrt></mrow>')+'<div class="formula">h = 1 + (n − 1)p; j = floor(h); Q(p) = x<sub>j</sub> + (h − j)(x<sub>j+1</sub> − x<sub>j</sub>)<br>IQR = Q(.75) − Q(.25)<br>下限 = Q1 − 1.5 IQR; 上限 = Q3 + 1.5 IQR</div>',detail:'n は技能別の有効得点数。標本SDの分母は n−1。四分位数は昇順データのType 7線形補間（端点は最小・最大）。ひげは境界内の最小・最大観測値。外れ値は境界外。N=0なら平均等は欠損、N=1ならSDは欠損。',r:'mean(x); sd(x); quantile(x, probs=c(.25,.5,.75), type=7); IQR(x, type=7)'},
 {id:'profile',title:'2. 技能プロフィール・標準得点・目標未達率',sheets:'Skill profiles',ops:'z diff below belowRate',formula:vMath('<mrow><msub><mi>z</mi><mrow><mi>g</mi><mo>,</mo><mi>k</mi></mrow></msub><mo>=</mo><mfrac><mrow><msub><mover><mi>x</mi><mo>¯</mo></mover><mrow><mi>g</mi><mo>,</mo><mi>k</mi></mrow></msub><mo>−</mo><msub><mover><mi>x</mi><mo>¯</mo></mover><mrow><mi>F</mi><mo>,</mo><mi>k</mi></mrow></msub></mrow><msub><mi>s</mi><mrow><mi>F</mi><mo>,</mo><mi>k</mi></mrow></msub></mfrac></mrow>')+'<div class="formula">未達率 = 100 × (x &lt; 目標点の件数) / 有効N</div>',detail:'g=対象集団、k=技能、F=学部参照集団（同じ受験モード・Delivery、クラス等の絞り込み前）。SD=0または算出不能ならzは欠損。平均差は対象−参照。ただし得点層比較の差は上位−対象。',r:'(mean(x)-mean(y))/sd(y); mean(x)-mean(y); sum(x < target); 100*mean(x < target)'},
 {id:'correlation',title:'3. Pearson相関',sheets:'Correlations / Band correlations',ops:'r pairN',formula:vMath('<mrow><mi>r</mi><mo>=</mo><mfrac><mrow><mo>∑</mo><mo>(</mo><msub><mi>x</mi><mi>i</mi></msub><mo>−</mo><mover><mi>x</mi><mo>¯</mo></mover><mo>)</mo><mo>(</mo><msub><mi>y</mi><mi>i</mi></msub><mo>−</mo><mover><mi>y</mi><mo>¯</mo></mover><mo>)</mo></mrow><msqrt><mrow><mo>∑</mo><msup><mrow><mo>(</mo><msub><mi>x</mi><mi>i</mi></msub><mo>−</mo><mover><mi>x</mi><mo>¯</mo></mover><mo>)</mo></mrow><mn>2</mn></msup><mo>∑</mo><msup><mrow><mo>(</mo><msub><mi>y</mi><mi>i</mi></msub><mo>−</mo><mover><mi>y</mi><mo>¯</mo></mover><mo>)</mo></mrow><mn>2</mn></msup></mrow></msqrt></mfrac></mrow>'),detail:'2技能とも有効なペアのみ。ペアNが2未満、またはいずれかの分散が0ならrは欠損。上位指標と下位指標の相関は構成上高くなりうるため解釈に注意。',r:'ok <- is.finite(x) & is.finite(y); sum(ok); cor(x[ok], y[ok], method="pearson")'},
 {id:'bands',title:'4. 上位得点層・四分位群・パーセンタイル',sheets:'Score bands / Quartile profiles / Band correlations',ops:'cutoff pctdiff',formula:'<div class="formula">順位 k = ceil(Np / 100)<br>上位層 = {x : Overall ≥ 降順第k位のOverall}<br>パーセンタイル差 = Q<sub>F,k</sub>(p / 100) − 対象技能平均</div>',detail:'Overall欠損は除外。境界点の同点者は全員含めるので上位層比率は指定値より大きくなりうる。四分位群は学部OverallのType 7 Q1/Q2/Q3で分け、境界以下を下位側に入れる。技能別の平均等はそれぞれ有効得点のみ。',r:'sort(x, decreasing=TRUE)[ceiling(length(x)*p/100)]; quantile(y,p/100,type=7)'},
 {id:'radar',title:'5. レーダー・共通外れ値除外',sheets:'Group radar / Score band radar / Class vs rest',ops:'radarMean radarN radarRemoved fenceLo fenceHi fenceRemoved',formula:'<div class="formula">L = Q1 − k × IQR; U = Q3 + k × IQR<br>有効範囲: L ≤ x ≤ U<br>除外数 = 除外前N − 除外後N</div>',detail:'参照集団の技能別IQRから共通境界を作る。k=1.5または3。N&lt;4、IQR=0、除外なしの設定なら適用しない。反復除外なし。レーダーと推測統計の外れ値設定は独立。上位層への所属は除外前に確定。',r:'quantile(y,c(.25,.75),type=7); x[x>=L & x<=U]; mean(x_filtered)'},
 {id:'inference',title:'6. Welch検定・Hedges g・多重比較補正',sheets:'Class vs rest',ops:'test family',formula:vMath('<mrow><mi>t</mi><mo>=</mo><mfrac><mrow><mover><mi>x</mi><mo>¯</mo></mover><mo>−</mo><mover><mi>y</mi><mo>¯</mo></mover></mrow><msqrt><mrow><mi>v</mi><mo>+</mo><mi>w</mi></mrow></msqrt></mfrac><mspace width="1em"/><mi>df</mi><mo>=</mo><mfrac><msup><mrow><mo>(</mo><mi>v</mi><mo>+</mo><mi>w</mi><mo>)</mo></mrow><mn>2</mn></msup><mrow><mfrac><msup><mi>v</mi><mn>2</mn></msup><mrow><mi>n</mi><mo>−</mo><mn>1</mn></mrow></mfrac><mo>+</mo><mfrac><msup><mi>w</mi><mn>2</mn></msup><mrow><mi>m</mi><mo>−</mo><mn>1</mn></mrow></mfrac></mrow></mfrac></mrow>')+'<div class="formula">v = s<sub>x</sub>² / n; w = s<sub>y</sub>² / m<br>p = 2 P(T<sub>df</sub> ≥ |t|)<br>95% CI = 平均差 ± t<sub>.975,df</sub>√(v+w)<br>s<sub>p</sub>² = [(n−1)s<sub>x</sub>² + (m−1)s<sub>y</sub>²] / (n+m−2)<br>g = [1−3/(4(n+m−2)−1)] × (平均差 / s<sub>p</sub>)<br>Holm: p<sub>(i)</sub> × (M−i+1) の累積最大（上限1）<br>BH: p<sub>(i)</sub> × M/i の逆方向累積最小（上限1）</div>',detail:'各クラスとその他の適格クラスを比較（両側）。同一学生の複数記録等は除外済み集合を使用。CIは未補正。gは近似補正、分母0なら欠損。両群N≥2、標準誤差>0がWelch計算条件。補正対象Mは絞り込み前の計算可能な全検定。独立観測を仮定し、配置・クラス内相関・交絡を調整しない。',r:'pt(-abs(t),df)*2; qt(.975,df); p.adjust(p,method="holm"); p.adjust(p,method="BH")'},
 {id:'cefr',title:'7. CEFR分布・目標到達率',sheets:'Faculty attainment / Class CEFR / Level CEFR / Major CEFR / Major Level CEFR',ops:'gseN gseInvalid gseMean gseMedian gseSD gseGap gseAttain gseBelow gseRate cefrN cefrPct',formula:'<div class="formula">到達率 = 100 × (x ≥ 目標点の件数) / 有効N<br>CEFR比率 = 100 × 各帯の件数 / 有効N<br>平均点差 = 平均 − 目標点</div>',detail:'GSE 10–90のみ。下限を含む。現在のアプリ定義: Pre-A1=10, A1=22, A2=30, A2+=36, B1=43, B1+=51, B2=59, B2+=67, C1=76, C2=85。欠損・範囲外は別計数。Overall・Listening・Speaking・Manner of Speakingのみ換算。換算基準の適切性そのものは検証対象外。',r:'v <- x[x>=10 & x<=90]; sum(v>=target); 100*mean(v>=target); sum(v>=lower & v<upper)'}
 ];
 const ops=new Set(plan.checks.slice(1).map(r=>r[2]));const covered=new Set(groups.flatMap(g=>g.ops.split(' ')));
 for(const op of ops)if(!covered.has(op))throw Error('Missing methodology section for '+op);
 const contents=groups.map(g=>'<section id="'+g.id+'">'+g.ops.split(' ').map(op=>'<span id="op-'+op+'"></span>').join('')+'<h2>'+g.title+'</h2><p class="muted">対応Excelシート: '+vEsc(g.sheets)+'</p>'+g.formula+'<p>'+g.detail+'</p><h3>Rでの計算例</h3><pre>'+vEsc(g.r)+'</pre><p class="muted">検証項目: '+vEsc(g.ops)+'</p></section>').join('');
 const settingRows=Object.entries(settings).map(([k,val])=>'<tr><th>'+vEsc(k)+'</th><td>'+vEsc(val===''?'指定なし':val)+'</td></tr>').join('');
 const countRows=[...new Set(plan.checks.slice(1).map(r=>r[0]))].map(sh=>'<tr><td>'+vEsc(sh)+'</td><td>'+plan.checks.slice(1).filter(r=>r[0]===sh).length+'</td></tr>').join('');
 return vPage('数式・計算方法','<h1>数式・計算方法</h1><p>出力時の分析条件と、実際に使用した計算仕様。検証レポートの項目名から該当節へ移動できます。数式はブラウザ標準のMathML・HTMLで表示し、外部サービスを使用しません。</p><section><h2>今回の出力条件</h2><div class="scroll"><table>'+settingRows+'</table></div></section><section><h2>目次</h2><nav class="toc">'+groups.map(g=>'<a href="#'+g.id+'">'+g.title+'</a>').join('')+'</nav></section>'+contents+'<section><h2>検証対象シートと件数</h2><table><thead><tr><th>シート</th><th>検証対象セル</th></tr></thead><tbody>'+countRows+'</tbody></table><p>出力時の数値をdata/checks.csvに保存し、Rで再計算します。4桁丸め値の絶対許容誤差は0.000051、未丸めp値は絶対1e−10＋相対1e−7。未定義値は欠損同士で一致と判定します。文字列・前処理・図の描画・分析方法の妥当性は対象外です。</p></section>');
}
function vReadme(settings){
 return vPage('Versant 検証ガイド','<h1>Versant 分析結果の検証</h1><p class="muted">'+vEsc(settings.version)+' · '+vEsc(settings.exportedAt)+'</p><section><h2>1. 数式・分析条件を確認</h2><p><a href="Methodology.html">Methodology.html を開く</a>。今回の分析条件・数式・対応するExcelシート・Rの計算方法を確認できます。</p><h2>2. Rで再計算</h2><p>ZIPを展開し、Positronで展開フォルダを開き、Terminalから次を実行します。R本体以外の追加パッケージは不要です。</p><pre>Rscript analysis.R</pre><p>不一致がある場合は終了コード1を返します。RコンソールからsourceするよりTerminal実行を推奨します。</p><h2>3. 結果を確認</h2><p><a href="verification/verification_report.html">verification_report.html</a>（実行後に作成）を開くと、シート単位の一致数、セル単位の差分、数式へのリンクが表示されます。</p><p><a href="verification/verification_results.csv">verification_results.csv</a>（実行後に作成）も利用できます。</p></section><section><h2>ファイル構成</h2><pre>Versant_Statistics.xlsx\nREADME.html\nMethodology.html\nanalysis.R\ndata/\n  analysis_data.csv\n  sets.csv\n  checks.csv\n  tests.csv\n  analysis_settings.json\nverification/  (R実行後)\n  verification_results.csv\n  verification_report.html</pre><p>検証予定セル数: '+vEsc(settings.checkedCells)+'</p><h3>検証範囲と情報管理</h3><p>出力時点のExcel数値のスナップショットと、得点からの独立再計算を比較します。後から編集したExcelファイル自体、TIN照合・受験選択・グループ所属、図の描画、分析手法の妥当性は検証しません。得点やクラス属性を含むため学内規程に従い、外部に公開しないでください。</p></section>');
}

async function exportVerification(){
 if(!data?.hasResults)return;
 const btn=$('verificationExport');btn.disabled=true;
 try{
  if(!window.JSZip)throw Error(tr('ZIPライブラリを読み込めません','ZIP library unavailable'));
  const a=analysisSelection(),wb=buildAnalysisWorkbook(a,true),plan=verificationPlan(wb,a),zip=new JSZip();
  zip.file('Versant_Statistics.xlsx',XLSX.write(wb,{bookType:'xlsx',type:'array'}));
  zip.file('analysis.R',verificationR);
  zip.file('data/analysis_data.csv',vCsv(plan.scoreRows));zip.file('data/sets.csv',vCsv(plan.defs));zip.file('data/checks.csv',vCsv(plan.checks));zip.file('data/tests.csv',vCsv(plan.tests));
  const settings={version:document.querySelector('header h1 small')?.textContent,exportedAt:new Date().toISOString(),analysisView:$('analysisSection').value,mode:a.mode,metric:a.metric,grouping:a.grouping,classFilter:$('filter').value,teacherFilter:$('teacher').value?'Applied (redacted)':'',delivery:$('statDelivery').value,level:$('statLevel').value,major:$('statMajor').value,profileTarget:$('profileTarget').value,radarOutliers:$('radarOutliers').value,benchmarkTarget:$('benchClass').value,benchmarkUpper:$('benchPercent').value,benchmarkPercentile:$('benchQuantile').value,inferenceCorrection:$('inferCorrection').value,inferenceOutliers:$('inferOutliers').value,facultyGoal:$('facultyGoal').value,checkedCells:plan.checks.length-1};
  zip.file('data/analysis_settings.json',JSON.stringify(settings,null,2));zip.file('README.html',vReadme(settings));zip.file('Methodology.html',vMethodology(settings,plan));saveBlob(await zip.generateAsync({type:'blob'}),'Versant_Analysis_Verification.zip');
  $('verificationMessage').textContent=tr('検証対象セル数：','Numeric cells to check: ')+(plan.checks.length-1);
 }catch(e){$('verificationMessage').textContent=tr('検証出力エラー：','Verification export error: ')+e.message}finally{btn.disabled=false}
}
