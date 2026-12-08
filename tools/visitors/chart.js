import {line,area,curveMonotoneX} from 'd3-shape';
export function chartGeometry(days,width=900,height=290){
 const left=48,right=24,top=28,bottom=42,base=height-bottom,peak=Math.max(1,...days.map(d=>d.visits));
 const ceiling=Math.max(4,Math.ceil(peak/4)*4);
 const first=Date.parse(days[0]?.date||'2000-01-01'),last=Date.parse(days.at(-1)?.date||'2000-01-01');
 const x=i=>last===first?(left+width-right)/2:left+(Date.parse(days[i].date)-first)/(last-first)*(width-left-right);
 const y=n=>base-n/ceiling*(base-top);
 // Monotone interpolation passes through the daily counts without invented peaks.
 return {points:days.map((d,i)=>({...d,x:x(i),y:y(d.visits)})),ceiling,base,left,right,top,width,height,
  line:line().x((d,i)=>x(i)).y(d=>y(d.visits)).curve(curveMonotoneX)(days)||'',
  area:area().x((d,i)=>x(i)).y0(base).y1(d=>y(d.visits)).curve(curveMonotoneX)(days)||''};
}
