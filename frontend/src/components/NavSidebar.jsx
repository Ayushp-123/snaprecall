import { useState } from 'react';
import {
  Clock,
  FileText,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  StickyNote,
  X,
} from 'lucide-react';

const PRIMARY_ITEMS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'all', label: 'All Files', icon: FolderOpen, countKey: 'all' },
  { id: 'image', label: 'Images', icon: ImageIcon, countKey: 'image' },
  { id: 'pdf', label: 'PDFs', icon: FileText, countKey: 'pdf' },
  { id: 'note', label: 'Notes', icon: StickyNote, countKey: 'note' },
  { id: 'recent', label: 'Recent', icon: Clock },
];

function BrandLockup({ compact = false, onGoHome }) {
  return (
    <a
      href="#top"
      onClick={(e) => {
        e.preventDefault();
        onGoHome?.();
      }}
      className="group flex items-center gap-2.5 focus:outline-none"
    >
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E3DFD5] bg-[#FFFFFF] text-[#1C1B18] shadow-[0_1px_2px_rgba(28,27,24,0.06)] transition-all duration-150 group-hover:border-[#B84323]"
        aria-hidden="true"
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect
            x="2"
            y="2"
            width="12"
            height="12"
            rx="2.5"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <circle cx="8" cy="8" r="2.3" fill="#B84323" />
        </svg>
      </span>
      {!compact && (
        <span className="font-serif text-[21px] font-medium leading-none tracking-[-0.025em] text-[#1C1B18]">
          SnapRecall
        </span>
      )}
    </a>
  );
}

function HealthDot({ health, healthError }) {
  const isReady = Boolean(health && health.status === 'ok');
  return (
    <span
      className={`h-2 w-2 shrink-0 rounded-full ring-2 ring-[#FFFFFF] ${
        healthError
          ? 'bg-[#B84323]'
          : isReady
            ? 'bg-[#256B4E]'
            : 'bg-[#857F74]'
      }`}
      title={healthError ? 'Backend offline' : isReady ? 'Indexing ready' : 'Connecting'}
      aria-label={healthError ? 'Offline' : isReady ? 'Ready' : 'Connecting'}
    />
  );
}

