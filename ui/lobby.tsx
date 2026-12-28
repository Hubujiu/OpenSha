import { type AnimatedValue, Canvas, Image, Text, View } from "nsh";
import { portraits, smallPortraits } from "../art/assets.ts";
import { forms } from "../standard/contest.ts";
import { brush, gold, ivory } from "./pieces.tsx";
import { groups, layoutName, layouts } from "./session.ts";
import type { muster } from "./muster.tsx";

// One row of six per session group, in layout order.
const banners=[
  ["曹操","刘备","孙权","司马懿","张辽","貂蝉"],
  ["吕布","张飞","大乔","周瑜","赵云","马超"],
  ["张辽","曹操","关羽","甘宁","黄盖","孙尚香"],
  ["许褚","刘备","夏侯惇","吕布","甄姬","赵云"],
  ["郭嘉","吕蒙","诸葛亮","马超","张飞","黄月英"],
  ["孙权","关羽","貂蝉","陆逊","司马懿","孙尚香"],
];

const press={transform:[{translateY:2},{scale:.968}],opacity:.88};
const shadow="0 2px 4px #080604";
const dark="#100e10";

// Fine, stepped corners leave the illustrations open to the edge.
export function corners(chosen:boolean) {
  return <Canvas class="absolute inset-0" style={{pointerEvents:"none"}} draw={(g,{width:w,height:h})=>{
    const d=Math.min(14,h*.14), pad=4;
    g.strokeStyle=chosen?"#ffe59e":"#f1ce8fbb";g.lineWidth=chosen?1.8:1;
    for(const sx of [1,-1])for(const sy of [1,-1]){
      const x=sx>0?pad:w-pad,y=sy>0?pad:h-pad;
      g.beginPath();g.moveTo(x+d*sx,y);g.lineTo(x+4*sx,y);g.lineTo(x+4*sx,y+4*sy);
      g.lineTo(x,y+4*sy);g.lineTo(x,y+d*sy);g.stroke();
    }
  }}/>;
}

export function heading(text:string,size:number,rule:number) {
  const line=(right:boolean)=><View class="flex-row items-center" style={{width:rule}}>
    <View style={{width:rule,height:1,backgroundImage:"linear-gradient("+(right?90:270)+"deg,#ecc98e,#ecc98e00)"}}/>
    <View class="absolute" style={{left:right?0:rule-6,width:6,height:6,backgroundColor:gold,transform:[{rotate:"45deg"}]}}/>
  </View>;
  return <View class="flex-row items-center justify-center" style={{gap:12}}>
    {line(false)}
    <Text role="header" style={{fontFamily:brush,fontSize:size,color:"#ffe6ac",letterSpacing:3,textShadow:shadow}}>{text}</Text>
    {line(true)}
  </View>;
}

function action(start:()=>void,height:number,width:number,label:string) {
  return <View role="button" testID="new" accessibilityLabel={label} onPress={start}
    class="items-center justify-center" activeStyle={press} style={{height,width}}>
    <Canvas class="absolute inset-0" style={{pointerEvents:"none"}} draw={(g,{width:w,height:h})=>{
      const layer=(pad:number,offset:number,top:string,base:string)=>{
        const shade=g.createLinearGradient(0,0,0,h);
        shade.addColorStop(0,top);shade.addColorStop(1,base);
        const mid=(h-4)*.5+offset, a=pad+offset, b=h-4-pad+offset,cut=h*.28;
        g.fillStyle=shade;g.beginPath();
        g.moveTo(pad,mid);g.lineTo(pad+cut,a);g.lineTo(w-pad-cut,a);
        g.lineTo(w-pad,mid);g.lineTo(w-pad-cut,b);g.lineTo(cut+pad,b);g.closePath();g.fill();
      };
      layer(0,4,"#946139","#341006");layer(0,0,"#ffebac","#b87d36");
      layer(2,0,"#8e2610","#40140d");layer(4,0,"#f6b774","#b37030");
      layer(5,0,"#c7471f","#781809");
    }}/>
    <Text style={{fontFamily:brush,fontSize:Math.min(height*.51,width*.175),color:"#fff1c2",textShadow:shadow,paddingBottom:4}}>{label}</Text>
  </View>;
}

