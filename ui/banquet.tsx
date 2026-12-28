import { type AnimatedValue, Image, ShaderEffect, View, shadersAvailable } from "nsh";
import banquet from "../art/ui/banquet.webp";
import plate from "../art/ui/toast-plate.webp";

// Cross sections in the 1881 × 836 master. Piecewise cubic interpolation keeps
// the cut edges smooth. Compile the fixed stations once, never per frame.
type Station = [number,number,number];
function outline(name:string, points:Station[]) {
  const last=points.length-1;
  const pair=(n:number)=>"vec2f("+points[n].slice(1).map(v=>v.toFixed(2)).join(",")+")";
  const slope=(i:number)=>{
    const a=points[Math.max(0,i-1)], b=points[Math.min(last,i+1)];
    return "vec2f("+[1,2].map(k=>((b[k]-a[k])/(b[0]-a[0])).toFixed(4)).join(",")+")";
  };
  return "fn "+name+"(p:vec2f) -> f32 {\n"+
    "if(p.x<"+points[0][0]+". || p.x>"+points[last][0]+".){return -100.;}\n"+
    points.slice(1).map(([x],i)=>{
      const left=points[i][0], span=x-left;
      return "if(p.x<="+x+".){return band(p.y,(p.x-"+left+".)/"+span+".,"+
        [pair(i),pair(i+1),slope(i),slope(i+1),span+"."].join(",")+");}\n";
    }).join("")+"return -100.;}\n";
}

const contours=[
  outline("rim",[[445,175,178],[453,173,184],[466,174,198],[479,176,220],[491,178,228],
    [538,183,231],[579,181,231],[592,179,224],[606,175,206],[628,170,191],[646,171,185],[662,177,182],[667,180,181]]),
  outline("grip",[[216,454,590],[222,447,592],[230,442,591],[237,437,591],[241,427,590],
    [249,424,590],[254,422,599],[260,416,603],[267,405,604],[276,403,598],[282,404,590],
    [292,405,590],[304,398,589],[315,400,583],[329,404,568],[335,402,551],[342,402,509],
    [353,406,502],[370,413,492],[387,423,484],[408,435,467],[416,449,459]]),
  outline("robe",[[354,406,412],[365,394,494],[379,377,542],[395,360,567],[415,344,610],
    [438,330,639],[475,313,681],[508,302,712],[554,289,706],[600,276,676],[675,264,633],
    [755,255,590],[838,248,548]]),
  outline("mainTie",[[768,64,74],[830,69,85],[879,76,96],[913,92,108],[934,106,129],[960,132,161],
    [988,165,194],[1015,201,222],[1037,218,233],[1062,234,243],[1092,245,261],[1114,257,278],
    [1133,271,293],[1151,285,308],[1160,301,325],[1166,323,336],[1167,334,337]]),
  outline("thinTie",[[779,77,81],[830,113,120],[865,133,140],[906,155,163],[948,172,187],
    [984,181,196],[1038,186,203],[1070,193,216],[1100,209,226],[1118,226,235],[1130,237,239]])
].join("\n");

