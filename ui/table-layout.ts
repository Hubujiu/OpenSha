export interface SeatBox { x:number; y:number; w:number; h:number }

// Walk from the lower left around the table to the lower right. Seat 1
// is next to the viewer on the right. Reserve a clear rectangle for plays.
export function tableLayout(width:number, height:number, count:number) {
  const phone = width < 590 && height > width;
  const short = height < 510;
  const tight = phone || short || width < 880;
  const pad = phone || short ? 6 : Math.min(24, Math.round(width*.014));
  const strip = short ? 16 : tight ? 19 : 23;
  const band = phone ? 39 : 0;
  const dock = Math.min(332, Math.floor(height*(phone?.202:short?.305:.292))) + band;
  const selfH = Math.floor(Math.min(dock-strip-band-5, width*(phone?.354:.225)));
  const selfW = Math.round(selfH*.724);
  const self = {x:width-pad-selfW,y:height-strip-selfH-3,w:selfW,h:selfH};
  const controlsH = phone ? 76 : short ? 42 : tight ? 54 : 68;
  const controlsY = height-dock-controlsH;
  const header = phone || width < 660 ? 48 : short ? 40 : 58;
  const wings = count <= 2 ? 0 : count >= 6 || (phone && count >= 5) ? 2 : 1;
  const across = count-2*wings;
  const single = count === 1;
  const gap = Math.max(5, Math.floor(Math.min(height*.025,width*.018)));
  const below = phone || width < 660 || across > 3 && width < 940;
  const top = below ? header : Math.max(5,Math.floor(height*.015));
  const topWidth = below ? width-2*pad : width-2*(tight?166:207);
  const wingHeight = (height-dock-header-gap*(wings+1))/Math.max(1,wings)-strip;
  const maxW = Math.min((topWidth+gap)/Math.max(1,across)-gap,width*(phone?.22:single?.24:.164));
  const h = Math.floor(Math.min(370, maxW/.724, wings ? wingHeight : Infinity,
    height*(single?.31:phone?.167:short?.237:.255), (controlsY-top-strip)*.54));
  const w = Math.round(h*.724);
  const step = across <= 1 ? 0 : Math.min(w+(topWidth-across*w)/(across-1),w*1.44);
  const inset = Math.round(Math.max(pad, Math.min(width*.045,(width-3*w)*.13)));
  const wingStart = Math.max(header+gap,phone ? top+h+strip+gap :
    Math.round((height-dock+header-wings*(h+strip)-(wings-1)*gap)*.5));
  const wingEnd = height-dock-h-strip-4;
  const seats:SeatBox[] = [];
  for (let i=0;i<count;i++) {
    const left = i<wings, right = i>=count-wings;
    const level = left ? wings-1-i : i-(count-wings);
    const x = left ? inset : right ? width-inset-w : (width-w)/2+(i-wings-(across-1)/2)*step;
    const y = left || right ? (level===0 ? wingStart : wingEnd) : top;
    seats.push({x:Math.round(x),y,w,h});
  }
  const ceiling = top+h+strip+2;
  const middleWidth = width-2*(wings ? inset+w+gap : pad);
  return {seats, self, pad, dock, band, strip, tight, phone, short, header, controlsH, controlsY,
    middleWidth, ceiling, centerY:Math.round((controlsY+ceiling)/2)};
}

// Keep the full rank/suit edge exposed even on a phone. Long hands scroll
// horizontally once overlapping further would hide the printed corner.
export function handLayout(width:number, height:number, count:number) {
  const w = Math.round(Math.min(height*.7, width/(1+Math.min(5,Math.max(0,count-1))*.49)));
  const h = Math.round(w/.7);
  const dx = count<=1 ? w : Math.max(Math.round(w*.4),Math.min(w+4,Math.floor((width-w)/(count-1))));
  return {w,h,dx,span:w+dx*Math.max(0,count-1)};
}
