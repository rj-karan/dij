import {useState,useEffect} from 'react';
import {LayoutDashboard,Image as ImageIcon,Film,History as HistoryIcon,Sun,Moon,Shield,Bell,Search} from 'lucide-react';
import Dashboard from './pages/Dashboard';import ImageAnalysis from './pages/ImageAnalysis';import VideoAnalysis from './pages/VideoAnalysis';import History from './pages/History';
const NAV=[['Dashboard',LayoutDashboard,Dashboard],['Image Analysis',ImageIcon,ImageAnalysis],['Video Analysis',Film,VideoAnalysis],['Analysis History',HistoryIcon,History]];
export default function App(){
 const [i,setI]=useState(0);const [theme,setTheme]=useState('dark');
 useEffect(()=>{document.documentElement.dataset.theme=theme},[theme]);
 const Page=NAV[i][2];
 return <div className="app"><aside><div className="logo"><i><Shield size={19}/></i>DeepFake Shield</div>
  {NAV.map(([n,Ic],k)=><button key={n} className={'nav '+(k===i?'on':'')} onClick={()=>setI(k)}><Ic size={18}/>{n}</button>)}
  <button className="nav" style={{marginTop:'auto'}} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}{theme==='dark'?'Light theme':'Dark theme'}</button>
  <div className="me"><div className="av">AR</div><div><b>Analyst Rao</b><div className="mu" style={{fontSize:12}}>Account settings</div></div></div></aside>
  <main><div className="top"><h1>{NAV[i][0]}</h1><label className="srch"><Search size={15}/><input placeholder="Search files…"/></label><button className="ibtn" aria-label="Notifications"><Bell size={17}/><b/></button><div className="av">AR</div></div>
  <div className="page"><Page go={setI}/></div></main></div>}
