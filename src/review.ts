export const intervals = [1,3,7,14,30];
export type Review={box:number;due:number;last:number};
export function calendarDay(now=new Date()){
  return Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000;
}
export function grade(previous:Review|undefined,rating:string,day=calendarDay()):Review{
  let box=previous?.box??0;
  if(rating==="Schwierig") box=0;
  else if(previous && rating==="Sehr gut" && previous.due<=day && previous.last<day)
    box=Math.min(box+1,intervals.length-1);
  else if(previous && previous.due>day) return previous;
  return {box,last:day,due:day+intervals[box]};
}
export function reviewQueue<T extends {id:number}>(learned:T[],reviews:Record<number,Review>={},day=calendarDay()){
 const due=(s:T)=>reviews[s.id]?.due??0;
 return learned.filter(s=>due(s)<=day).sort((a,b)=>due(a)-due(b) || (reviews[a.id]?.box??0)-(reviews[b.id]?.box??0));
}
