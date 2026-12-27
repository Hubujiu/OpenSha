"use strict";
const $ = selector => document.querySelector(selector);
const rows = JSON.parse($("#records").textContent);
const element = (tag, text="", cls="") => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.textContent = text;
  return n;
};
const link = (url, label) => {
  const a = element("a",label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noreferrer";
  return a;
};
const batch = $("#batch"), state = $("#state"), query = $("#query"), nav = $("nav");
const color = s => s === "待修" || s === "待核" ? "warn" : s === "待复核" ? "good" : "";
const byId = new Map(rows.map(r=>[r.id,r]));
const start = byId.get(location.hash.slice(1)) || rows.find(r=>r.record) || rows[0];
let active = start, shown = [], mode = "pair", background = "grid", part = "both";
function options(control, all, values) {
  control.add(new Option(all,""));
  for (const s of new Set(values)) control.add(new Option(s,s));
}
options(batch,"全部批次",rows.map(r=>r.batch));
options(state,"全部进度",rows.map(r=>r.state));
const total = $("#total");
total.append("已记录 ",element("strong",rows.filter(r=>r.record).length)," / ",rows.length,
  "　·　待核 ",element("strong",rows.filter(r=>r.state==="待核").length));
const dialog = $("dialog");
$("dialog button").onclick = () => dialog.close();
$("#zoom").onclick = () => dialog.close();
dialog.onclose = () => $("#zoom").replaceChildren();
const layersButton = $('#view [data-v="layers"]');
layersButton.hidden = !rows.some(r=>r.layers);
if (!layersButton.hidden) total.append("　·　分层试稿 ",element("strong",rows.filter(r=>r.layers).length));
function panel(label, desc, src, css, note) {
  const figure = element("figure"), head = element("figcaption");
  head.append(element("b",label),element("small",desc));
  const holder = element(src ? "button" : "div","","plate " + css);
  if (src) {
    const alt = active.name + " · " + label;
    holder.setAttribute("aria-label","放大" + alt);
    holder.onclick = () => {
      $("#zoom").replaceChildren(...Array.from(holder.children, im=>im.cloneNode()));
      dialog.showModal();
    };
    for (const path of [src].flat()) {
      const im = element("img");
      im.alt = alt;
      if (mode === "mini" && css.includes("generated")) im.className = "fitted";
      im.onerror = () => {holder.textContent = "本地文件不可用"; holder.disabled = true};
      im.src = path;
      holder.append(im);
    }
  } else holder.textContent = desc;
  figure.append(head,holder,element("p",note,"note"));
  return figure;
}
function paint() {
  const r = active, src = r.source, area = $("#pictures"), trace = $("#trace");
  for (const btn of $("#view").children) btn.setAttribute("aria-pressed",String(btn.dataset.v === mode));
  for (const btn of $("#background").querySelectorAll("button")) btn.setAttribute("aria-pressed",String(btn.dataset.v === background));
  area.className = "pair " + mode;
  area.replaceChildren(panel("图鉴原画",src ? src.width+" × "+src.height : "等待版本核对",src?.file,"source",
    src ? src.title.replace(/^文件:/,"")+"　·　"+src.artist : "缺少对应版本的可用原画时暂停该项。"));
  if (!r.drafts.length) {
    area.append(panel("Studio 评审稿",src?"尚未出稿":"暂停制作","","","没有使用文字草案或其他皮肤补画。"));
  }
  const names = {pass:"达到 3%",tight:"留白偏窄",touching:"主体触边"};
  r.drafts.forEach((d,i) => {
    if (mode !== "history" && i !== r.chosen) return;
    const label = (i===0?"首稿":"第 "+(i+1)+" 稿")+(i===r.chosen?" · 当前选择":"");
    const note = mode==="history" ? d.review : "左、上、右、下留白　"+d.margins.join(" / ")+" px　·　α ≥ 128";
    area.append(panel(label,names[d.status],d.file,"generated "+background,note));
  });
  const layerMode = mode === "layers";
  $("#layer-tools").hidden = !layerMode;
  $("#layer-note").hidden = !layerMode;
  if (layerMode) {
    const layers = r.layers;
    for (const button of $("#stack").children) {
      button.disabled = !layers;
      button.setAttribute("aria-pressed",String(button.dataset.part === part));
    }
    $("#coverage").textContent = "";
    $("#layer-note").textContent = "这一版尚无配对的分层记录。";
    if (layers) {
      const d = r.drafts[r.chosen], {paper,figure,coverage} = layers;
      const separate = layers[part];
      const label = {figure:"透明人物",paper:"纸底",both:"纸底与人物叠放"}[part];
      const images = separate ? separate.file : [paper.file,figure.file];
      $("#coverage").textContent = "轮廓交并比 " + (coverage.ratio*100).toFixed(2) + "%　·　α ≥ 128";
      $("#layer-note").replaceChildren(element("strong",layers.status+"　",layers.status==="需修改"?"warn":"good"),layers.review);
      area.replaceChildren(
        panel("当前选稿","第 "+(r.chosen+1)+" 稿",d.file,"generated "+background,r.note),
        panel(label, separate ? names[separate.status] : "原坐标",images,"generated "+background,
          separate ? separate.note : "与选稿相比，叠放后轮廓少 "+coverage.missing+" 像素，多 "+coverage.extra+" 像素。另需目检面容、器物、边框和光影。")
      );
    }
  }
  trace.replaceChildren();
  trace.append(element("p",r.id+"　·　图鉴修订 "+r.rev+"　·　"+r.task));
  if (src) {
    trace.append(element("p","原画 SHA-256　"+src.digest));
    if (src.rename) trace.append(element("p",src.rename));
  }
  r.drafts.forEach((d,i)=>{
    const detail = element("p");
    detail.append(link(d.file,"第 "+(i+1)+" 稿"),"　",d.role.join(" → "),"　",link(d.args,"实际输入与提示词"));
    trace.append(detail,element("p",d.width+" × "+d.height+"　·　"+names[d.status]+"　·　四边余量 "+d.margins.join(" / ")+" px　·　四角 α "+d.corners.join(" / ")),
      element("p","PNG SHA-256　"+d.sha));
  });
  if (r.layers) {
    for (const [k,label] of [["figure","透明人物"],["paper","纸底"]]) {
      const d=r.layers[k], detail=element("p");
      detail.append(link(d.file,label),"　",link(d.args,"分层输入与提示词"),"　",names[d.status]);
      trace.append(detail,element("p","左上右下余量 "+d.margins.join(" / ")+" px"),
        element("p","PNG SHA-256　"+d.sha));
    }
  }
}
function select(r,scroll=false) {
  active = r;
  $("#content").hidden = !r;
  $("#empty").hidden = !!r;
  if (!r) return;
  const index = shown.indexOf(r);
  $("#prev").disabled = index<=0;
  $("#next").disabled = index>=shown.length-1;
  nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const selected = nav.children[index];
  selected.setAttribute("aria-current","true");
  if (scroll) {
    if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = selected.offsetLeft - nav.clientWidth / 2 + selected.offsetWidth / 2;
    else nav.scrollTop = selected.offsetTop - nav.offsetTop - nav.clientHeight/2 + selected.offsetHeight/2;
  }
  document.title = r.name+" · "+r.version+"  |  OpenSha 立绘对照册";
  $("h1").textContent = r.name;
  $("#subtitle").textContent = [r.version,r.camp,r.pack].filter(Boolean).join("　/　");
  $("#identity").textContent = r.batch + "　·　" + r.id;
  $("#notes").replaceChildren(element("span",r.state,"state "+color(r.state)),r.note);
  $("#source").replaceChildren(link(r.article+"?oldid="+r.rev, "图鉴修订 "+r.rev+" ↗"));
  if (r.source) $("#source").append("　",link(r.source.url,"原画文件 ↗"));
  function describe(selector, data, fields) {
    const list = $(selector);
    list.replaceChildren();
    if (!data) return;
    for (const [k,label] of Object.entries(fields)) {
      const entry = element("div");
      entry.append(element("dt",label),element("dd",data[k]));
      list.append(entry);
    }
  }
  describe("#portrait",r.record,{face:"骨相与神情",build:"身量与轮廓",pose:"动作与握点",
    palette:"主色与光向",scene:"场景与遮挡",contrast:"近似角色辨识"});
  const audit = r.inspection;
  $("#inspection").hidden = !audit;
  $("#inspection summary").textContent = audit ?
    "独立复核　·　选稿" + audit.imageStatus + "　·　分层" + audit.layerStatus : "";
  describe("#inspection dl",audit,{face:"相貌与体态",clothes:"冠服",pose:"姿势",props:"器物与握持",
    camera:"构图与裁切",scene:"背景与光向",review:"选稿意见",layerReview:"分层意见"});
  paint();
  if (location.hash !== "#"+r.id) history.replaceState(null,"","#"+r.id);
}
function filter() {
  const q = query.value.trim().toLowerCase();
  shown = rows.filter(r => (!batch.value || batch.value===r.batch) && (!state.value || state.value===r.state) &&
    (!q || [r.name,r.id,r.version,r.pack,r.batch,r.camp].join(" ").toLowerCase().includes(q)));
  $("#result").textContent = shown.length+" 个版本";
  nav.replaceChildren();
  shown.forEach((r,i)=>{
    const btn = element("button"), caption = element("span",r.name);
    caption.append(element("small",r.batch+" · "+r.version));
    btn.append(element("span",String(i+1).padStart(2,"0"),"num"),caption,element("i",r.state,color(r.state)));
    btn.onclick = () => select(r);
    nav.append(btn);
  });
  select(shown.includes(active)? active : shown[0],true);
}
batch.onchange = state.onchange = query.oninput = filter;
$("#reset").onclick = () => {query.value=batch.value=state.value="";filter()};
const move = step => {const r=shown[shown.indexOf(active)+step];if(r)select(r,true)};
$("#prev").onclick = () => move(-1);
$("#next").onclick = () => move(1);
$("#view").onclick = e => {if(e.target.dataset.v){mode=e.target.dataset.v;paint()}};
$("#stack").onclick = e => {if(e.target.dataset.part){part=e.target.dataset.part;paint()}};
$("#background").onclick = e => {if(e.target.dataset.v){background=e.target.dataset.v;paint()}};
document.addEventListener("keydown",e=>{
  if (!active || dialog.open || e.target.matches("input,select") || e.altKey || e.ctrlKey || e.metaKey) return;
  if (["ArrowLeft","ArrowRight"].includes(e.key)) {e.preventDefault();move(e.key==="ArrowLeft"?-1:1)}
});
window.addEventListener("hashchange",()=>{
  const r=byId.get(location.hash.slice(1));
  if (r){active=r;$("#reset").click()}
});
filter();
