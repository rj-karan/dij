import {useEffect,useState} from 'react';
import {AreaChart,Area,XAxis,YAxis,Tooltip,ResponsiveContainer,PieChart,Pie,Cell} from 'recharts';
import {Layers,ShieldCheck,AlertTriangle,Clock} from 'lucide-react';
import {api} from '../api';import {Badge,tone,hex} from './parts';
export default function Dashboard({go}){
 const [s,setS]=useState();const [h,setH]=useState([]);
 useEffect(()=>{api.stats().then(setS);api.history().then(setH)},[]);
 if(!s)return <p className="mu">Loading… make sure the API is running on port 8000.</p>;
 const dist=Object.entries(h.reduce((a,x)=>{const t=tone(x.result);a[t]=(a[t]||0)+1;return a},{})).map(([k,v])=>({k,v}));
 const cards=[['Total media analyzed',s.total,Layers,'#3678F6'],['Likely real media',s.authentic,ShieldCheck,'#22C55E'],['Likely AI-generated media',s.suspicious,AlertTriangle,'#F59E0B'],['Pending analysis',s.pending,Clock,'#00D4C7']];
 return <><div className="hero"><h2>Welcome to DeepFake Shield</h2><div className="mu">Advanced AI-powered synthetic media detection and forensic intelligence.</div>
  <div className="row"><button className="btn" onClick={()=>go(1)}>Analyze an image</button><button className="btn o" onClick={()=>go(2)}>Analyze a video</button></div></div>
  <div className="grid4">{cards.map(([l,v,Ic,c])=><div className="card stat lift" key={l}><div className="ico" style={{background:c+'22',color:c}}><Ic size={22}/></div><div><b className="big">{v}</b><span className="mu">{l}</span></div></div>)}</div>
  <div className="grid3"><div className="card"><h3>Analysis activity</h3><ResponsiveContainer height={220}><AreaChart data={s.activity}><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3678F6" stopOpacity=".5"/><stop offset="1" stopColor="#3678F6" stopOpacity="0"/></linearGradient></defs><XAxis dataKey="day" stroke="#94A3B8"/><YAxis stroke="#94A3B8"/><Tooltip/><Area dataKey="n" stroke="#00D4C7" strokeWidth={2} fill="url(#g)"/></AreaChart></ResponsiveContainer></div>
  <div className="card"><h3>Detection results</h3><ResponsiveContainer height={220}><PieChart><Pie data={dist} dataKey="v" nameKey="k" innerRadius={55} outerRadius={85} paddingAngle={3} stroke="none">{dist.map(d=><Cell key={d.k} fill={hex[d.k]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div></div>
  <div className="grid3"><div className="card"><h3>Recent analysis</h3><table><thead><tr><th>File</th><th>Type</th><th>Date</th><th>Result</th><th>AI score</th></tr></thead><tbody>{h.slice(0,6).map(x=><tr key={x.id}><td>{x.name}</td><td>{x.type}</td><td>{x.date}</td><td><Badge r={x.result}/></td><td>{x.aiPercentage}%</td></tr>)}</tbody></table></div>
  <div className="card feed"><h3>Recent forensic activity</h3>{h.length ? h.slice(0,4).map(record=><div key={record.id}>{record.name} · {record.result}</div>) : <p className="mu">No analyses yet.</p>}</div></div></>}
