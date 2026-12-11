import {useEffect,useState} from 'react';import {api} from '../api';import {Badge} from './parts';
export default function History(){
 const [h,setH]=useState([]);const [q,setQ]=useState('');const [t,setT]=useState('');const [asc,setAsc]=useState(false);
 const load=()=>api.history().then(setH);useEffect(()=>{load()},[]);
 const rows=h.filter(x=>x.name.toLowerCase().includes(q.toLowerCase())&&(!t||x.type===t)).sort((a,b)=>(asc?1:-1)*a.date.localeCompare(b.date));
 return <><div className="row"><input placeholder="Search by filename" value={q} onChange={e=>setQ(e.target.value)}/>
  <select value={t} onChange={e=>setT(e.target.value)}><option value="">All media</option><option>Image</option><option>Video</option></select>
  <button className="btn o" onClick={()=>setAsc(!asc)}>{asc?'Oldest first':'Newest first'}</button></div>
  <div className="card"><table><tbody>{rows.map(x=><tr key={x.id}><td>{x.name}</td><td>{x.type}</td><td>{x.date}</td><td><Badge r={x.result}/></td><td>{x.aiPercentage}%</td>
  <td><button className="link" onClick={()=>api.del(x.id).then(load)}>Delete</button></td></tr>)}</tbody></table>{!rows.length&&<p className="mu">No records match.</p>}</div></>}
