import React, { useEffect, useState } from 'react';
import { Language, LeaderboardData, Video, ChannelInfo, LeaderboardEntry } from '../types';
import { KickIcon } from './Icons';
import BotrixLeaderboard from './BotrixLeaderboard';
import { fetchKickHub } from '../utils/kickApi';

interface StatsSectionProps {
  lang: Language;
}

const FALLBACK_IMAGE = "https://files.kick.com/images/user/1106194/profile_image/conversion/140c7236-24f9-4267-b318-6be659f6035e-fullsize.webp";

const formatNumber = (num: number) => {
  return new Intl.NumberFormat('en-US', { notation: "compact", maximumFractionDigits: 1 }).format(num || 0);
};

const fmtDur = (ms: number) => {
  const s = Math.floor((ms > 1000000 ? ms / 1000 : ms) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

// Skeleton Primitive
const Skeleton: React.FC<{ className: string }> = ({ className }) => (
  <div className={`bg-white/5 animate-pulse rounded-xl ${className}`}></div>
);

// Animated followers counter (rAF, reduced-motion safe)
const KickCount: React.FC<{ value: number }> = ({ value }) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 1400);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span dir="ltr">{n.toLocaleString('en-US')}</span>;
};

// --- CHAMPION ICONS ---

const CrownIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <defs>
      <linearGradient id="crownGold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="55%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <path fill="url(#crownGold)" d="M2.5 8.5 6.5 12l5.5-7 5.5 7 4-3.5L20 18H4L2.5 8.5z" />
    <rect x="4" y="18.6" width="16" height="2.2" rx="1.1" fill="url(#crownGold)" />
    <circle cx="12" cy="12.6" r="1.4" fill="#FFF7D6" />
  </svg>
);

const BoltIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <defs>
      <linearGradient id="boltRose" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#E8D5A8" />
        <stop offset="55%" stopColor="#C9A24B" />
        <stop offset="100%" stopColor="#8A6A3A" />
      </linearGradient>
    </defs>
    <path fill="url(#boltRose)" d="M13 2 4.5 13.5H10L9 22l8.5-11.5H12L13 2z" />
  </svg>
);

const MedalIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className}>
    <defs>
      <linearGradient id="medalCyan" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F4E6C3" />
        <stop offset="55%" stopColor="#D9C08A" />
        <stop offset="100%" stopColor="#A8823F" />
      </linearGradient>
    </defs>
    <path stroke="url(#medalCyan)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M8.5 9.5 6 2h4.5L12 6.8 13.5 2H18l-2.5 7.5" />
    <circle cx="12" cy="15" r="5.2" stroke="url(#medalCyan)" strokeWidth="2.2" />
    <circle cx="12" cy="15" r="1.6" fill="url(#medalCyan)" />
  </svg>
);

interface LeaderboardCardProps {
  title: string;
  subtitle: string;
  data: LeaderboardEntry[];
  icon: React.ReactNode;
  accentColor: 'yellow' | 'rose' | 'cyan';
  isMain?: boolean;
  lang: Language;
  t: any;
  delay: number;
  emptyLabel?: string;
  className?: string;
}

