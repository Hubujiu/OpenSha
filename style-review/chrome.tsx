import {Text,View} from "nsh";
import {brush,cream} from "../ui/paper/skin.ts";

export function button(id:string,label:string,action:()=>void,active=false,h=34,tight=false) {
  return <View testID={id} role="button" accessibilityLabel={label} onPress={action}
      class="items-center justify-center active:opacity-70"
      style={{height:h,paddingHorizontal:tight?7:13,borderRadius:5,
        backgroundColor:active?"#f6ebd4":"#221d1a50",borderColor:active?"#fdf5dc":"#ede0c550",borderWidth:1}}>
    <Text style={{color:active?"#49342b":cream,fontSize:tight?13:15,fontWeight:active?600:400}}>{label}</Text>
  </View>;
}
export function caption(title:string,width:number,small=false){
  const fs=small?16:Math.min(25,width*.108);
  return <View class="flex-row items-center justify-center" style={{height:small?23:34,gap:9}}>
    <View style={{width:width*.11,height:1,backgroundColor:"#c3bba5"}}/>
    <Text style={{color:cream,fontFamily:brush,fontSize:fs}}>{title}</Text>
    <View style={{width:width*.11,height:1,backgroundColor:"#c3bba5"}}/>
  </View>;
}
export { sheet as shadow } from "../ui/paper/material.tsx";