function SidebarNavContent({
  activeNav,
  isSearchActive,
  typeCounts,
  health,
  healthError,
  onSelectNav,
  onOpenCapture,
  headerRight = null,
}) {
  const effectiveNav = isSearchActive ? null : activeNav;

  return (
    <div className="flex h-full flex-col px-3.5 py-4">
      {/* Brand Row */}
      <div className="mb-4 flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <BrandLockup onGoHome={() => onSelectNav('home')} />
          <HealthDot health={health} healthError={healthError} />
        </div>
        {headerRight}
      </div>

      {/* Primary Capture CTA */}
      <button
        type="button"
        onClick={onOpenCapture}
        className="mb-5 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#B84323] bg-[#B84323] px-3 text-xs font-semibold tracking-[0.03em] text-white shadow-[0_2px_8px_rgba(184,67,35,0.25),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-150 hover:bg-[#9E371B] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/30"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Capture</span>
      </button>

      {/* Primary Navigation Links */}
      <nav aria-label="Workspace navigation" className="flex-1 space-y-1">
        {PRIMARY_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = effectiveNav === item.id;
          const count = item.countKey ? typeCounts[item.countKey] ?? 0 : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectNav(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`group flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
                active
                  ? 'border border-[#E3DFD5] bg-[#FFFFFF] font-semibold text-[#1C1B18] shadow-[0_1px_2px_rgba(28,27,24,0.05)]'
                  : 'border border-transparent font-medium text-[#5C5850] hover:bg-[#EFECE4]/75 hover:text-[#1C1B18]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors duration-150 ${
                    active
                      ? 'text-[#B84323]'
                      : 'text-[#857F74] group-hover:text-[#1C1B18]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>

              {count !== null && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums ${
                    active
                      ? 'bg-[#FBF1EE] text-[#B84323]'
                      : 'bg-[#EFECE4] text-[#5C5850]'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Settings & Compact Vault Metric */}
      <div className="mt-4 space-y-2 border-t border-[#E3DFD5] pt-3">
        <button
          type="button"
          onClick={() => onSelectNav('settings')}
          aria-current={effectiveNav === 'settings' ? 'page' : undefined}
          className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B84323]/25 ${
            effectiveNav === 'settings'
              ? 'border border-[#E3DFD5] bg-[#FFFFFF] font-semibold text-[#1C1B18] shadow-[0_1px_2px_rgba(28,27,24,0.05)]'
              : 'border border-transparent font-medium text-[#5C5850] hover:bg-[#EFECE4]/75 hover:text-[#1C1B18]'
          }`}
        >
          <Settings
            className={`h-4 w-4 shrink-0 ${
              effectiveNav === 'settings'
                ? 'text-[#B84323]'
                : 'text-[#857F74] group-hover:text-[#1C1B18]'
            }`}
            aria-hidden="true"
          />
          <span>Settings</span>
        </button>

        <div className="flex items-center justify-between px-3 pt-1 font-mono text-[10px] tabular-nums text-[#857F74]">
          <span>{typeCounts.all} files</span>
          <span>
            {healthError
              ? 'Offline'
              : health?.status === 'ok'
                ? `${health.collection_count ?? 0} chunks`
                : 'Connecting'}
          </span>
        </div>
      </div>
    </div>
  );
}

export function DesktopAndTabletSidebar({
  activeNav,
  isSearchActive,
  typeCounts,
  health,
  healthError,
  onSelectNav,
  onOpenCapture,
}) {
  const [tabletExpanded, setTabletExpanded] = useState(false);
  const effectiveNav = isSearchActive ? null : activeNav;

  function handleNavClick(nextNav) {
    setTabletExpanded(false);
    onSelectNav(nextNav);
  }

  return (
    <>
      {/* Desktop Persistent Sidebar (lg+) */}
      <aside
        aria-label="Primary sidebar"
        className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col border-r border-[#E3DFD5] bg-[#EFECE4]/55"
      >
        <SidebarNavContent
          activeNav={activeNav}
          isSearchActive={isSearchActive}
          typeCounts={typeCounts}
          health={health}
          healthError={healthError}
          onSelectNav={onSelectNav}
          onOpenCapture={onOpenCapture}
        />
      </aside>

      {/* Tablet Compact Icon Rail (md .. lg) */}
      <aside
        aria-label="Compact navigation rail"
        className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-16 md:shrink-0 md:flex-col md:items-center lg:hidden border-r border-[#E3DFD5] bg-[#EFECE4]/55 py-4"
      >
        <div className="flex flex-col items-center gap-2.5">
          <BrandLockup compact onGoHome={() => handleNavClick('home')} />
          <button
            type="button"
            onClick={() => setTabletExpanded(true)}
            aria-label="Expand navigation"
            title="Expand navigation"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850] transition-colors hover:border-[#B84323] hover:text-[#B84323]"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenCapture}
          aria-label="Capture"
          title="Capture"
          className="mt-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#B84323] text-white shadow-[0_2px_8px_rgba(184,67,35,0.28)] transition-all hover:bg-[#9E371B]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>

        <nav
          aria-label="Compact navigation"
          className="mt-4 flex flex-1 flex-col items-center gap-1.5"
        >
          {PRIMARY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = effectiveNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-label={item.label}
                title={item.label}
                aria-current={active ? 'page' : undefined}
                className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-150 ${
                  active
                    ? 'border border-[#E3DFD5] bg-[#FFFFFF] text-[#B84323] shadow-[0_1px_2px_rgba(28,27,24,0.06)]'
                    : 'text-[#5C5850] hover:bg-[#FFFFFF]/70 hover:text-[#1C1B18]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </button>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col items-center gap-3 border-t border-[#E3DFD5] pt-3">
          <button
            type="button"
            onClick={() => handleNavClick('settings')}
            aria-label="Settings"
            title="Settings"
            aria-current={effectiveNav === 'settings' ? 'page' : undefined}
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-150 ${
              effectiveNav === 'settings'
                ? 'border border-[#E3DFD5] bg-[#FFFFFF] text-[#B84323] shadow-[0_1px_2px_rgba(28,27,24,0.06)]'
                : 'text-[#5C5850] hover:bg-[#FFFFFF]/70 hover:text-[#1C1B18]'
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
          <HealthDot health={health} healthError={healthError} />
        </div>
      </aside>

      {/* Tablet Expanded Slide-Over Drawer */}
      {tabletExpanded && (
        <div
          className="fixed inset-0 z-40 hidden bg-[#1C1B18]/30 backdrop-blur-[2px] md:flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTabletExpanded(false);
          }}
        >
          <aside className="h-full w-60 border-r border-[#E3DFD5] bg-[#F6F4EE] shadow-2xl">
            <SidebarNavContent
              activeNav={activeNav}
              isSearchActive={isSearchActive}
              typeCounts={typeCounts}
              health={health}
              healthError={healthError}
              onSelectNav={handleNavClick}
              onOpenCapture={() => {
                setTabletExpanded(false);
                onOpenCapture();
              }}
              headerRight={
                <button
                  type="button"
                  onClick={() => setTabletExpanded(false)}
                  aria-label="Collapse navigation"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850] hover:text-[#1C1B18]"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              }
            />
          </aside>
        </div>
      )}
    </>
  );
}

export function MobileNavShell({
  activeNav,
  isSearchActive,
  typeCounts,
  health,
  healthError,
  onSelectNav,
  onOpenCapture,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const effectiveNav = isSearchActive ? null : activeNav;
  const isLibraryActive = ['all', 'image', 'pdf', 'note'].includes(effectiveNav);

  function handleNavSelect(nextNav) {
    setMenuOpen(false);
    onSelectNav(nextNav);
  }

  return (
    <>
      {/* Mobile Top Bar (< md) */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[#E3DFD5] bg-[#F6F4EE]/95 px-4 py-2.5 backdrop-blur-md md:hidden">
        <div className="flex items-center gap-2">
          <BrandLockup onGoHome={() => handleNavSelect('home')} />
          <HealthDot health={health} healthError={healthError} />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCapture}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-[#B84323] px-3 text-xs font-semibold text-white shadow-[0_2px_6px_rgba(184,67,35,0.24)] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Capture</span>
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            className="flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-[#E3DFD5] bg-[#FFFFFF] text-[#1C1B18]"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile Compact Bottom Navigation (< md) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 items-center border-t border-[#E3DFD5] bg-[#FAF8F3]/95 px-1 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => handleNavSelect('home')}
          aria-current={effectiveNav === 'home' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
            effectiveNav === 'home' ? 'text-[#B84323]' : 'text-[#5C5850]'
          }`}
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavSelect('all')}
          aria-current={isLibraryActive ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
            isLibraryActive ? 'text-[#B84323]' : 'text-[#5C5850]'
          }`}
        >
          <FolderOpen className="h-4 w-4" aria-hidden="true" />
          <span>All Files</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onOpenCapture}
            aria-label="Quick capture"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#B84323] text-white shadow-[0_2px_8px_rgba(184,67,35,0.3)] active:scale-95"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleNavSelect('recent')}
          aria-current={effectiveNav === 'recent' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
            effectiveNav === 'recent' ? 'text-[#B84323]' : 'text-[#5C5850]'
          }`}
        >
          <Clock className="h-4 w-4" aria-hidden="true" />
          <span>Recent</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavSelect('settings')}
          aria-current={effectiveNav === 'settings' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
            effectiveNav === 'settings' ? 'text-[#B84323]' : 'text-[#5C5850]'
          }`}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span>Settings</span>
        </button>
      </nav>

      {/* Mobile Full 7-Destination Slide-Over Menu */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-[#1C1B18]/30 backdrop-blur-[2px] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false);
          }}
        >
          <aside className="h-full w-64 border-l border-[#E3DFD5] bg-[#F6F4EE] shadow-2xl">
            <SidebarNavContent
              activeNav={activeNav}
              isSearchActive={isSearchActive}
              typeCounts={typeCounts}
              health={health}
              healthError={healthError}
              onSelectNav={handleNavSelect}
              onOpenCapture={() => {
                setMenuOpen(false);
                onOpenCapture();
              }}
              headerRight={
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E3DFD5] bg-[#FFFFFF] text-[#5C5850]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              }
            />
          </aside>
        </div>
      )}
    </>
  );
}