const LeaderboardCard: React.FC<LeaderboardCardProps> = ({ title, subtitle, data, icon, accentColor, isMain, lang, t, delay, emptyLabel, className }) => {

  // Unified brown config — like the logo, calm for eyes
  const config = {
    yellow: {
      border: 'border-[#C9A24B]/25',
      text: 'text-[#D9C08A]',
      bgIcon: 'bg-[#C9A24B]/10',
      gradient: 'from-[#F0DDAE] to-[#8A6A3A]',
      subText: 'text-[#D9C08A]/50',
      glowColor: '201,162,75',
      barBright: '#E8D5A8',
      barDeep: '#8A6A3A',
      medalBg: 'linear-gradient(160deg,#F0DDAE,#C9A24B 55%,#8A6A3A)',
      orb: 'bg-[#C9A24B]/10'
    },
    rose: {
      border: 'border-[#C9A24B]/25',
      text: 'text-[#D9C08A]',
      bgIcon: 'bg-[#C9A24B]/10',
      gradient: 'from-[#E8D5A8] to-[#8A6A3A]',
      subText: 'text-[#D9C08A]/50',
      glowColor: '201,162,75',
      barBright: '#D9C08A',
      barDeep: '#8A6A3A',
      medalBg: 'linear-gradient(160deg,#E8D5A8,#A8823F 60%,#5C4A2A)',
      orb: 'bg-[#C9A24B]/10'
    },
    cyan: {
      border: 'border-[#C9A24B]/25',
      text: 'text-[#D9C08A]',
      bgIcon: 'bg-[#C9A24B]/10',
      gradient: 'from-[#E8D5A8] to-[#8A6A3A]',
      subText: 'text-[#D9C08A]/50',
      glowColor: '201,162,75',
      barBright: '#F0DDAE',
      barDeep: '#8A6A3A',
      medalBg: 'linear-gradient(160deg,#D9C08A,#8A6A3A 60%,#3A2E1A)',
      orb: 'bg-[#C9A24B]/10'
    }
  }[accentColor];

  // Helper for Rank Badges — modern pills
  const renderRankBadge = (rank: number) => {
    if (rank === 1) return (
      <div className="w-9 h-9 rounded-2xl flex items-center justify-center bg-gradient-to-br from-[#FFE9B8] to-[#C9A24B] shadow-[0_0_20px_rgba(255,215,106,0.5)] border border-white/40 text-black font-black text-sm shrink-0 rotate-3">
        1
      </div>
    );
    if (rank === 2) return (
      <div className="w-8 h-8 rounded-2xl flex items-center justify-center bg-gradient-to-br from-white to-white/60 shadow-[0_0_14px_rgba(255,255,255,0.3)] border border-white/60 text-black font-black text-xs shrink-0 -rotate-3">
        2
      </div>
    );
    if (rank === 3) return (
      <div className="w-8 h-8 rounded-2xl flex items-center justify-center bg-gradient-to-br from-[#FFB08A] to-[#B45309] shadow-[0_0_14px_rgba(255,138,92,0.4)] border border-white/30 text-white font-black text-xs shrink-0 rotate-2">
        3
      </div>
    );
    return (
      <span className="w-8 h-8 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-[11px] font-black text-white/40 shrink-0" dir="ltr">
        {rank < 10 ? `0${rank}` : rank}
      </span>
    );
  };

  // Render Empty State — modern glass
  if (!data || data.length === 0) {
    return (
      <div className={`
                 relative flex flex-col items-center justify-center p-6 text-center rounded-[28px] overflow-hidden
                 bg-white/[0.03] backdrop-blur-2xl border border-dashed border-white/10
                 transition-all duration-500 hover:border-white/25 hover:bg-white/[0.05] group
                  ${isMain ? 'z-10 min-h-[220px] md:min-h-[300px]' : 'min-h-[200px] md:min-h-[280px]'}
                 ${className}
             `}
        style={{ animationDelay: `${delay}ms` }}>
        <div className={`absolute -top-16 start-1/4 w-64 h-64 rounded-full ${config.orb} blur-[80px] pointer-events-none`} aria-hidden="true" />
        <div className={`p-4 md:p-5 rounded-3xl ${config.bgIcon} mb-4 opacity-70 group-hover:opacity-100 group-hover:scale-110 group-hover:-rotate-6 transition-all duration-500 border border-white/10`}>
          {React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: `w-6 h-6 md:w-8 md:h-8 ${config.text} drop-shadow-lg` })}
        </div>
        <h3 className={`text-sm md:text-base font-black text-white/70 mb-1 uppercase tracking-[0.2em]`}>{title}</h3>
        <p className={`text-[10px] md:text-xs ${config.subText} font-medium`}>{emptyLabel || t.noData}</p>
      </div>
    );
  }

  const sorted = [...data].sort((a, b) => b.quantity - a.quantity).slice(0, 10);
  const maxQ = Math.max(1, ...sorted.map(e => e.quantity || 0));
  const totalQ = sorted.reduce((s, e) => s + (e.quantity || 0), 0);
  const champ = sorted[0];

  return (
    <div
      className={`group relative rounded-[28px] transition-all duration-500 hover:-translate-y-1.5 ${isMain ? 'z-20 md:scale-[1.02]' : ''} ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="absolute -inset-2 rounded-[32px] blur-3xl opacity-40 group-hover:opacity-80 transition-opacity duration-700 pointer-events-none" style={{ background: `linear-gradient(180deg, rgba(${config.glowColor},0.25), transparent 65%)` }} aria-hidden="true" />
      <div className="card-sheen relative rounded-[28px] bg-white/[0.04] backdrop-blur-2xl border border-white/10 overflow-hidden transition-colors duration-500 group-hover:border-white/20 group-hover:bg-white/[0.06]">
        <div className={`absolute -top-20 end-0 w-72 h-72 rounded-full ${config.orb} blur-[90px] pointer-events-none`} aria-hidden="true" />
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-l from-transparent via-white/40 to-transparent" aria-hidden="true" />

        {/* Header — stacks vertically on narrow/mobile cards, single row on desktop */}
        <div className="relative p-4 sm:p-5 md:p-6 pb-4 flex flex-col md:flex-row md:items-center gap-3 border-b border-white/[0.07] z-10">
          <div className="flex items-center gap-3 md:gap-3.5 min-w-0 flex-1">
            <div className="w-11 h-11 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-2xl flex items-center justify-center border border-white/20 shrink-0 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6"
              style={{ background: config.medalBg, boxShadow: `0 12px 32px -8px rgba(${config.glowColor},0.6), inset 0 1px 0 rgba(255,255,255,0.5)` }}>
              {React.isValidElement(icon) ? React.cloneElement(icon as React.ReactElement<{ className?: string }>, { className: 'w-6 h-6 md:w-7 md:h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]' }) : icon}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className={`text-base sm:text-lg md:text-xl font-black text-white tracking-tight leading-tight truncate ${lang === 'ar' ? 'font-arabic' : ''}`}>{title}</h3>
              <span className={`block text-[9px] md:text-[10px] font-black uppercase tracking-[0.2em] md:tracking-[0.24em] bg-gradient-to-r ${config.gradient} bg-clip-text text-transparent mt-1 truncate`}>{subtitle}</span>
            </div>
          </div>
          <div className="flex items-center justify-between md:justify-end gap-3 rounded-2xl bg-black/40 border border-white/10 px-3.5 py-2 md:px-3 md:py-2 shrink-0">
            <p className="text-base md:text-lg font-black text-white leading-none" dir="ltr">{formatNumber(totalQ)}</p>
            <p className={`text-[8px] font-bold uppercase tracking-[0.18em] ${config.subText} whitespace-nowrap`}>{t.gift} • {sorted.length}</p>
          </div>
        </div>

        {/* Champion spotlight — biggest supporter, breathing room below header */}
        {champ && (
          <div className="mx-3 md:mx-4 mt-5">
            <p className="text-[9px] font-black tracking-[0.24em] text-white/30 uppercase mb-2 px-1">{lang === 'ar' ? 'أكبر الداعمين' : 'TOP SUPPORTER'}</p>
            <div className="rounded-2xl p-[1.5px] transition-transform duration-500 hover:scale-[1.01]" style={{ background: `linear-gradient(120deg, ${config.barBright}, ${config.barDeep}, ${config.barBright})` }}>
            <div className="card-sheen rounded-[14.5px] bg-black/85 backdrop-blur px-3 py-2.5 flex items-center gap-2.5 overflow-hidden">
              <span className="relative w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-black text-black text-sm" style={{ background: config.medalBg }}>
                {(champ.username || '?').charAt(0).toUpperCase()}
                <span className="absolute -top-1.5 -end-1 w-5 h-5"><CrownIcon className="w-5 h-5 drop-shadow-[0_0_8px_rgba(255,215,106,0.8)]" /></span>
              </span>
              <p className="flex-1 min-w-0 text-xs sm:text-sm md:text-[15px] font-black text-white truncate" dir="auto">{champ.username}</p>
              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${config.bgIcon} ${config.text} border border-white/15`} dir="ltr">{formatNumber(champ.quantity)}</span>
            </div>
            </div>
          </div>
        )}

        {/* List with progress bars — airy modern rows */}
        <div className="flex-1 p-2.5 md:p-3.5 space-y-1 relative overflow-y-auto max-h-[300px] md:max-h-[400px] scrollbar-hide">
          {sorted.slice(1).map((entry, idx) => {
            const rank = idx + 2;
            const pct = Math.max(4, Math.round(((entry.quantity || 0) / maxQ) * 100));
            return (
              <div key={idx} className="relative rounded-2xl p-2.5 md:p-3 transition-all duration-300 group/row hover:bg-white/[0.05] hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-12px_rgba(0,0,0,0.7)] border border-transparent hover:border-white/10 animate-fade-in-up"
                style={{ animationDelay: `${Math.min(idx * 70, 420)}ms` }}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="shrink-0 flex justify-center">
                    {renderRankBadge(rank)}
                  </div>
                  <span className="w-8 h-8 rounded-full hidden sm:flex items-center justify-center text-[11px] font-black text-white/70 bg-white/[0.06] border border-white/10 shrink-0">
                    {(entry.username || '?').charAt(0).toUpperCase()}
                  </span>
                  <span className="flex-1 min-w-0 text-[13px] md:text-sm font-bold text-white/90 truncate group-hover/row:text-white transition-colors" dir="auto">
                    {entry.username}
                  </span>
                  <span className={`text-[13px] md:text-sm font-black tracking-wide ${config.text} shrink-0 rounded-lg bg-black/30 border border-white/10 px-2 py-1`} dir="ltr">
                    {formatNumber(entry.quantity)}
                  </span>
                </div>
                <div className="mt-2 ms-[52px] sm:ms-[76px] h-1 rounded-full bg-white/[0.06] overflow-hidden" dir="ltr">
                  <div className="bar-grow h-full rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${config.barBright}, ${config.barDeep})`, boxShadow: `0 0 10px rgba(${config.glowColor},0.6)`, animationDelay: `${idx * 80}ms` }} />
                </div>
              </div>
            );
          })}
          <div className="h-2"></div>
        </div>

        {/* Bottom Fade Mask */}
        <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-black/80 to-transparent pointer-events-none z-20"></div>
      </div>
    </div>
  );
};


