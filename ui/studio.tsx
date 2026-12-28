import { Image, Scroll, Text, View, signal } from "nsh";
import { studioPortraits } from "../art/studio.ts";
import { brush, button, gold, ivory, line, soft } from "./pieces.tsx";

// This is a visible review surface for the existing completed selections.
// Match portraits continue to use art/assets.ts and never read this registry.
export function studioGallery() {
  const index=signal(0),light=signal(false),cardSize=signal(false),layer=signal(0);
  function select(i:number){index.set(Math.max(0,Math.min(studioPortraits.length-1,i)));layer.set(0);}
  function page(width:number,height:number,back:()=>void) {
    const current=index(),item=studioPortraits[current];
    const image=item.layers && layer()>0?(layer()===1?item.layers.figure:item.layers.paper):item.image;
    const narrow=width<620 && height>width,tight=height<480,pad=tight?8:12;
    const inner=height-2*pad-131;
    const cols=narrow?4:tight?6:5,rows=tight?1:2,capacity=cols*rows;
    const begin=Math.floor(current/capacity)*capacity;
    const previewHeight=narrow?Math.min(260,inner*.48):Math.min(540,inner);
    const previewWidth=Math.floor(previewHeight*2/3);
    const leftWidth=narrow?width-2*pad:Math.max(previewWidth+16,width*.34);
    const rightWidth=narrow?width-2*pad:width-2*pad-leftWidth-14;
    const gap=tight?5:7;
    const detailHeight=tight?93:narrow?previewHeight:141;
    const gridHeight=narrow?inner-previewHeight-10:inner-detailHeight-10;
    const thumbHeight=Math.max(42,Math.min(174,(gridHeight-(rows-1)*gap)/rows,(rightWidth-(cols-1)*gap)/cols*1.5));
    const thumbWidth=Math.floor(thumbHeight*2/3);
    const paper=light()?"#f4ead5":"#211c18";
    const preview=<View class="items-center justify-center" style={{width:previewWidth,height:previewHeight,
      backgroundColor:paper,borderRadius:7,borderWidth:1,borderColor:line}}>
      <Image testID="studio-preview" src={image} class="object-contain"
        accessibilityLabel={item.name+" · "+item.version+" · Studio 评审稿"}
        style={{width:cardSize()?Math.min(112,previewWidth):previewWidth*.94,
          height:cardSize()?Math.min(160,previewHeight):previewHeight*.94}} />
    </View>;
    const details=<Scroll style={{maxHeight:detailHeight,flexShrink:1}}>
      <View style={{gap:tight?3:6,paddingHorizontal:2}}>
        <Text testID="studio-name" style={{fontFamily:brush,fontSize:tight?24:31,color:ivory}}>{item.name}</Text>
        <Text testID="studio-version" style={{fontSize:tight?12:15,color:gold}}>{item.version+(item.kind==="b01"?" · 制作者 ":" · 原画师 ")+item.artist}</Text>
        <Text testID="studio-status" style={{fontSize:tight?11:13,color:gold}}>{item.kind==="b01"?"原创候审稿 · CC BY 4.0":"评审稿 · 使用权限待核"}</Text>
        <Text style={{fontSize:tight?11:13,color:soft}}>{item.kind==="b01"?"B01 文字设计 · 原创人物与第五稿纸纹":"来源：手杀图鉴 · 原稿版本逐一对应"}</Text>
        <Text testID="studio-notes" style={{fontSize:tight?11:13,color:ivory}}>{item.notes}</Text>
        <Text style={{fontSize:tight?11:12,color:soft}}>{item.layers?"人物层与纸底层可单独查看。":"人物与纸片的现有合成稿。"}对局立绘保持原有资源。</Text>
      </View>
    </Scroll>;
    return <View testID="studio-gallery" class="flex-1" style={{padding:pad,backgroundColor:"#170f0aef",gap:7}}>
      <View class="flex-row justify-between items-center" style={{height:39}}>
        <Text style={{fontFamily:brush,fontSize:tight?23:29,color:gold}}>立绘馆</Text>
        {button("studio-exit","返回图鉴",back,false,true,true)}
      </View>
      <View class="flex-row justify-between items-center" style={{height:34,gap:4}}>
        <View class="flex-row" style={{gap:5}}>
          {button("studio-background",light()?"浅底":"深底",()=>light.set(!light()),light(),true,true)}
          {button("studio-card-size",cardSize()?"卡位 112×160":"完整画幅",()=>cardSize.set(!cardSize()),cardSize(),true,true)}
          {item.layers&&button("studio-layer",["合成稿","人物层","纸底层"][layer()],()=>layer.set((layer()+1)%3),layer()>0,true,true)}
        </View>
        {!narrow&&!tight&&<Text style={{fontSize:12,color:soft}}>{studioPortraits.length+" 张现有选稿 · 完整画幅"}</Text>}
      </View>
      <View class="flex-1" style={{flexDirection:narrow?"column":"row",gap:narrow?10:14}}>
        <View class="items-center" style={{width:leftWidth,height:narrow?previewHeight:inner,
          flexDirection:narrow?"row":"column",justifyContent:narrow?"space-between":"center",gap:10}}>
          {preview}
          {narrow&&<View style={{width:leftWidth-previewWidth-12,height:previewHeight}}>{details}</View>}
        </View>
        <View class="flex-1" style={{width:rightWidth,gap:10,justifyContent:"center"}}>
          {!narrow&&details}
          <View class="flex-row" style={{width:rightWidth,flexWrap:"wrap",gap}}>
            {studioPortraits.slice(begin,begin+capacity).map((p,n)=><View testID={"studio-tile-"+(begin+n)}
              role="button" accessibilityLabel={p.name+" · "+p.version} onPress={()=>select(begin+n)}
              class="items-center justify-center active:opacity-80" style={{width:thumbWidth,height:thumbHeight,
                backgroundColor:paper,borderRadius:5,borderWidth:begin+n===current?2:1,borderColor:begin+n===current?gold:line}}>
              <Image src={p.image} class="object-contain" style={{width:thumbWidth*.94,height:thumbHeight*.94}} />
            </View>)}
          </View>
        </View>
      </View>
      <View class="flex-row items-center justify-between" style={{height:37,borderTopWidth:1,borderColor:line,paddingTop:3}}>
        {button("studio-prev","上一张",()=>select(current-1),false,current>0,true)}
        <Text testID="studio-position" style={{color:ivory,fontSize:14}}>{(current+1)+" / "+studioPortraits.length}</Text>
        {button("studio-next","下一张",()=>select(current+1),false,current+1<studioPortraits.length,true)}
      </View>
    </View>;
  }
  return {page,open:()=>select(0)};
}
