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
// Composite before scaling so adjacent pixels do not leave a translucent seam.
// Give both panes the same sampling filter, including on high-DPI screens.
const fullSize = new WeakMap();
function fitPreview(canvas) {
  const full = fullSize.get(canvas);
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const scale = Math.min(box.width / full.width, box.height / full.height) * devicePixelRatio;
  const width = Math.min(full.width, Math.max(2, Math.round(full.width * scale / 2) * 2));
  if (canvas.width === width) return;
  canvas.width = width;
  canvas.height = Math.round(width * full.height / full.width);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(full,0,0,canvas.width,canvas.height);
}
const previewSize = new ResizeObserver(entries=>{
  for (const {target} of entries) {
    if (target.isConnected) fitPreview(target);
    else previewSize.unobserve(target);
  }
});
function stackImages(holder, compare=false) {
  const images = Array.from(holder.querySelectorAll("img"));
  if (images.length < 2 && !compare) return;
  for (const img of images) img.style.visibility = "hidden";
  Promise.all(images.map(img=>img.decode())).then(()=>{
    if (!images.every(img=>img.parentElement === holder) || !holder.isConnected) return;
    const full = document.createElement("canvas");
    full.width = images[0].naturalWidth;
    full.height = images[0].naturalHeight;
    const context = full.getContext("2d");
    for (const img of images) context.drawImage(img,0,0);
    const preview = document.createElement("canvas");
    preview.width = 1;
    preview.setAttribute("aria-hidden","true");
    fullSize.set(preview,full);
    holder.append(preview);
    fitPreview(preview);
    previewSize.observe(preview);
  }).catch(()=>{
    if (!images.every(img=>img.parentElement === holder)) return;
    holder.textContent = "图片无法显示，请检查本地 PNG 是否齐全。";
  });
}
function panel(label, desc, src, css, note) {
  const figure = element("figure"), head = element("figcaption");
  head.append(element("b",label),element("small",desc));
  const holder = element(src ? "button" : "div","","plate " + css);
  if (src) {
    const alt = active.name + " · " + label;
    holder.setAttribute("aria-label","放大" + alt);
    const compare = mode === "layers" && part === "both" && css.includes("generated") && !!active.layers;
    holder.onclick = () => {
      $("#zoom").replaceChildren(...Array.from(holder.querySelectorAll("img"), im=>im.cloneNode()));
      stackImages($("#zoom"),compare);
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
    stackImages(holder,compare);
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
    if (["underpaint","foreground","card"].includes(part) && ! (part==="card" ? layers?.card : layers?.[part])) part = "both";
    for (const button of $("#stack").children) {
      button.hidden = ["underpaint","foreground","card"].includes(button.dataset.part) && !layers?.[button.dataset.part];
      if (button.dataset.part === "paper") button.textContent = layers?.exact ? "原位纸底" : "纸底";
      button.disabled = !layers;
      button.setAttribute("aria-pressed",String(button.dataset.part === part));
    }
    $("#coverage").textContent = "";
    $("#layer-note").textContent = "这一版尚无配对的分层记录。";
    if (layers) {
      const d = r.drafts[r.chosen], {paper,figure,coverage} = layers;
      const separate = layers[part];
      const label = {figure:"透明人物",paper:layers.exact ? "原位纸底" : "纸底",
        underpaint:"补全背景",foreground:"独立前景",card:"卡位对照",both:layers.foreground?"纸底、人物与前景叠放":"纸底与人物叠放"}[part];
      const images = separate ? separate.file : [paper.file,figure.file,...(layers.foreground?[layers.foreground.file]:[])];
      const verdict = layers.exact ? layers.exact.pixels.toLocaleString("zh-CN") + " 个像素逐通道一致" : "";
      $("#coverage").textContent = verdict || "轮廓交并比 " + (coverage.ratio*100).toFixed(2) + "%　·　α ≥ 128";
      const needsWork = layers.status === "需修改" || r.inspection?.layerStatus === "需修改";
      $("#layer-note").replaceChildren(element("strong",needsWork ? "需修改　" : "待复核　",needsWork ? "warn":"good"),
        r.inspection?.layerReview || layers.review);
      if (part==="card" && layers.card) {
        const card=layers.card;
        area.className="pair history card-evidence";
        area.replaceChildren(panel("母稿卡位","112 × 160",card.master,"generated "+background,"离线固定尺寸采样"),
          panel("叠层卡位","112 × 160",card.composite,"generated "+background,"三层原位叠放后等比例采样"),
          panel("卡位差异",card.mismatches+" 像素",card.diff,"generated "+background,"红色标记差异；透明表示没有可见差异。不是实际设备截图。"));
      } else area.replaceChildren(
        panel("当前选稿","第 "+(r.chosen+1)+" 稿",d.file,"generated "+background,r.note),
        panel(label, separate ? (layers.foreground ? "独立层边界记录（非母稿门禁）" : names[separate.status]) : "原坐标",images,"generated "+background,
          separate ? separate.note : layers.exact ? (layers.foreground ? "按原尺寸依次叠放纸底、人物、前景，保留选稿的颜色和透明度。":"按原尺寸合成人物与原位纸底，保留选稿的颜色和透明度。") +
            (layers.underpaint ? "补全背景仅供单独查看。" : "人物遮住的区域在纸底上透明。") :
            "与选稿相比，叠放后轮廓少 "+coverage.missing+" 像素，多 "+coverage.extra+" 像素。另需目检面容、器物、边框和光影。")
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
    const parts = [["figure","透明人物"],["paper",r.layers.exact ? "原位纸底" : "纸底"]];
    if (r.layers.foreground) parts.push(["foreground","独立前景"]);
    if (r.layers.exact) {
      const {mask,trial} = r.layers;
      trace.append(link(mask.file,r.layers.foreground?"三值蒙版":"二值蒙版"),element("p","PNG SHA-256　"+mask.sha));
      if (trial) {
        trace.append(link(trial.figure.file,"分层前的人物试稿"),link(trial.figure.args,"　试稿输入与提示词"),
          element("p","初次分层记录　"+trial.review));
        parts.push(["underpaint","补全背景"]);
      }
    }
    for (const [k,label] of parts) {
      const d=r.layers[k], detail=element("p");
      detail.append(link(d.file,label),"　",r.layers.foreground ? "独立层边界（非母稿门禁）" : names[d.status]);
      if (d.args) detail.append("　",link(d.args,"分层输入与提示词"));
      trace.append(detail,element("p","左上右下余量 "+d.margins.join(" / ")+" px"),
        element("p","PNG SHA-256　"+d.sha));
    }
    if (r.layers.card) for (const k of ["master","composite","diff"]) trace.append(element("p","卡位 "+k+" SHA-256 "+r.layers.card.sha256[k]));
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