const fmtClipDur = (sec: number) => {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
};

const vodIdOf = (v: any): string => {
  // web.kick.com v1 returns UUID directly in v.id (e.g. 01a25ba4-aac0-70f2-a01c-d95530eba0a8)
  if (typeof v?.id === 'string' && v.id.includes('-')) return v.id;
  return String(v?.video?.uuid || v?.uuid || v?.id || '');
};

export const StatsSection: React.FC<StatsSectionProps> = ({ lang }) => {
  // Initialize as null to indicate "loading"
  const [leaderboards, setLeaderboards] = useState<LeaderboardData | null>(null);
  const [videos, setVideos] = useState<any[] | null>(null);
  const [totalVideosCount, setTotalVideosCount] = useState<number>(0);
  const [clips, setClips] = useState<any[] | null>(null);
  const [totalClipsCount, setTotalClipsCount] = useState<number>(0);
  const [channelInfo, setChannelInfo] = useState<ChannelInfo | null>(null);

  const t = {
    followers: lang === 'en' ? 'Followers' : 'متابع',
    topGifters: lang === 'en' ? 'Top Gifters' : 'كبار الداعمين',
    allTime: lang === 'en' ? 'All Time' : 'الأفضل',
    monthly: lang === 'en' ? 'Monthly' : 'شهرياً',
    weekly: lang === 'en' ? 'Weekly' : 'أسبوعياً',
    recentVods: lang === 'en' ? 'Past Streams' : 'البثوث السابقة',
    recentClips: lang === 'en' ? 'Recent Clips' : 'آخر اللقطات',
    views: lang === 'en' ? 'Views' : 'مشاهدة',
    perHour: lang === 'en' ? '/ hr' : '/ ساعة',
    gift: lang === 'en' ? 'Gifts' : 'هدية',
    subBadges: lang === 'en' ? 'Sub Badges' : 'شارات المشتركين',
    noData: lang === 'en' ? 'No Data' : 'لا يوجد بيانات',
    watching: lang === 'en' ? 'Now Playing' : 'جاري المشاهدة',

    // Custom Empty States
    noDataWeekly: lang === 'en' ? 'No active gifters this week' : 'لا يوجد داعمين هذا الأسبوع',
    noDataMonthly: lang === 'en' ? 'No active gifters this month' : 'لا يوجد داعمين لهذا الشهر',
    noDataAllTime: lang === 'en' ? 'No records found' : 'لا يوجد سجلات بعد',
  };

  useEffect(() => {
    let cancelled = false;
    fetchKickHub()
      .then((hub) => {
        if (cancelled) return;
        const chData = hub?.channel?.data || hub?.channel;
        if (chData) {
          setChannelInfo({
            followers_count: chData.followers_count || 0,
            subscriber_badges: chData.subscriber_badges || [],
          });
        } else {
          setChannelInfo({ followers_count: 0, subscriber_badges: [] });
        }

        const lbData = hub?.leaderboards?.data || hub?.leaderboards;
        if (lbData) {
          setLeaderboards({
            gifts: lbData.gifts || [],
            gifts_week: lbData.gifts_week || [],
            gifts_month: lbData.gifts_month || [],
          });
        } else {
          setLeaderboards({ gifts: [], gifts_week: [], gifts_month: [] });
        }

        const vidData = hub?.videos?.data || hub?.videos;
        const rawVideos = vidData?.videos || (Array.isArray(vidData) ? vidData : []);
        const sortedVideos = [...rawVideos].sort(
          (a: any, b: any) =>
            new Date(b?.start_time || b?.created_at || 0).getTime() -
            new Date(a?.start_time || a?.created_at || 0).getTime(),
        );
        setTotalVideosCount(sortedVideos.length);
        setVideos(sortedVideos.slice(0, 6));

        const clipData = hub?.clips?.data || hub?.clips;
        const rawClips = clipData?.clips || (Array.isArray(clipData) ? clipData : []);
        const sortedClips = [...rawClips].sort(
          (a: any, b: any) =>
            new Date(b?.created_at || 0).getTime() - new Date(a?.created_at || 0).getTime(),
        );
        setTotalClipsCount(sortedClips.length);
        setClips(sortedClips.slice(0, 4));
      })
      .catch(() => {
        if (cancelled) return;
        setChannelInfo({ followers_count: 0, subscriber_badges: [] });
        setLeaderboards({ gifts: [], gifts_week: [], gifts_month: [] });
        setVideos([]);
        setClips([]);
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <>
      <div className="w-full space-y-10 animate-fade-in-up" style={{ animationDelay: '0.2s' }}>

        {/* --- KICK FORTRESS: followers + sub badges in 3D --- */}
        {channelInfo ? (
          <div className="relative [perspective:1200px]">
            <div className="absolute -inset-2 rounded-[36px] bg-gradient-to-b from-[#C9A24B]/15 via-transparent to-transparent blur-2xl pointer-events-none" aria-hidden="true" />
            <div className="group card-sheen relative overflow-hidden rounded-[30px] border border-[#C9A24B]/25 bg-[#0d0505]/90 backdrop-blur-xl shadow-[0_30px_80px_-20px_rgba(201,162,75,0.3)] [transform-style:preserve-3d]">
              <div aria-hidden="true" className="absolute -end-8 -bottom-12 opacity-[0.07] scale-[3.2] origin-bottom-right pointer-events-none text-[#C9A24B]">
                <KickIcon className="w-24 h-24" />
              </div>
              <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-l from-transparent via-[#C9A24B]/70 to-transparent" />
              <div className="relative p-5 sm:p-8 flex flex-col lg:flex-row items-center gap-6 lg:gap-10 [transform-style:preserve-3d]">

                {/* brown K emblem (logo colors) + followers + subscribe */}
                <div className="flex items-center justify-center sm:justify-start gap-4 sm:gap-5 shrink-0 w-full sm:w-auto">
                  <div className="relative w-[72px] h-[72px] sm:w-24 sm:h-24 shrink-0">
                    <div className="absolute inset-0 rounded-[22px] sm:rounded-[24px] bg-gradient-to-b from-[#F0DDAE] via-[#C9A24B] to-[#8A6A3A] border border-[#D9C08A]/60 shadow-[0_0_30px_rgba(201,162,75,0.35),inset_0_1px_0_rgba(255,255,255,0.5)] flex items-center justify-center transition-transform duration-500 group-hover:scale-105">
                      <KickIcon className="w-9 h-9 sm:w-12 sm:h-12 text-black" />
                    </div>
                    <span className="absolute -bottom-2 inset-x-6 h-3 rounded-full bg-[#C9A24B]/40 blur-md" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 text-center sm:text-start">
                    <p className="inline-flex items-center gap-1.5 text-[10px] font-black tracking-[0.25em] text-[#D9C08A] uppercase">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#C9A24B]" />
                      {t.followers} • KICK
                    </p>
                    <p className="text-4xl sm:text-5xl font-black text-white tracking-tighter leading-none mt-1 drop-shadow-lg">
                      <KickCount value={channelInfo.followers_count} />
                    </p>
                    <a href="https://kick.com/firas/subscribe" target="_blank" rel="noopener noreferrer"
                      className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-black px-6 py-2.5 rounded-full bg-gradient-to-b from-[#F0DDAE] via-[#C9A24B] to-[#8A6A3A] text-black shadow-[0_12px_30px_-10px_rgba(201,162,75,0.6)] hover:brightness-110 active:scale-95 transition-all duration-300">
                      {lang === 'en' ? 'SUBSCRIBE' : 'اشترك الآن'}
                      <svg className={`w-3.5 h-3.5 ${lang === 'ar' ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
                    </a>
                  </div>
                </div>

                {/* sub badges podium */}
                <div className="flex-1 w-full min-w-0">
                  {channelInfo.subscriber_badges && channelInfo.subscriber_badges.length > 0 && (
                    <>
                      <div className="flex items-center justify-center lg:justify-end gap-2.5 mb-4">
                        <span className="text-[10px] text-white/40 font-black uppercase tracking-[0.25em]">{t.subBadges}</span>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#C9A24B]/15 border border-[#C9A24B]/40 text-[#D9C08A]" dir="ltr">{channelInfo.subscriber_badges.length}</span>
                      </div>
                      <div className="flex flex-wrap justify-center lg:justify-end gap-2 sm:gap-3.5">
                        {[...channelInfo.subscriber_badges].sort((a, b) => a.months - b.months).map((badge, i) => (
                          <a key={badge.id} href="https://kick.com/firas/subscribe" target="_blank" rel="noopener noreferrer" title={lang === 'en' ? 'Subscribe to unlock this badge' : 'اشترك للحصول على هذه الشارة'}
                            className="flex flex-col items-center basis-[calc(25%-6px)] sm:basis-auto opacity-0 animate-fade-in-up" style={{ animationDelay: `${i * 90}ms` }}>
                            <div className="group/badge relative w-14 h-14 sm:w-[68px] sm:h-[68px] rounded-2xl bg-gradient-to-b from-white/[0.08] to-white/[0.02] border border-white/10 p-2 transition-all duration-300 hover:-translate-y-1.5 hover:border-[#C9A24B]/60 hover:shadow-[0_14px_30px_-8px_rgba(201,162,75,0.55)]">
                              <div className="absolute inset-x-3 top-0 h-px bg-gradient-to-l from-transparent via-white/40 to-transparent" />
                              <img
                                src={badge.badge_image.src}
                                alt={`${badge.months} months subscriber badge`}
                                loading="lazy"
                                className="w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)] transition-transform duration-300 group-hover/badge:scale-110"
                                title={`${badge.months} Months`}
                              />
                            </div>
                            <span className="mt-1.5 text-[9px] sm:text-[10px] font-black text-white/50 tracking-wider" dir="ltr">{badge.months}M</span>
                            <span className="w-8 h-[3px] rounded-full bg-black/60 border-b border-white/10 mt-1" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </>
                  )}
                </div>

              </div>
            </div>
          </div>
        ) : (
          <Skeleton className="h-32 w-full rounded-[30px]" />
        )}

        {/* --- LEADERBOARDS --- */}
        <div id="leaderboard" className="relative space-y-7 scroll-mt-28">

          {/* Modern Header */}
          <div className="relative rounded-[28px] border border-white/10 bg-white/[0.03] backdrop-blur-2xl overflow-hidden">
            <div className="absolute -top-20 start-1/3 w-96 h-96 rounded-full bg-[#FFD76A]/[0.08] blur-[100px] pointer-events-none" aria-hidden="true" />
            <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-l from-transparent via-[#FFD76A]/60 to-transparent" aria-hidden="true" />
            <div className="relative p-5 sm:p-7 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-start">
              <span className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-[20px] flex items-center justify-center shrink-0 border border-white/20 transition-transform duration-500 hover:scale-110 hover:-rotate-6"
                style={{ background: 'linear-gradient(160deg,#FFE9B8,#C9A24B 55%,#8A6A3A)', boxShadow: '0 16px 40px -12px rgba(255,215,106,0.6), inset 0 1px 0 rgba(255,255,255,0.5)' }}>
                <CrownIcon className="w-7 h-7 sm:w-8 sm:h-8" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className={`text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight leading-none ${lang === 'ar' ? 'font-arabic' : ''}`}>
                  {t.topGifters}
                </h2>
                <p className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.28em] bg-gradient-to-r from-[#FFE9B8] to-[#8A6A3A] bg-clip-text text-transparent mt-2" dir="ltr">HALL OF GENEROSITY • LIVE</p>
              </div>
              <span className="shrink-0 inline-flex items-center gap-2 text-[10px] font-black px-3.5 py-2 rounded-full bg-[#FFD76A]/10 border border-[#FFD76A]/30 text-[#FFE9B8]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FFD76A] animate-pulse shadow-[0_0_10px_#FFD76A]" />
                {lang === 'en' ? 'UPDATED LIVE' : 'يتحدث مباشرة'}
              </span>
            </div>
          </div>

          {leaderboards ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4 items-start relative px-1 mt-6 md:mt-12">

              {/* All Time (Center on Desktop, Top Full on Mobile) - Gold/Yellow Theme */}
              <LeaderboardCard
                title={t.allTime}
                subtitle="Legends"
                data={leaderboards.gifts}
                icon={<CrownIcon />}
                accentColor="yellow"
                isMain={true}
                lang={lang}
                t={t}
                delay={0}
                emptyLabel={t.noDataAllTime}
                className="col-span-2 md:col-span-1 order-1 md:order-2"
              />

              {/* Weekly (Left on Desktop, Side-by-side on Mobile) - Rose Theme */}
              <LeaderboardCard
                title={t.weekly}
                subtitle="Active"
                data={leaderboards.gifts_week}
                icon={<BoltIcon />}
                accentColor="rose"
                lang={lang}
                t={t}
                delay={100}
                emptyLabel={t.noDataWeekly}
                className="col-span-1 md:col-span-1 order-2 md:order-1"
              />

              {/* Monthly (Right on Desktop, Side-by-side on Mobile) - Cyan/Blue Theme */}
              <LeaderboardCard
                title={t.monthly}
                subtitle="Stars"
                data={leaderboards.gifts_month}
                icon={<MedalIcon />}
                accentColor="cyan"
                lang={lang}
                t={t}
                delay={200}
                emptyLabel={t.noDataMonthly}
                className="col-span-1 md:col-span-1 order-3 md:order-3"
              />

            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4 mt-6 md:mt-12">
              <Skeleton className="col-span-2 md:col-span-1 order-1 md:order-2 h-80 md:h-[480px] w-full rounded-3xl" />
              <Skeleton className="col-span-1 order-2 md:order-1 h-64 md:h-96 w-full rounded-3xl" />
              <Skeleton className="col-span-1 order-3 md:order-3 h-64 md:h-96 w-full rounded-3xl" />
            </div>
          )}
        </div>

        {/* --- BOTRIX LEADERBOARD (Most Active Across Streams) --- */}
        <div className="pt-8 border-t border-white/5">
          <BotrixLeaderboard lang={lang} />
        </div>

        {/* --- PAST STREAMS + RECENT CLIPS (Gold Citadel Edition, matching reference layout) --- */}
        <div id="videos" className="pt-8 border-t border-white/[0.07] scroll-mt-28 space-y-10">

          {/* 1) PAST STREAMS (3-col sleek cards, direct Kick VOD links) */}
          <div className="space-y-4">
            {/* Header row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  <div className="absolute -inset-1.5 bg-[#C9A24B]/35 blur-lg opacity-50 rounded-2xl" aria-hidden="true" />
                  <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-b from-[#FFF3D6] via-[#C9A24B] to-[#8A6A3A] border border-white/25 shadow-[0_10px_28px_-8px_rgba(201,162,75,0.65)] flex items-center justify-center">
                    <svg className="w-5 h-5 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                </div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <h3 className="text-lg sm:text-xl md:text-2xl font-black text-white tracking-tight leading-none">{t.recentVods}</h3>
                  <span className="text-[11px] font-bold text-[#D9C08A]/65">
                    {lang === 'en' ? `${totalVideosCount} verified streams` : `${totalVideosCount} بثوث موثقة`}
                  </span>
                </div>
              </div>

              <a
                href="https://kick.com/firas/videos"
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-2 text-[11px] sm:text-xs font-black px-4 py-2 rounded-full bg-[#C9A24B]/10 border border-[#C9A24B]/35 text-[#F0DDAE] hover:bg-[#C9A24B] hover:text-black hover:border-[#F0DDAE] active:scale-95 transition-all duration-300"
              >
                <span>{lang === 'en' ? `View all videos (${totalVideosCount})` : `مشاهدة جميع الفيديوهات (${totalVideosCount})`}</span>
                <svg className={`w-3.5 h-3.5 ${lang === 'ar' ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </a>
            </div>

            {/* 3-col Grid */}
            {videos ? (
              videos.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {videos.map((video, i) => {
                    const vodId = vodIdOf(video);
                    const videoUrl = vodId ? `https://kick.com/firas/videos/${vodId}` : 'https://kick.com/firas/videos';
                    const videoTitle = video.title || video.session_title || (lang === 'en' ? 'Past Stream' : 'بث سابق');
                    const durRaw = Number(video.duration) || 0;
                    const durSec = durRaw > 1000000 ? Math.floor(durRaw / 1000) : durRaw;
                    const viewsVal = Number(video.viewer_count ?? video.views ?? video.video?.views ?? 0);
                    const durH = durSec / 3600;
                    const vph = durH > 0.05 ? Math.round(viewsVal / durH) : viewsVal;
                    const thumb =
                      video.thumbnail?.src ||
                      video.thumbnail?.url ||
                      (typeof video.thumbnail === 'string' ? video.thumbnail : '') ||
                      FALLBACK_IMAGE;
                    const catName =
                      video.category?.name ||
                      video.categories?.[0]?.name ||
                      video.categories?.[0]?.category?.name ||
                      '';
                    const rawDate = video.start_time || video.created_at;
                    const dateStr = rawDate
                      ? new Date(rawDate).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '';

                    return (
                      <a
                        key={vodId || i}
                        href={videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ animationDelay: `${Math.min(i * 70, 420)}ms` }}
                        className="animate-fade-in-up group relative flex flex-col rounded-[20px] overflow-hidden border border-[#C9A24B]/20 bg-[#0d0906]/90 backdrop-blur-xl hover:border-[#C9A24B]/70 hover:-translate-y-1 hover:shadow-[0_22px_50px_-18px_rgba(201,162,75,0.4)] active:scale-[0.99] transition-all duration-300"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-black">
                          <img
                            src={thumb}
                            alt={videoTitle}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
                            }}
                            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent pointer-events-none" />

                          {/* Category pill */}
                          {catName && (
                            <span className="absolute top-2.5 end-2.5 max-w-[65%] truncate text-[10px] font-bold px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur border border-white/15 text-white/90">
                              {catName}
                            </span>
                          )}

                          {/* Center Play Orb */}
                          <span className="absolute inset-0 m-auto w-12 h-12 rounded-full bg-black/60 backdrop-blur-md border border-[#F0DDAE]/65 flex items-center justify-center shadow-[0_0_26px_rgba(201,162,75,0.5)] transition-all duration-300 group-hover:scale-110 group-hover:bg-[#C9A24B] group-hover:text-black text-white">
                            <svg className="w-5 h-5 fill-current translate-x-[1px] rtl:-translate-x-[1px]" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z" />
                            </svg>
                          </span>

                          {/* Bottom Overlay Badges: Views + Duration */}
                          <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                            {durSec > 0 ? (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-black/80 border border-white/15 text-white/95 backdrop-blur" dir="ltr">
                                {fmtDur(durSec)}
                              </span>
                            ) : <span />}
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-black/80 border border-[#C9A24B]/35 text-[#F0DDAE] backdrop-blur">
                              {formatNumber(viewsVal)} {t.views}
                            </span>
                          </div>
                        </div>

                        {/* Body */}
                        <div className="p-3.5 sm:p-4 flex flex-col gap-1.5">
                          <h4 className="text-[13px] sm:text-sm font-black text-white truncate group-hover:text-[#F0DDAE] transition-colors">
                            {videoTitle}
                          </h4>
                          <p className="text-[10px] sm:text-[11px] font-bold text-white/45 truncate">
                            {formatNumber(viewsVal)} {t.views}
                            {dateStr ? ` • ${dateStr}` : ''}
                            {vph > 0 ? ` • ${formatNumber(vph)} ${t.perHour}` : ''}
                          </p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 rounded-3xl bg-white/[0.03] border border-dashed border-white/10 text-center text-white/40 text-sm font-bold">
                  {t.noData}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="rounded-[20px] border border-white/10 bg-white/[0.02] p-3 space-y-2.5">
                    <Skeleton className="aspect-video w-full rounded-xl" />
                    <Skeleton className="w-4/5 h-4 rounded-md" />
                    <Skeleton className="w-3/5 h-3 rounded-md" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2) RECENT CLIPS (4-col sleek cards in site's Gold Citadel colors, direct Kick clip links) */}
          <div id="clips" className="space-y-4 scroll-mt-28">
            {/* Header row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  <div className="absolute -inset-1.5 bg-[#C9A24B]/35 blur-lg opacity-50 rounded-2xl" aria-hidden="true" />
                  <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-b from-[#FFF3D6] via-[#C9A24B] to-[#8A6A3A] border border-white/25 shadow-[0_10px_28px_-8px_rgba(201,162,75,0.65)] flex items-center justify-center">
                    <svg className="w-5 h-5 text-black" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                  </div>
                </div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <h3 className="text-lg sm:text-xl md:text-2xl font-black text-white tracking-tight leading-none">{t.recentClips}</h3>
                  <span className="text-[11px] font-bold text-[#D9C08A]/65">
                    {lang === 'en' ? `${totalClipsCount} verified clips` : `${totalClipsCount} لقطة موثقة`}
                  </span>
                </div>
              </div>

              <a
                href="https://kick.com/firas/clips"
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 inline-flex items-center gap-2 text-[11px] sm:text-xs font-black px-4 py-2 rounded-full bg-[#C9A24B]/10 border border-[#C9A24B]/35 text-[#F0DDAE] hover:bg-[#C9A24B] hover:text-black hover:border-[#F0DDAE] active:scale-95 transition-all duration-300"
              >
                <span>{lang === 'en' ? `View all clips (${totalClipsCount})` : `مشاهدة جميع اللقطات (${totalClipsCount})`}</span>
                <svg className={`w-3.5 h-3.5 ${lang === 'ar' ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </a>
            </div>

            {/* 4-col Grid */}
            {clips ? (
              clips.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                  {clips.map((clip, i) => {
                    const clipUrl = clip.id ? `https://kick.com/firas/clips/${clip.id}` : 'https://kick.com/firas/clips';
                    const viewsVal = Number(clip.views_count ?? clip.view_count ?? clip.views ?? 0);
                    const creatorName = clip.creator?.username || '';
                    const catName = clip.category?.name || '';
                    const clipDur = Number(clip.duration) || 0;

                    return (
                      <a
                        key={clip.id || i}
                        href={clipUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ animationDelay: `${Math.min(i * 70, 350)}ms` }}
                        className="animate-fade-in-up group relative flex flex-col rounded-[20px] overflow-hidden border border-[#C9A24B]/20 bg-[#0d0906]/90 backdrop-blur-xl hover:border-[#C9A24B]/70 hover:-translate-y-1 hover:shadow-[0_22px_50px_-18px_rgba(201,162,75,0.4)] active:scale-[0.99] transition-all duration-300"
                      >
                        <div className="relative aspect-video w-full overflow-hidden bg-black">
                          <img
                            src={clip.thumbnail_url || FALLBACK_IMAGE}
                            alt={clip.title || 'Clip'}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = FALLBACK_IMAGE;
                            }}
                            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent pointer-events-none" />

                          {/* Rank pill */}
                          <span className="absolute top-2.5 start-2.5 text-[10px] font-black px-2 py-0.5 rounded-lg bg-[#C9A24B] text-black shadow-[0_4px_14px_rgba(201,162,75,0.5)]" dir="ltr">
                            #{i + 1}
                          </span>

                          {/* Center Play Orb */}
                          <span className="absolute inset-0 m-auto w-11 h-11 rounded-full bg-black/60 backdrop-blur-md border border-[#F0DDAE]/65 flex items-center justify-center shadow-[0_0_24px_rgba(201,162,75,0.5)] transition-all duration-300 group-hover:scale-110 group-hover:bg-[#C9A24B] group-hover:text-black text-white">
                            <svg className="w-4 h-4 fill-current translate-x-[1px] rtl:-translate-x-[1px]" viewBox="0 0 24 24">
                              <path d="M8 5v14l11-7z" />
                            </svg>
                          </span>

                          {/* Bottom Overlay Badges */}
                          <div className="absolute bottom-2 inset-x-2.5 flex items-center justify-between gap-2">
                            {clipDur > 0 ? (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-black/80 border border-white/15 text-white/90 backdrop-blur" dir="ltr">
                                {fmtClipDur(clipDur)}
                              </span>
                            ) : <span />}
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-black/80 border border-[#C9A24B]/35 text-[#F0DDAE] backdrop-blur">
                              {formatNumber(viewsVal)} {t.views}
                            </span>
                          </div>
                        </div>

                        {/* Body */}
                        <div className="p-3.5 flex flex-col gap-1.5">
                          <h4 className="text-[13px] font-black text-white truncate group-hover:text-[#F0DDAE] transition-colors">
                            {clip.title || (lang === 'en' ? 'Kick Clip' : 'لقطة من البث')}
                          </h4>
                          <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-white/45">
                            <span className="truncate">{catName || 'Kick'}</span>
                            {creatorName && (
                              <span className="shrink-0 text-[#D9C08A]/85 truncate" dir="ltr">@{creatorName}</span>
                            )}
                          </div>
                        </div>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 rounded-3xl bg-white/[0.03] border border-dashed border-white/10 text-center text-white/40 text-sm font-bold">
                  {t.noData}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="rounded-[20px] border border-white/10 bg-white/[0.02] p-3 space-y-2.5">
                    <Skeleton className="aspect-video w-full rounded-xl" />
                    <Skeleton className="w-4/5 h-4 rounded-md" />
                    <Skeleton className="w-3/5 h-3 rounded-md" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};