const toastScene=`
const size=vec2f(1881.,836.);
fn behind(p:vec2f)->vec3f {return sample_content((p+vec2f(964,-68))/size).rgb;}
const tau=6.28318530718;
fn band(y:f32,t:f32,a:vec2f,b:vec2f,da:vec2f,db:vec2f,dx:f32)->f32 {
  let e=mix(a,b,t*t*(3.-2.*t))+t*(1.-t)*dx*((1.-t)*da-t*db);
  return min(y-e.x,e.y-y);
}
`+contours+`
fn paint(p:vec2f)->vec3f {return sample_content(p/size).rgb;}

fn circle(p:vec2f,center:vec2f,r:f32)->f32 {return r-length(p-center);}
fn taper(p:vec2f,a:vec2f,b:vec2f,ra:f32,rb:f32)->f32 {
  let t=clamp(dot(p-a,b-a)/dot(b-a,b-a),0.,1.);
  return mix(ra,rb,t)-length(p-mix(a,b,t));
}
fn bronze(p:vec2f)->f32 {
  var d=max(rim(p),grip(p.yx));
  d=max(d,max(circle(p,vec2f(495,150),12.8),circle(p,vec2f(532,134.5),12.9)));
  d=max(d,max(taper(p,vec2f(495,156),vec2f(495,184),5.,9.),taper(p,vec2f(532,142),vec2f(533,188),6.,11.)));
  d=max(d,max(taper(p,vec2f(520,331),vec2f(515,427),17.,3.),taper(p,vec2f(495,345),vec2f(471,407),10.,2.)));
  return max(d,taper(p,vec2f(573,315),vec2f(605,407),15.,2.));
}

fn turn(p:vec2f,angle:f32)->vec2f {
  let c=cos(angle);let s=sin(angle);
  return vec2f(p.x*c-p.y*s,p.y*c+p.x*s);
}
// Perspective camera looking down -Z. Raise the forearm about the elbow,
// then counter-rotate the wrist so the three-legged vessel stays upright.
fn handSpace(p:vec2f,lift:f32,lean:f32)->vec2f {
  let cam=vec3f(766,345,1700);
  let wrist=vec3f(458,379,0);
  let elbow=vec3f(564,545,-327);
  let bone=wrist-elbow;
  let raised=turn(bone.yz,.212*lift);
  let pos=elbow+vec3f(bone.x-17.*lift,raised)+vec3f(-6.*lean,-5.*lift,19.*lean);
  let roll=-.038*lift+.012*lean;
  let pitch=.05*lift;
  let u=vec3f(cos(roll),sin(roll),0);
  let v=vec3f(-sin(roll)*cos(pitch),cos(roll)*cos(pitch),sin(pitch));
  let n=cross(u,v);
  let ray=vec3f(p,0)-cam;
  let hit=cam-pos+ray*(dot(pos-cam,n)/dot(ray,n));
  return wrist.xy+vec2f(dot(hit,u),dot(hit,v));
}
fn toast(p:vec2f,base:vec3f,t:f32,lift:f32,lean:f32)->vec3f {
  let h=handSpace(p,lift,lean);
  // The cuff is sewn to the wrist. The far seam is held by the shoulder,
  // while the loose hem catches the wind a little after the cuff rises.

  let across=smoothstep(512.,736.,h.x);
  let drop=smoothstep(396.,770.,h.y);
  let skin=(1.-across)*(1.-drop);
  let lag=sin(t*2.-p.y*.011)+.45*sin(t*3.-p.y*.016);
  let hem=smoothstep(395.,675.,p.y)*(1.-smoothstep(530.,705.,p.x))*smoothstep(291.,405.,p.x)*
    (1.-smoothstep(780.,833.,p.y));
  let cloth=mix(p,h,skin)+hem*vec2f(8.*lag,5.*sin(2.*t-p.x*.018));
  let d=bronze(h);
  let sleeve=robe(cloth.yx);
  let edge=max(sleeve,d);
  // The edge of the out-of-focus guest's cup stays in front of the sleeve.
  let occlusion=smoothstep(267.,290.,p.x)*smoothstep(0.,17.,max(max(p.x-358.,557.-p.y),p.x+.38*p.y-594.));
  let arm=smoothstep(-.9,.9,edge)*occlusion;
  let old=bronze(p);
  // Restore the sunlit crowd and the ridge of the pauldron behind the
  // bronze feet. Their silhouettes are at different depths.
  let sky=smoothstep(364.,392.,p.x)*(1.-smoothstep(593.,622.,p.x))*
    smoothstep(86.,123.,p.y)*(1.-smoothstep(382.,416.,p.y));
  let ridge=smoothstep(332.,359.,p.y)*smoothstep(540.,577.,p.x);
  let armor=paint(vec2f(621.+.44*(p.x-588.),p.y+(610.-p.x)*.12));
  let cover=mix(behind(p),armor,ridge);
  let foot=1.-smoothstep(12.,25.,abs(p.x-582.-.33*(p.y-348.)));
  let sole=foot*smoothstep(300.,342.,p.y)*(1.-smoothstep(400.,422.,p.y));
  var color=mix(base,cover,max(max(sky,sole),smoothstep(-7.,-1.,old)));
  color*=1.-.18*smoothstep(-16.,-2.,sleeve)*smoothstep(545.,612.,p.x);
  let isCup=smoothstep(-1.,1.,d);
  let glint=h.x+.31*h.y-485.-184.*lift;
  let spec=exp(-.012*glint*glint);
  let metal=paint(h)+vec3f(.22,.153,.068)*spec*(1.-smoothstep(194.,225.,h.y));
  let fabric=paint(cloth)*(1.+hem*.042*lag);
  return mix(color,mix(fabric,metal,isCup),arm);
}

// A lid travels over the iris; its lower edge is the lash on the closed plate.
fn eye(p:vec2f,open:vec3f,shut:f32,center:vec2f,angle:f32)->vec3f {
  let q=turn(p-center,angle);
  let weight=1.-smoothstep(.78,1.12,length(q/vec2f(27.,15.)));
  let height=8.8*max(0.,1.-q.x*q.x/400.);
  let dy=(1.-shut)*height;
  let cover=1.-smoothstep(2.,5.,q.y+dy);
  return mix(open,behind(p+vec2f(0,dy)),weight*mix(cover,1.,shut)*smoothstep(0.,.27,shut));
}
fn blink(s:f32,at:f32)->f32 {
  return smoothstep(at-.109,at,s)*(1.-smoothstep(at+.028,at+.208,s));
}
// Each silk tail has its own length, mass and delay. Carry the wave from
// the pin to the free end. A small depth excursion gives foreshortening.
fn trail(p:vec2f,t:f32,offset:f32)->vec2f {
  let u=clamp((p.x-780.)/377.,0.,1.);
  let wave=t*2.-u*5.3+offset;
  let displacement=u*u*(20.*sin(wave)+6.*sin(t*3.-u*7.+offset));
  let reach=u*u*(4.*cos(wave)+2.*sin(t-u*3.));
  return p-vec2f(reach,displacement);
}
fn cleanSilk(p:vec2f)->vec3f {
  return sample_content((p+vec2f(564,344))/size).rgb;
}
fn wind(p:vec2f,base:vec3f,t:f32)->vec3f {
  var color=base;
  var hair=p;
  if(p.y>196. && p.y<522. && p.x>879.){
    // Three overlapping locks, pinned behind the ear and on the armour.
    let root=smoothstep(880.,1178.,p.x);
    let tail=1.-smoothstep(1217.,1273.,p.x);
    let along=(p.x-880.)/346.;
    let wave=t*2.-along*5.8;
    let lower=smoothstep(320.,421.,p.y);
    let top=smoothstep(305.-.31*(p.x-980.),340.-.31*(p.x-980.),p.y);
    let flex=root*tail*top*(1.-smoothstep(442.,512.,p.y));
    let angle=wave+lower*1.37;
    let alongWind=5.*sin(angle-.76)+2.8*sin(3.*t-9.*along);
    let rise=16.*sin(angle)+5.*sin(3.*t-6.*along)-5.*sin(t+along);
    hair=p-flex*vec2f(alongWind,rise);
    color=paint(hair)*(1.+flex*.045*cos(angle));
  }
  if(p.y>45. && p.y<382. && p.x<1188.){
    let upper=trail(p,t,.25);
    let lower=trail(p,t,-.83);
    let old=max(mainTie(hair),thinTie(hair));
    let far=thinTie(lower);
    let near=mainTie(upper);
    let hold=smoothstep(786.,820.,p.x);
    let crossing=smoothstep(1030.,1120.,hair.x)*smoothstep(246.,302.,hair.y);
    let under=mix(cleanSilk(p),paint(hair+vec2f(-13.,24.)),crossing);
    color=mix(color,under,hold*smoothstep(-13.,-.5,old));
    color=mix(color,paint(lower),smoothstep(-1.,.6,far));
    let sheen=1.+.075*sin(2.*t-p.x*.022)*hold;
    color=mix(color,paint(upper)*sheen,smoothstep(-1.,.6,near));
  }
  return color;
}
fn shade(uv:vec2f)->vec4f {
  if(uv.x>.698){return vec4f(0.);}
  let phase=fract(nsh.progress);
  let t=phase*tau;
  let seconds=phase*9.6;
  let lift=smoothstep(.85,2.54,seconds)*(1.-smoothstep(4.26,7.16,seconds));
  let lean=.5-.5*cos(t);
  let breath=sin(t*2.-.54);
  let camera=vec2f(755,169);
  let p=camera+(uv*size-camera)*(1.-.021*lean*(1.-smoothstep(1210.,1308.,uv.x*size.x)));
  let neck=vec2f(805,346);
  let head=(1.-smoothstep(122.,247.,abs(p.x-769.)))*(1.-smoothstep(272.,404.,p.y));
  let nod=smoothstep(2.18,2.89,seconds)*(1.-smoothstep(2.89,3.92,seconds));
  let face=neck+turn(p-neck-vec2f(-3.*lift,5.*nod-1.65*breath),.017*nod+.007*lift);
  let q=mix(p,face,head*smoothstep(1.,20.,p.y));
  var color=paint(q);
  if(p.x>672. && p.x<876. && p.y>135. && p.y<249.){
    let shut=blink(seconds,2.83)+blink(seconds,6.75)+blink(seconds,7.16)*.78;
    color=eye(q,color,shut,vec2f(731,202.5),.315);
    color=eye(q,color,shut,vec2f(806,183.7),.18);
  }
  if(q.x>768. && q.x<1278.){color=wind(q,color,t);}
  if(p.x>235. && p.x<740.){
    color=toast(p,color,t,lift+.024*breath,lean);
  }
  let flare=(p-vec2f(341.,119.))/vec2f(245.,172.);
  color+=vec3f(.084,.049,.014)*exp(-dot(flare,flare))*(.5+.5*sin(t-.56));
  return vec4f(color,1.);
}
`;

