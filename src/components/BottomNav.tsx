import React from 'react';
import { Home, Images, Scan, Sliders } from 'lucide-react';
import { NavTab } from '../types';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  galleryBadgeCount?: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  galleryBadgeCount,
}) => {
  const tabs = [
    { id: 'home' as NavTab, label: 'Home', icon: Home },
    { id: 'gallery' as NavTab, label: 'Gallery', icon: Images, badge: galleryBadgeCount },
    { id: 'ai' as NavTab, label: 'AI Inspector', icon: Scan, isSpecial: true },
    { id: 'settings' as NavTab, label: 'Settings', icon: Sliders },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-slate-900/95 backdrop-blur-lg border-t border-slate-800 px-3 py-2">
      <div className="max-w-md mx-auto flex items-center justify-around">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          if (tab.isSpecial) {
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className="relative -top-4 flex flex-col items-center group"
              >
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center text-slate-950 font-bold shadow-xl transition-all ${
                    isActive
                      ? 'bg-gradient-to-tr from-cyan-400 via-blue-500 to-cyan-300 ring-4 ring-cyan-500/30 scale-105'
                      : 'bg-gradient-to-tr from-cyan-500 to-blue-600 hover:scale-105'
                  }`}
                >
                  <Icon className="w-6 h-6 text-slate-950" />
                </div>
                <span className={`text-[10px] font-bold mt-1 ${isActive ? 'text-cyan-300' : 'text-slate-400'}`}>
                  {tab.label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={tab.id}
              onClick={() => onSelectTab(tab.id)}
              className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-all relative ${
                isActive ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'scale-110' : ''}`} />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="absolute -top-1 -right-2 text-[9px] bg-cyan-500 text-slate-950 font-extrabold rounded-full px-1 min-w-[14px] text-center">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
