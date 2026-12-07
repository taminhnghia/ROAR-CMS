import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lightbulb,
  Maximize2,
  Menu,
  Printer,
  Search,
  Sparkles,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  WIKI_ARTICLES,
  WIKI_CATEGORIES,
  type WikiArticle,
  type WikiRoleTag,
} from '../data/kovaWikiDocs';
import { WIKI_SCREENSHOTS_BY_SLUG } from '../data/kovaWikiScreenshots';
import { KovaWikiScreenMockup } from './KovaWikiScreenMockup';

export interface KovaWikiGuidePageProps {
  isAuthenticated: boolean;
  onOpenLogin: () => void;
  onOpenLanding: () => void;
  onBackToApp?: () => void;
  initialSlug?: string | null;
}

function normalizeVietnamese(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

const ROLE_FILTERS: Array<{ id: WikiRoleTag; label: string }> = [
  { id: 'all', label: 'Tất cả vai trò' },
  { id: 'manager', label: 'Quản lý · Chủ DN' },
  { id: 'sales', label: 'Sales · DMS · CSKH' },
  { id: 'warehouse', label: 'POS · Kho vận' },
  { id: 'finance', label: 'Kế toán · Nhân sự' },
];

export const KovaWikiGuidePage: React.FC<KovaWikiGuidePageProps> = ({
  isAuthenticated,
  onOpenLogin,
  onOpenLanding,
  onBackToApp,
  initialSlug,
}) => {
  const [activeSlug, setActiveSlug] = useState<string>(() => {
    if (initialSlug && WIKI_ARTICLES.some((a) => a.slug === initialSlug)) {
      return initialSlug;
    }
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('article') || params.get('guide');
    if (fromUrl && WIKI_ARTICLES.some((a) => a.slug === fromUrl)) {
      return fromUrl;
    }
    return WIKI_ARTICLES[0].slug;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<WikiRoleTag>('all');
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [helpfulVote, setHelpfulVote] = useState<Record<string, 'yes' | 'more'>>({});
  const [showHotspots, setShowHotspots] = useState(true);
  const [activeHotspotNum, setActiveHotspotNum] = useState<number>(1);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Reset screenshot state when switching articles
  useEffect(() => {
    setActiveHotspotNum(1);
    setLightboxOpen(false);
  }, [activeSlug]);

  // Press "/" to jump into Wiki search, "Escape" to close lightbox
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && lightboxOpen) {
        setLightboxOpen(false);
        return;
      }
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const filteredArticles = useMemo(() => {
    const q = normalizeVietnamese(searchQuery);
    return WIKI_ARTICLES.filter((article) => {
      if (roleFilter !== 'all' && !article.roles.includes(roleFilter)) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeVietnamese(
        [
          article.title,
          article.summary,
          article.modulePath,
          article.roleLabel,
          ...article.keywords,
          ...article.sections.map((s) => `${s.heading} ${s.body.join(' ')}`),
        ].join(' ')
      );
      return haystack.includes(q);
    });
  }, [searchQuery, roleFilter]);

  const activeArticle: WikiArticle = useMemo(() => {
    return WIKI_ARTICLES.find((a) => a.slug === activeSlug) ?? WIKI_ARTICLES[0];
  }, [activeSlug]);

  const activeCategory = useMemo(() => {
    return WIKI_CATEGORIES.find((c) => c.id === activeArticle.categoryId) ?? WIKI_CATEGORIES[0];
  }, [activeArticle]);

  const activeFigure = WIKI_SCREENSHOTS_BY_SLUG[activeArticle.slug] ?? null;

  const activeIndex = WIKI_ARTICLES.findIndex((a) => a.slug === activeArticle.slug);
  const prevArticle = activeIndex > 0 ? WIKI_ARTICLES[activeIndex - 1] : null;
  const nextArticle =
    activeIndex >= 0 && activeIndex < WIKI_ARTICLES.length - 1
      ? WIKI_ARTICLES[activeIndex + 1]
      : null;

  const selectArticle = (slug: string) => {
    setActiveSlug(slug);
    setMobileNavOpen(false);
    setCopiedSlug(false);
    window.history.replaceState({}, '', `/?wiki=1&guide=${encodeURIComponent(slug)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleCategory = (catId: string) => {
    setCollapsedCats((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const handleCopyDeepLink = () => {
    const url = `${window.location.origin}/?wiki=1&guide=${encodeURIComponent(activeArticle.slug)}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedSlug(true);
        window.setTimeout(() => setCopiedSlug(false), 2500);
      });
    }
  };

  const scrollToHeading = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const toggleChecklist = (key: string) => {
    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderSidebarTree = () => (
    <div className="space-y-5">
      {/* Role filter */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 mb-2">
          Lọc theo vai trò
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ROLE_FILTERS.map((role) => {
            const active = roleFilter === role.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setRoleFilter(role.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {role.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category tree */}
      <nav aria-label="Danh mục tài liệu Wiki" className="space-y-3">
        {WIKI_CATEGORIES.map((cat) => {
          const catArticles = filteredArticles.filter((a) => a.categoryId === cat.id);
          if (catArticles.length === 0) return null;
          const isCollapsed = Boolean(collapsedCats[cat.id]) && !searchQuery.trim();
          return (
            <div key={cat.id} className="border-b border-slate-200/70 dark:border-slate-800/70 pb-3 last:border-b-0">
              <button
                type="button"
                onClick={() => toggleCategory(cat.id)}
                className="w-full flex items-center justify-between gap-2 py-1 text-left cursor-pointer group"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono-num tabular-nums text-[11px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                    {cat.index}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-[0.06em] text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                    {cat.title}
                  </span>
                </div>
                {isCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </button>

              {!isCollapsed && (
                <ul className="mt-1.5 space-y-1">
                  {catArticles.map((art) => {
                    const isCurrent = art.slug === activeArticle.slug;
                    return (
                      <li key={art.slug}>
                        <button
                          type="button"
                          onClick={() => selectArticle(art.slug)}
                          className={`w-full text-left px-3 py-2 rounded-lg text-[13px] leading-snug transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {art.title}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}

        {filteredArticles.length === 0 && (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <p>Không tìm thấy bài viết khớp từ khóa &ldquo;{searchQuery}&rdquo;.</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRoleFilter('all');
              }}
              className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Xóa bộ lọc tìm kiếm
            </button>
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFBFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased">
      {/* STRICT 3-ZONE TOP BAR */}
      <header className="sticky top-0 z-50 h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 print:hidden">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Zone 1: Brand + Wiki label */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              aria-label="Mở danh mục hướng dẫn"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => selectArticle(WIKI_ARTICLES[0].slug)}
              className="flex items-center gap-2.5 whitespace-nowrap cursor-pointer focus:outline-none"
            >
              <img
                src="/kova-logo.png"
                alt="Logo KOVA"
                className="w-8 h-8 rounded-lg object-cover shrink-0"
              />
              <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                KOVA
              </span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                Wiki Hướng dẫn
              </span>
            </button>
          </div>

          {/* Zone 2: Center Search Input */}
          <div className="hidden md:flex flex-1 max-w-md relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm hướng dẫn (ví dụ: hóa đơn ND123, GPS, chấm công QR...)"
              className="w-full h-10 pl-10 pr-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-slate-950 transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Xóa từ khóa"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <span className="hidden lg:inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono-num text-slate-400 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5">
                /
              </span>
            )}
          </div>

          {/* Zone 3: Navigation actions */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenLanding}
              className="hidden sm:inline-flex text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap px-2 py-1.5 cursor-pointer"
            >
              Trang giới thiệu
            </button>
            {isAuthenticated && onBackToApp ? (
              <button
                type="button"
                onClick={onBackToApp}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Vào hệ thống
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Đăng nhập
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Search Bar */}
      <div className="md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 print:hidden">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm bài hướng dẫn trong Wiki KOVA..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[88vw] bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full shadow-2xl">
            <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900 dark:text-white">
                <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Danh mục Wiki ({WIKI_ARTICLES.length} bài)</span>
              </div>
              <button
                type="button"
                aria-label="Đóng danh mục"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">{renderSidebarTree()}</div>
          </aside>
        </div>
      )}

      {/* MAIN 3-COLUMN WIKI LAYOUT */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 flex items-start gap-8 xl:gap-12">
        {/* LEFT STICKY CATEGORY TREE (Desktop) */}
        <aside className="hidden lg:block w-72 shrink-0 sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pr-2 print:hidden">
          {renderSidebarTree()}
        </aside>

        {/* CENTER EDITORIAL READING CANVAS */}
        <article className="flex-1 min-w-0 max-w-3xl">
          {/* Quick search hits banner when searching */}
          {searchQuery.trim() && (
            <div className="mb-6 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 print:hidden">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                <span>
                  Tìm thấy {filteredArticles.length} bài viết phù hợp với &ldquo;{searchQuery}&rdquo;
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="hover:underline cursor-pointer"
                >
                  Đóng tìm kiếm
                </button>
              </div>
              {filteredArticles.length > 0 && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredArticles.slice(0, 6).map((art) => (
                    <button
                      key={art.slug}
                      type="button"
                      onClick={() => {
                        selectArticle(art.slug);
                        setSearchQuery('');
                      }}
                      className="text-left p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                        {art.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        {art.modulePath}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Breadcrumb & Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                {activeCategory.index} · {activeCategory.title}
              </span>
              <span>/</span>
              <span className="truncate">{activeArticle.modulePath}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0 print:hidden">
              <button
                type="button"
                onClick={handleCopyDeepLink}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
              >
                {copiedSlug ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-600 dark:text-emerald-400">Đã chép liên kết</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Chép link gửi nhân viên</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>In tài liệu</span>
              </button>
            </div>
          </div>

          {/* Article Header */}
          <header className="mt-4 pb-6 border-b border-slate-200 dark:border-slate-800">
            <h1 className="font-display text-2xl sm:text-3xl lg:text-[2.1rem] font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {activeArticle.title}
            </h1>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeArticle.summary}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono-num tabular-nums font-medium text-slate-700 dark:text-slate-300">
                Đọc khoảng {activeArticle.readMinutes} phút
              </span>
              <span>·</span>
              <span>Đối tượng: {activeArticle.roleLabel}</span>
              <span>·</span>
              <span>Vị trí: {activeArticle.modulePath}</span>
            </div>
          </header>

          {/* Illustrated Screen Guide Figure with Interactive Callout Pins */}
          {activeFigure && (
            <figure className="mt-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              {/* Quiet Window Bar */}
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ImageIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {activeFigure.windowTitle}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0 print:hidden">
                  <button
                    type="button"
                    onClick={() => setShowHotspots((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                  >
                    {showHotspots ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Ẩn đánh số</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Hiện đánh số</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Phóng to màn hình</span>
                  </button>
                </div>
              </div>

              {/* Authentic Interactive KOVA App Screen Preview */}
              <div className="bg-slate-50 dark:bg-slate-950 overflow-hidden">
                <KovaWikiScreenMockup
                  figure={activeFigure}
                  showHotspots={showHotspots}
                  activeHotspotNum={activeHotspotNum}
                  onSelectHotspot={setActiveHotspotNum}
                />
              </div>

              {/* Numbered Annotation Legend Grid */}
              <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
                <figcaption className="text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Minh họa giao diện:
                  </span>{' '}
                  {activeFigure.caption}
                </figcaption>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeFigure.hotspots.map((spot) => {
                    const isActive = activeHotspotNum === spot.number;
                    return (
                      <button
                        key={spot.number}
                        type="button"
                        onMouseEnter={() => setActiveHotspotNum(spot.number)}
                        onClick={() => setActiveHotspotNum(spot.number)}
                        className={`text-left rounded-xl border px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                          isActive
                            ? 'border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40'
                            : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full font-mono-num tabular-nums text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                            isActive
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {spot.number}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {spot.label}
                          </div>
                          <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                            {spot.detail}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </figure>
          )}

          {/* Article Sections */}
          <div className="mt-8 space-y-10">
            {activeArticle.sections.map((section) => (
              <section key={section.id} id={section.id} className="scroll-mt-24 space-y-4">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {section.heading}
                </h2>

                {section.body.map((paragraph) => (
                  <p
                    key={paragraph}
                    className="text-sm sm:text-[15px] leading-relaxed text-slate-700 dark:text-slate-300"
                  >
                    {paragraph}
                  </p>
                ))}

                {/* Numbered step-by-step guide */}
                {section.steps && section.steps.length > 0 && (
                  <ol className="mt-4 space-y-3">
                    {section.steps.map((step, idx) => (
                      <li
                        key={step.title}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5 flex items-start gap-4"
                      >
                        <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/70 dark:border-indigo-800/70 font-mono-num tabular-nums text-xs font-bold text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                          0{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {step.title}
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                            {step.detail}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}

                {/* Structured reference table */}
                {section.table && (
                  <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[540px]">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs uppercase tracking-[0.08em] text-slate-500 dark:text-slate-400">
                            {section.table.headers.map((h) => (
                              <th key={h} className="py-3 px-4 font-semibold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                          {section.table.rows.map((row, rowIdx) => (
                            <tr
                              key={rowIdx}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                            >
                              {row.map((cell, cellIdx) => (
                                <td
                                  key={cellIdx}
                                  className={`py-3 px-4 leading-relaxed ${
                                    cellIdx === 0
                                      ? 'font-semibold text-slate-900 dark:text-white'
                                      : 'text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Callout block (clean 1px border, zero thick left accent slop) */}
                {section.callout && (
                  <div
                    className={`mt-4 rounded-xl border p-4 sm:p-5 flex items-start gap-3.5 ${
                      section.callout.type === 'warning'
                        ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30'
                        : section.callout.type === 'example'
                          ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25'
                          : 'border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30'
                    }`}
                  >
                    {section.callout.type === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                    ) : section.callout.type === 'example' ? (
                      <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                    ) : (
                      <Lightbulb className="w-4 h-4 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold uppercase tracking-[0.08em] text-slate-900 dark:text-white">
                        {section.callout.title}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        {section.callout.content}
                      </p>
                    </div>
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Interactive Implementation Checklist */}
          {activeArticle.checklist && activeArticle.checklist.length > 0 && (
            <section className="mt-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Danh sách kiểm tra triển khai nhanh
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Đánh dấu các mục đã hoàn thành khi hướng dẫn nhân sự mới
              </p>
              <ul className="mt-4 space-y-2.5">
                {activeArticle.checklist.map((item, idx) => {
                  const key = `${activeArticle.slug}_${idx}`;
                  const checked = Boolean(checkedSteps[key]);
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => toggleChecklist(key)}
                        className="w-full flex items-start gap-3 text-left text-sm cursor-pointer group"
                      >
                        <span
                          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 group-hover:border-indigo-500'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span
                          className={
                            checked
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-700 dark:text-slate-200'
                          }
                        >
                          {item}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Article Helpful Feedback */}
          <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 print:hidden">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
              Bài hướng dẫn này có giải quyết được câu hỏi của bạn không?
            </span>
            {helpfulVote[activeArticle.slug] ? (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Cảm ơn phản hồi của bạn — đội ngũ KOVA đã ghi nhận.
              </span>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setHelpfulVote((prev) => ({ ...prev, [activeArticle.slug]: 'yes' }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 hover:text-indigo-600 cursor-pointer"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>Rất hữu ích</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setHelpfulVote((prev) => ({ ...prev, [activeArticle.slug]: 'more' }))
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-slate-400 cursor-pointer"
                >
                  Cần hướng dẫn chi tiết hơn
                </button>
              </div>
            )}
          </div>

          {/* Previous / Next Article Navigation */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 print:hidden">
            {prevArticle ? (
              <button
                type="button"
                onClick={() => selectArticle(prevArticle.slug)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 text-left hover:border-indigo-400 transition-colors cursor-pointer"
              >
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Bài trước</span>
                </div>
                <div className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                  {prevArticle.title}
                </div>
              </button>
            ) : (
              <div />
            )}
            {nextArticle && (
              <button
                type="button"
                onClick={() => selectArticle(nextArticle.slug)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 text-right hover:border-indigo-400 transition-colors cursor-pointer"
              >
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>Bài tiếp theo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
                <div className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                  {nextArticle.title}
                </div>
              </button>
            )}
          </div>
        </article>

        {/* RIGHT STICKY TABLE OF CONTENTS (xl+) */}
        <aside className="hidden xl:block w-60 shrink-0 sticky top-24 print:hidden">
          <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            Mục lục bài viết
          </div>
          <ul className="mt-3 space-y-2 border-l border-slate-200 dark:border-slate-800 pl-3.5">
            {activeArticle.sections.map((section) => (
              <li key={section.id}>
                <button
                  type="button"
                  onClick={() => scrollToHeading(section.id)}
                  className="text-left text-xs leading-relaxed text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                >
                  {section.heading}
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="font-semibold text-slate-900 dark:text-white">
              Cần hỗ trợ triển khai trực tiếp?
            </div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              Đội ngũ kỹ thuật KOVA hỗ trợ nạp dữ liệu mẫu và đào tạo trực tuyến 1:1.
            </p>
            <button
              type="button"
              onClick={onOpenLanding}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Đặt lịch hướng dẫn triển khai
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      </div>

      {/* Fullscreen KOVA Screen Preview Lightbox Modal */}
      {lightboxOpen && activeFigure && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeFigure.windowTitle}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {activeFigure.windowTitle}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {activeFigure.routeBadge}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowHotspots((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                >
                  {showHotspots ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Ẩn đánh số</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Hiện đánh số</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Đóng màn hình phóng to"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Đóng</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <KovaWikiScreenMockup
                  figure={activeFigure}
                  showHotspots={showHotspots}
                  activeHotspotNum={activeHotspotNum}
                  onSelectHotspot={setActiveHotspotNum}
                  expanded
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {activeFigure.hotspots.map((spot) => {
                  const isActive = activeHotspotNum === spot.number;
                  return (
                    <button
                      key={spot.number}
                      type="button"
                      onClick={() => setActiveHotspotNum(spot.number)}
                      className={`text-left rounded-xl border px-3 py-2.5 flex items-start gap-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full font-mono-num tabular-nums text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                          isActive
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {spot.number}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {spot.label}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {spot.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KovaWikiGuidePage;
