// Standalone exercise entry. The product app neither imports these
// openings nor reads or writes the practice slot.
import {mount, Scroll, Text, View} from "nsh";
import {productHero} from "../standard/product-heroes.ts";
import {application, type TablePicker} from "../ui/application.tsx";
import {brush, button, gold, ivory, line, portrait, soft} from "../ui/pieces.tsx";
import {loadAsync} from "../ui/session.ts";
import {classicPosition, classicSlot, lessons, openings} from "./classic-seats.ts";

const picker:TablePicker = (w,h,play,resume,notice)=>{
  const rows=w<720, small=h<490, gap=small||rows?8:14;
  const width=Math.min(w-28,rows?480:1092);
  const cell=rows?width:Math.floor((width-gap*4)/5);
  const artW=rows?58:cell-2;
  const artH=rows?74:Math.max(99,Math.floor(Math.min(artW*1.43,h-(small?215:285))));
  const start=(item:Parameters<typeof classicPosition>[0])=>play(classicPosition(item));
  return <View testID="classic-picker" class="flex-1 items-center justify-center"
    style={{backgroundColor:"#100904bb",paddingVertical:small?8:16}}>
    <Scroll style={{width:width+4,maxHeight:h-(small?16:32)}}>
      <View style={{width,gap}}>
        <View class="flex-row items-center justify-between">
          <Text style={{color:ivory,fontFamily:brush,fontSize:small||rows?28:42}}>五将演练</Text>
          {resume && button("resume","继续演练",resume,true,true,small||rows)}
        </View>
        <Text style={{color:soft,fontSize:small||rows?13:16}}>
          {notice || (resume ? "重新选择会替换演练进度，正式对局存档独立保留。" : "选择一位武将，接手关键一步。其他四席由本机 AI 操作。")}
        </Text>
        <View style={{flexDirection:rows?"column":"row",gap}}>
          {lessons.map(item=>{
            const hero=productHero(item.hero).general;
            return <View role="button" testID={"practice-"+item.key}
              accessibilityLabel={hero.name+" · "+item.skill+" · "+item.hint} onPress={()=>start(item)}
              class="active:opacity-75" style={{flexDirection:rows?"row":"column",width:cell,
                borderWidth:1,borderColor:line,borderRadius:6,overflow:"hidden",
                backgroundImage:"linear-gradient(180deg,#483525,#1b1411)"}}>
              {portrait(hero,artW,artH)}
              <View class="justify-center" style={{paddingHorizontal:rows?16:8,paddingVertical:small?6:12,gap:4}}>
                <Text style={{fontSize:rows?21:small?18:23,color:gold,fontFamily:brush}}>{hero.name+" · "+item.skill}</Text>
                <Text style={{fontSize:small?12:rows||cell<175?13:15,color:ivory}}>{item.hint}</Text>
              </View>
            </View>;
          })}
        </View>
        <View class="flex-row items-center justify-center" style={{gap,flexWrap:"wrap",paddingTop:small?0:6}}>
          {openings.map(item=>button("practice-"+item.key,item.title,()=>start(item),item.key==="full",true,rows||small))}
        </View>
      </View>
    </Scroll>
  </View>;
};

mount(()=>application({saveKey:classicSlot,picker},loadAsync,()=>"五将演练"));
