import { Scroll, Text, View, batch, signal } from "nsh";
import { productHeroes, productHeroCounts } from "../standard/product-heroes.ts";
import { brush, button, gold, ivory, line, panel, portrait, soft } from "./pieces.tsx";
import { skills, skillTitle } from "./labels.ts";

const pageSize = 12;

export function heroPicker() {
  const extended = signal(true), page = signal(0);
  const selected = signal(productHeroes.find(h => h.extended)!.versionKey);
  function group(value: boolean) {
    batch(() => {
      extended.set(value);
      page.set(0);
      selected.set(productHeroes.find(h => h.extended === value)!.versionKey);
    });
  }
  function render(width: number, height: number, play: (versionKey: string) => void,
    back: () => void, error: string) {
    const narrow = width < 780, short = height < 500;
    const list = productHeroes.filter(h => h.extended === extended());
    const current = productHeroes.find(h => h.versionKey === selected())!;
    const pages = Math.ceil(list.length / pageSize);
    const hero = current.general;
    const available = Math.min(width - 24, 1140);
    const listWidth = narrow ? available : Math.floor(available * .55);
    const columns = listWidth < 370 ? 2 : 3;
    const cardWidth = Math.floor((listWidth - 22 - (columns - 1) * 7) / columns);
    return <View testID="hero-picker" class="flex-1 items-center" style={{padding:12,gap:short?6:10,
      backgroundColor:"#100d0bd4"}}>
      <View class="flex-row items-center justify-between" style={{width:available}}>
        <Text style={{color:ivory,fontFamily:brush,fontSize:short?23:30}}>
          {"武将选择 · " + productHeroCounts.total + " 个版本"}</Text>
        {button("heroes-back","返回大厅",back,false,true,true)}
      </View>
      <Text testID="heroes-scope" style={{color:soft,fontSize:13,lineHeight:19,width:available}}>
        {"选择一名"+(extended()?"扩展":"基础")+"武将参战，其余四席由基础武将AI组成。每局五人，身份随机分配。"}
      </Text>
      <View class="flex-row items-center" style={{width:available,gap:8}}>
        {button("heroes-extended","扩展 " + productHeroCounts.extended,()=>group(true),extended(),true,true)}
        {button("heroes-base","基础 " + productHeroCounts.base,()=>group(false),!extended(),true,true)}
        <View class="flex-1" />
        {button("heroes-prev","上一页",()=>page.set(page()-1),false,page()>0,true)}
        <Text testID="heroes-page" style={{color:ivory,fontSize:13}}>{page()+1 + "/" + pages}</Text>
        {button("heroes-next","下一页",()=>page.set(page()+1),false,page()+1<pages,true)}
      </View>
      <View class="flex-1" style={{width:available,flexDirection:narrow?"column":"row",gap:10}}>
        <Scroll style={{...panel,width:listWidth,flexShrink:0,...(narrow?{height:Math.max(120,height*.3)}:{})}}>
          <View class="flex-row" style={{padding:10,gap:7,flexWrap:"wrap"}}>
            {list.slice(page()*pageSize,(page()+1)*pageSize).map(item =>
              <View testID={"hero-option-"+item.versionKey} role="button"
                accessibilityLabel={"查看"+item.general.name} onPress={()=>selected.set(item.versionKey)}
                class="active:opacity-75" style={{width:cardWidth,padding:8,gap:4,borderRadius:5,
                  borderWidth:1,borderColor:selected()===item.versionKey?gold:line,
                  backgroundColor:selected()===item.versionKey?"#66301e":"#242421"}}>
                <Text style={{color:ivory,fontFamily:brush,fontSize:short?17:20}}>{item.general.name}</Text>
                <Text style={{color:soft,fontSize:12}}>{item.general.faction+" · 体力 "+item.general.hp}</Text>
                <Text style={{color:gold,fontSize:12,numberOfLines:2}}>{item.general.skills.map(skillTitle).join(" · ")}</Text>
              </View>)}
          </View>
        </Scroll>
        <Scroll class="flex-1" style={{...panel,padding:12}}>
          <View style={{gap:10}}>
            <View class="flex-row items-center" style={{gap:14}}>
              {!short && portrait(hero,74,96,true)}
              <View class="flex-1" style={{gap:6}}>
                <Text testID="hero-selected" style={{color:gold,fontFamily:brush,fontSize:28}}>{hero.name}</Text>
                <Text style={{color:soft,fontSize:14}}>{hero.faction+" · 基础体力 "+hero.hp}</Text>
                <Text style={{color:ivory,fontSize:13}}>{current.extended?"扩展武将 · 五人身份局":"基础武将 · 五人身份局"}</Text>
              </View>
            </View>
            {hero.skills.map(key => <View style={{gap:4}}>
              <Text style={{color:gold,fontSize:16,fontWeight:600}}>{skillTitle(key)}</Text>
              <Text style={{color:ivory,fontSize:14,lineHeight:21}}>{skills[key] ?? "以对局中的技能提示为准。"}</Text>
            </View>)}
          </View>
        </Scroll>
      </View>
      {error!=="" && <Text testID="hero-error" style={{color:"#ff9271",fontSize:13,width:available}}>{error}</Text>}
      {button("hero-play","使用"+hero.name+"开始",()=>play(current.versionKey),true)}
    </View>;
  }
  return { open: () => group(true), page: render };
}
