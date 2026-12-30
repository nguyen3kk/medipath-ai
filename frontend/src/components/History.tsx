"use client";
import {useEffect, useState} from "react";
type Row = {episode_id:string;session_count:number;latest_level:string|null};
export default function History({api,labels,revision}:{api:string;labels:Record<string,string>;revision:string}){
 const [rows,setRows]=useState<Row[]>([]),[status,setStatus]=useState("loading"),[tick,refresh]=useState(0);
 useEffect(()=>{
   const controller=new AbortController();
   setStatus("loading");
   fetch(api+"/episodes",{signal:controller.signal,cache:"no-store"})
    .then(async r=>{if(!r.ok)throw Error();return r.json()})
    .then(data=>{if(!controller.signal.aborted){setRows(data);setStatus("ok")}})
    .catch(()=>{if(!controller.signal.aborted)setStatus("error")});
   return ()=>controller.abort();
 },[api,tick,revision]);
 return <section className="mt-6 rounded-2xl bg-white p-6">
  <header className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Lịch sử đợt mô phỏng</h2>
  <button onClick={()=>refresh(t=>t+1)} disabled={status==="loading"}>Tải lại</button></header>
  <div aria-live="polite" className="mt-4">
   {status==="loading"?"Đang tải…":status==="error"?"Không thể tải lịch sử. Kiểm tra kết nối API.":!rows.length?"Chưa có đợt nào.":rows.map(r=><div key={r.episode_id} className="flex flex-wrap gap-3 justify-between border-t border-slate-100 py-3"><code>{r.episode_id.slice(0,8)}</code><span>{r.session_count} phiên</span><b>{labels[r.latest_level??""]??"Chưa có đánh giá"}</b></div>)}
  </div></section>
}
