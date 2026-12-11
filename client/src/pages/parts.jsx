export const tone=r=>/Authentic|Real/.test(r)?'ok':/Inconclusive/.test(r)?'in':/Manipulated/.test(r)?'warn':'bad';
export const hex={ok:'#22C55E',warn:'#F59E0B',bad:'#EF4444',in:'#94A3B8'};
export const Badge=({r})=><span className={'badge '+tone(r)}>{r}</span>;
import {UploadCloud} from 'lucide-react';
export function Drop({accept,label,onFile}){return <label className="drop" onDragOver={event=>event.preventDefault()} onDrop={event=>{
 event.preventDefault();
 const file=event.dataTransfer.files[0];
 if(file)onFile(file);
}}><input type="file" aria-label="Choose a file" accept={accept} onChange={e=>e.target.files[0]&&onFile(e.target.files[0])}/>
 <div className="ico"><UploadCloud/></div><b>Drag and drop or browse files</b><div className="mu">{label}</div></label>}
export function Ring({v,color='#3678F6'}){const r=52,l=2*Math.PI*r;return <svg width="130" height="130" viewBox="0 0 130 130"><circle cx="65" cy="65" r={r} stroke="rgba(148,163,184,.2)" strokeWidth="10" fill="none"/>
 <circle cx="65" cy="65" r={r} stroke={color} strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray={`${l*v/100} ${l}`} transform="rotate(-90 65 65)" style={{transition:'stroke-dasharray 1s'}}/>
 <text x="65" y="71" textAnchor="middle" fill="currentColor" fontSize="24" fontWeight="700">{v}%</text></svg>}
