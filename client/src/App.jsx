import { useEffect, useRef, useState } from 'react';
import {
  ChevronRight, Cpu, FileText, Film, Fingerprint, History as HistoryIcon, Image,
  LayoutDashboard, Menu, Moon, Settings, ShieldCheck, Sun, X,
} from 'lucide-react';
import Dashboard from './pages/Dashboard';
import ImageAnalysis from './pages/ImageAnalysis';
import VideoAnalysis from './pages/VideoAnalysis';
import History from './pages/History';
import ModelInformation from './pages/ModelInformation';
import Evidence from './pages/Evidence';

const sections = [
  ['Workspace', [
    ['dashboard', 'Dashboard', LayoutDashboard, Dashboard],
    ['image', 'Image Analysis', Image, ImageAnalysis],
    ['video', 'Video Analysis', Film, VideoAnalysis],
    ['history', 'Analysis History', HistoryIcon, History],
    ['reports', 'Forensic Reports', FileText, Evidence],
    ['explain', 'Explainable AI', Fingerprint, Evidence],
  ]],
  ['System', [
    ['models', 'Model Information', Cpu, ModelInformation],
    ['settings', 'Settings', Settings, Preferences],
  ]],
];
const pages = sections.flatMap(([, entries]) => entries);

function Preferences({ theme, setTheme }) {
  return <section className="card preferences" aria-labelledby="appearance">
    <h2 id="appearance">Appearance</h2>
    <p className="mu">Choose the theme for this browser.</p>
    <label>Color theme
      <select value={theme} onChange={event => setTheme(event.target.value)}>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  </section>;
}

export default function App() {
  const [pageId, setPageId] = useState('dashboard');
  const [theme, setTheme] = useState(() => localStorage.getItem('dfs-theme') === 'dark' ? 'dark' : 'light');
  const [drawer, setDrawer] = useState(false);
  const [desktopNav, setDesktopNav] = useState(true);
  const menuButton = useRef(null);
  const closeButton = useRef(null);
  const [, title, , Page] = pages.find(([id]) => id === pageId);
  const ThemeIcon = theme === 'dark' ? Sun : Moon;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('dfs-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!drawer) return;
    closeButton.current?.focus();
    function onEscape(event) {
      if (event.key === 'Escape') {
        setDrawer(false);
        menuButton.current?.focus();
      }
    }
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [drawer]);

  function go(id) {
    setPageId(id);
    setDrawer(false);
  }

  function navigation(isDrawer) {
    return <>
      <div className="workspace-brand">
        <span className="brand-mark"><ShieldCheck size={22} aria-hidden="true" /></span>
        <span><strong>DeepFake Shield</strong><small>Media forensics</small></span>
        {isDrawer && <button className="icon-button" ref={closeButton} aria-label="Close navigation" onClick={() => {
          setDrawer(false);
          menuButton.current?.focus();
        }}><X size={18} /></button>}
      </div>
      <nav aria-label="Main navigation">
        {sections.map(([label, entries]) => (
          <div className="nav-group" key={label}>
            <p>{label}</p>
            {entries.map(([id, name, Icon]) => (
              <button key={id} className="nav" aria-current={pageId === id ? 'page' : undefined} onClick={() => go(id)}>
                <Icon size={17} aria-hidden="true" /> {name}
              </button>
            ))}
          </div>
        ))}
      </nav>
    </>;
  }

  return (
    <div className={`app forensic-app ${desktopNav ? '' : 'sidebar-collapsed'}`}>
      {desktopNav && <aside className="desktop-sidebar">{navigation(false)}</aside>}
      {drawer && <div className="drawer-layer">
        <button className="drawer-backdrop" aria-label="Dismiss navigation" tabIndex={-1} onClick={() => {
          setDrawer(false);
          menuButton.current?.focus();
        }} />
        <aside className="workspace-drawer" aria-label="Navigation drawer">{navigation(true)}</aside>
      </div>}
      <div className="workspace-content">
        <header className="workspace-bar">
          <button ref={menuButton} className="icon-button" aria-label="Toggle navigation" onClick={() => {
            if (window.matchMedia('(min-width: 1180px)').matches) setDesktopNav(value => !value);
            else setDrawer(value => !value);
          }}>
            <Menu size={21} />
          </button>
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} aria-hidden="true" /><strong>{title}</strong></div>
          <button className="icon-button workspace-theme" aria-label="Toggle color theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            <ThemeIcon size={19} />
          </button>
        </header>
        <main className="page">
          {pageId !== 'dashboard' && <header className="page-heading"><h1>{title}</h1></header>}
          <Page key={pageId} go={go} mode={pageId} theme={theme} setTheme={setTheme} />
        </main>
      </div>
    </div>
  );
}
