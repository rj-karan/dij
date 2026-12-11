import { useEffect, useState } from 'react';
import { Film, History as HistoryIcon, Image, LayoutDashboard, Moon, ShieldCheck, Sun } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import ImageAnalysis from './pages/ImageAnalysis';
import VideoAnalysis from './pages/VideoAnalysis';
import History from './pages/History';

const pages = [
  ['Dashboard', LayoutDashboard, Dashboard],
  ['Image Analysis', Image, ImageAnalysis],
  ['Video Analysis', Film, VideoAnalysis],
  ['Analysis History', HistoryIcon, History],
];

export default function App() {
  const [activePage, setActivePage] = useState(0);
  const [theme, setTheme] = useState('light');
  const [title, , Page] = pages[activePage];
  const isDark = theme === 'dark';
  const ThemeIcon = isDark ? Sun : Moon;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <div className="app">
      <header className="app-bar">
        <button className="brand" onClick={() => setActivePage(0)}>
          <ShieldCheck size={18} aria-hidden="true" />
          DeepFake Shield
        </button>
        <button
          className="theme-button"
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          <ThemeIcon size={17} aria-hidden="true" />
        </button>
      </header>
      <div className="workspace">
        <aside className="sidebar">
          <nav aria-label="Main navigation">
            {pages.map(([label, Icon], index) => (
              <button
                key={label}
                className="nav"
                aria-current={activePage === index ? 'page' : undefined}
                onClick={() => setActivePage(index)}
              >
                <Icon size={17} aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>
        </aside>
        <main className="page">
          <header className="page-heading">
            <h1>{title}</h1>
            {activePage === 0 && (
              <div className="page-actions">
                <button className="btn o" onClick={() => setActivePage(1)}>
                  <Image size={16} aria-hidden="true" />
                  Analyze image
                </button>
                <button className="btn" onClick={() => setActivePage(2)}>
                  <Film size={16} aria-hidden="true" />
                  Analyze video
                </button>
              </div>
            )}
          </header>
          <Page go={setActivePage} />
        </main>
      </div>
    </div>
  );
}