function side(id:string,label:string,hero:string,run:()=>void,width:number,height:number){
  const size=Math.min(height-6,width*.245);
  return <View testID={id} role="button" accessibilityLabel={label} onPress={run} activeStyle={press}
    class="flex-row items-center justify-center" style={{width,height,gap:width<104?3:7,
      backgroundImage:"linear-gradient(180deg,#312c26ef,#100f11f7)",borderWidth:1,borderRadius:4,borderColor:"#be945b"}}>
    <Image src={smallPortraits[hero]} class="object-cover"
      style={{width:size,height:size,borderRadius:size/2,objectPosition:"center 18%"}}/>
    <Text style={{fontFamily:brush,fontSize:Math.min(21,width*(label.length===2?.22:.15),height*.5),color:ivory}}>{label}</Text>
  </View>;
}

export function lobby(width:number,height:number,selected:number,select:(n:number)=>void,reveal:AnimatedValue,
  click:()=>void,begin:()=>void,back:()=>void,saved:string,resume:()=>void,notice:string,gallery:()=>void,trial:()=>void,
  order:ReturnType<typeof muster>) {
  const tap=(run:()=>void)=>()=>{click();run()};
  const layout=layouts[selected],roles=layout.identity?.roles,page=Math.floor(selected/6);
  const compact=height<480,narrow=width<540;
  const columns=narrow && height>=width*1.28?2:3,rows=6/columns;
  const fraction=narrow ? .92 : width<820 ? .86 : .7;
  const span=Math.round(Math.min(1020,width*fraction,Math.max(470,height*1.52)));
  const gap=Math.max(5,Math.min(16,Math.round(Math.min(height*.019,span*.023))));
  const titleSize=Math.min(44,Math.max(23,Math.min(height*.058,width*.083)));
  const tabHeight=Math.min(54,Math.max(32,height*.068));
  const buttonHeight=Math.min(68,Math.max(42,height*.089));
  const copySize=compact||width<360?13:Math.min(18,Math.round(span/52)+7);
  const lines=Math.min(3,Math.max(1,Math.ceil(46*copySize/span)));
  const detailHeight=(copySize+6)*lines;
  const extras=(saved?36+gap:0)+(notice?36+gap:0);
  const available=height-titleSize*1.35-tabHeight-buttonHeight-detailHeight-extras-(rows+5)*gap;
  const cardHeight=Math.max(44,Math.min(212,span/columns*(narrow ? .88:.65),Math.floor(available/rows)));
  const rowWidth=Math.min(span,612),cta=rowWidth*.394, flank=(rowWidth-cta-2*gap)/2;
  const fade=(at:number)=>reveal.interpolate({inputRange:[0,at,at+.52,1],outputRange:[.08,.12,1,1]});
  const detail=roles?["主公","忠臣","反贼","内奸"].map(r=>r+" "+roles.filter(role=>role===r).length).join("     "):
    layout.seats.length+" 人 · "+forms[layout.contest!][1];

  return <View class="flex-1 items-center justify-center" style={{backgroundColor:"#060a123a"}}>
    <View testID="lobby" class="items-center" style={{width:span,gap}}>
      <View class="flex-row w-full items-center justify-center" style={{height:titleSize*1.35}}>
        {heading(roles?"身份局":layoutName(selected),titleSize,narrow?5:span*.15)}
        <View class="absolute justify-center" testID="home" role="button" accessibilityLabel="返回"
          activeStyle={press} onPress={tap(back)} style={{left:0,height:Math.max(34,titleSize),paddingRight:8}}>
          <Text style={{color:ivory,fontSize:narrow?14:17,textShadow:shadow}}>‹ 返回</Text>
        </View>
        <View class="absolute" style={{right:0}}>
          {side("trial",narrow?"残局":"双人残局","吕布",tap(trial),narrow?63:128,Math.max(32,titleSize))}
        </View>
      </View>
      {saved!=="" && <View class="flex-row items-center justify-center" style={{gap:10,height:36}}>
        <Text style={{color:ivory,fontSize:narrow?13:16,textShadow:shadow}}>{saved}</Text>
        <View role="button" testID="resume" accessibilityLabel="继续对局" activeStyle={press} onPress={tap(resume)}
          class="justify-center" style={{height:35,paddingHorizontal:14,borderRadius:4,borderWidth:1,borderColor:gold,backgroundColor:"#642014"}}>
          <Text style={{color:ivory,fontWeight:600,fontSize:15}}>继续对局</Text>
        </View>
      </View>}
      <View class="flex-row items-center w-full" style={{height:tabHeight,backgroundColor:"#100f14df",
        borderTopWidth:1,borderBottomWidth:1,borderColor:"#ae8a58"}}>
        {groups.map((label,i)=><View class="flex-1 items-center justify-center h-full" testID={"group-"+i}
          role="button" accessibilityState={{selected:i===page}} accessibilityLabel={label+"模式"} activeStyle={press}
          onPress={tap(()=>select(i*6))} style={{backgroundImage:i===page?"linear-gradient(180deg,#622113,#a5371f)":undefined,
            borderRightWidth:i===5?0:1,borderColor:"#83643974"}}>
          <Text style={{fontFamily:brush,color:i===page?"#ffedb6":"#e7d1ae",fontSize:Math.min(25,span/18,tabHeight*.59),textShadow:shadow}}>{label}</Text>
          {i===page && <View class="absolute" style={{bottom:0,height:2,width:"100%",backgroundColor:"#ffda87"}}/>}
        </View>)}
      </View>
      {Array.from({length:rows},(_,row)=><View class="flex-row w-full" style={{gap,opacity:fade(.04+.1*row)}}>
        {Array.from({length:columns},(_,col)=>{
          const slot=row*columns+col,index=page*6+slot,chosen=index===selected,label=layoutName(index);
          return <View class="flex-1 overflow-hidden" testID={"mode-"+index} role="button"
            accessibilityLabel={label} accessibilityState={{selected:chosen}} onPress={tap(()=>select(index))}
            activeStyle={press} style={{height:cardHeight,borderRadius:5,borderWidth:chosen?2:1,
              boxShadow:chosen?"0 0 13px #ffc5509e":"0 4px 8px #080707b0",borderColor:chosen?"#ffe08b":"#b58b53",backgroundColor:dark}}>
            <Image src={portraits[banners[page][slot]]} class="absolute inset-0 w-full h-full object-cover"
              style={{objectPosition:"center 13%",opacity:chosen?1:.87}}/>
            <View class="absolute inset-0 items-center justify-end" style={{paddingBottom:Math.min(11,cardHeight*.056),
              backgroundImage:"linear-gradient(180deg,#10080500 30%,#1008050a 52%,"+(chosen?"#7c1b09":"#0d0b0b")+")"}}>
              <Text style={{fontFamily:brush,fontSize:Math.max(15,Math.min(30,cardHeight*.23,span/columns*.157)),
                color:chosen?"#ffeda8":ivory,textShadow:shadow}}>{label}</Text>
            </View>
            {corners(chosen)}
            {chosen && <View class="absolute items-center justify-center" style={{top:0,right:10,width:compact?21:26,height:compact?23:32,
              backgroundColor:"#982818",borderWidth:1,borderColor:gold,borderBottomLeftRadius:4,borderBottomRightRadius:4}}>
              <Text style={{color:"#ffe8a1",fontSize:compact?14:18}}>✓</Text>
            </View>}
          </View>
        })}
      </View>)}
      <View class="w-full justify-center" style={{height:detailHeight,opacity:fade(.34),
        backgroundImage:"linear-gradient(90deg,#090b0f00,#090b0faa 20%,#090b0faa 80%,#090b0f00)"}}>
        <Text testID="mode-detail" style={{color:ivory,fontSize:copySize,lineHeight:copySize+6,textAlign:"center",textShadow:shadow}}>{detail}</Text>
      </View>
      {notice!=="" && <Text style={{color:"#ffcb96",fontSize:13,textShadow:shadow}}>{notice}</Text>}
      <View class="flex-row items-center justify-center" style={{gap,width:rowWidth}}>
        {side("gallery-open","图鉴","孙尚香",tap(gallery),flank,buttonHeight*.82)}
        {action(tap(begin),buttonHeight,cta,order.chosen()?"点将出战":"开始选将")}
        {order.entry("lobby-muster",flank,buttonHeight*.82)}
      </View>
    </View>
  </View>;
}