export function banquetScene(width:number,height:number,phase:AnimatedValue,motion:boolean) {
  const tall=width<height;
  const h=tall?Math.min(height*.83,Math.max(height*.61,width*1.37)):Math.max(width/2.25,height);
  const w=2.25*h;
  const left=tall?width*.5-w*.337:Math.min(0,Math.max(width-w,width*.375-w*.405));
  // The shader samples two small regions from the second painting.
  // Put them in the unused right gutter of the offscreen render pass.
  // That gutter outputs alpha zero, revealing the stationary drapery.
  const insert=(x:number,y:number,row:number,rows:number)=>
    <View class="absolute overflow-hidden" style={{left:w*1320/1881,top:h*row/836,width:w*561/1881,height:h*rows/836}}>
      <Image src={plate} class="absolute" style={{width:w,height:h,left:-w*x/1881,top:-h*y/836}}/>
    </View>;
  const painting=<Image src={banquet} class="absolute inset-0 w-full h-full"/>;
  return <View class="absolute" style={{width:w,height:h,left,top:0,pointerEvents:"none"}}>
    {painting}
    {motion && shadersAvailable() && <ShaderEffect source={toastScene} progress={phase} class="absolute inset-0">
      <Image src={banquet} class="absolute inset-0 w-full h-full"/>
      {insert(356,68,0,384)}
      {insert(756,40,384,452)}
    </ShaderEffect>}
  </View>;
}
