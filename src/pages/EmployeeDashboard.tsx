import { useAuth } from "@/contexts/AuthContext";
import { Navigate, Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { LogOut, Shield, CalendarDays, Users, LayoutDashboard, UserCog, Eye, Hand, FileText, ArrowLeft, BarChart3, Crown, ClipboardList, KeyRound, HelpCircle, ShieldCheck, Lock, DollarSign, ListChecks, ListPlus, FolderOpen, EyeOff, Smartphone, CreditCard, Mail, ChevronLeft, ChevronRight, Wrench, Menu, MessageSquare, Ticket, UserMinus, AlertTriangle } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import AdminSchedule from "@/components/admin/AdminSchedule";
import AdminEmployees from "@/components/admin/AdminEmployees";
import AdminOverview from "@/components/admin/AdminOverview";
import ViewerSchedule from "@/components/admin/ViewerSchedule";
import ComprehensiveSchedule from "@/components/admin/ComprehensiveSchedule";
import WebsiteAnalytics from "@/components/admin/WebsiteAnalytics";
import AdminBookings from "@/components/admin/AdminBookings";
import RolePermissions from "@/components/admin/RolePermissions";
import HowToGuide from "@/components/admin/HowToGuide";
import SecurityQuestionsSetup from "@/components/admin/SecurityQuestionsSetup";
import ChangePasswordInline from "@/components/admin/ChangePasswordInline";
import EarningsAnalytics from "@/components/admin/EarningsAnalytics";
import ClassRosters from "@/components/admin/ClassRosters";
import AdminReferralSources from "@/components/admin/AdminReferralSources";
import AdminFiles from "@/components/admin/AdminFiles";
import PaymentSettings from "@/components/admin/PaymentSettings";
import AutoEmails from "@/components/admin/AutoEmails";
import ITTickets from "@/components/admin/ITTickets";
import InstructorCertifications from "@/components/admin/InstructorCertifications";
import AdminDiscounts from "@/components/admin/AdminDiscounts";
import WorkLog from "@/components/admin/WorkLog";
import SubCoverage from "@/components/admin/SubCoverage";
import ScheduleReporting from "@/components/admin/ScheduleReporting";
import OtherPayments from "@/components/admin/OtherPayments";

import SignedWaivers from "@/components/admin/SignedWaivers";
import RegistrationIssues from "@/components/admin/RegistrationIssues";

import NotificationBell from "@/components/admin/NotificationBell";
import MessagingCenter from "@/components/admin/MessagingCenter";
import DashboardTour from "@/components/admin/DashboardTour";
import { Sparkles, Receipt } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { trackPresence } from "@/lib/employeePresence";
import Seo from "@/components/Seo";
import MissingSeatLimitAlert from "@/components/admin/MissingSeatLimitAlert";
import FeedbackNotice from "@/components/admin/FeedbackNotice";
import { shouldShowFeedbackNotice } from "@/lib/feedbackNotice";


const tabs = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, group: "today", roles: ["owner", "admin", "manager", "employee"] },
  { id: "my-schedule", label: "Upcoming Availability", icon: Hand, group: "today", roles: ["owner", "admin", "manager", "employee"] },
  { id: "messages", label: "Messages", icon: MessageSquare, group: "today", roles: ["owner", "admin", "manager", "employee"] },

  { id: "schedule", label: "Schedule Management", icon: CalendarDays, group: "classes", roles: ["owner", "admin", "manager"] },
  { id: "full-schedule", label: "Full Schedule", icon: FileText, group: "classes", roles: ["owner", "admin", "manager", "employee"] },
  { id: "rosters", label: "Class Rosters", icon: ListChecks, group: "classes", roles: ["owner", "admin", "manager", "employee"] },
  { id: "sub-coverage", label: "Sub Coverage", icon: UserMinus, group: "classes", roles: ["owner", "admin", "manager", "employee"] },
  { id: "schedule-reporting", label: "Schedule Reporting", icon: BarChart3, group: "classes", roles: ["owner"] },

  { id: "bookings", label: "Bookings", icon: ClipboardList, group: "students", roles: ["owner", "admin"] },
  { id: "registration-issues", label: "Registration Issues", icon: AlertTriangle, group: "students", roles: ["owner", "admin"] },
  { id: "signed-waivers", label: "Signed Waivers", icon: ShieldCheck, group: "students", roles: ["owner", "admin"] },
  { id: "referrals", label: "Referral Sources", icon: ListPlus, group: "students", roles: ["owner", "admin"] },

  { id: "employees", label: "Employees", icon: Users, group: "team", roles: ["owner", "admin"] },
  { id: "certifications", label: "Certifications", icon: ShieldCheck, group: "team", roles: ["owner", "admin", "manager", "employee"] },
  { id: "work-log", label: "Work Log", icon: ClipboardList, group: "team", roles: ["owner", "admin", "manager", "employee"] },
  { id: "roles", label: "Role Permissions", icon: KeyRound, group: "team", roles: ["owner"] },

  { id: "earnings", label: "Financial", icon: DollarSign, group: "business", roles: ["owner"] },
  { id: "other-payments", label: "Other Payments", icon: Receipt, group: "business", roles: ["owner", "admin"] },
  { id: "discounts", label: "Discounts", icon: Ticket, group: "business", roles: ["owner", "admin"] },
  { id: "payment-settings", label: "Payment Settings", icon: CreditCard, group: "business", roles: ["owner"] },
  { id: "analytics", label: "Website Analytics", icon: BarChart3, group: "business", roles: ["owner"] },
  { id: "auto-emails", label: "Auto Emails", icon: Mail, group: "business", roles: ["owner", "admin"] },

  { id: "files", label: "Files", icon: FolderOpen, group: "workspace", roles: ["owner", "admin", "manager", "employee"] },
  { id: "it-tickets", label: "IT Tickets", icon: Wrench, group: "workspace", roles: ["owner", "admin", "manager", "employee"] },
  { id: "how-to", label: "How To", icon: HelpCircle, group: "workspace", roles: ["owner", "admin", "manager", "employee"] },

  { id: "security-questions", label: "Security Questions", icon: ShieldCheck, group: "account", roles: ["owner", "admin", "manager", "employee"] },
  { id: "change-password", label: "Change Password", icon: Lock, group: "account", roles: ["owner", "admin", "manager", "employee"] },
] as const;

const tabGroups = [
  { id: "today", label: "Today" },
  { id: "classes", label: "Classes & Schedule" },
  { id: "students", label: "Students & Registrations" },
  { id: "team", label: "Team" },
  { id: "business", label: "Business" },
  { id: "workspace", label: "Workspace" },
  { id: "account", label: "My Account" },
] as const;

type TabId = typeof tabs[number]["id"];

const roleLabels: Record<string, { label: string; icon: typeof Shield }> = {
  owner: { label: "Owner", icon: Crown },
  admin: { label: "Admin", icon: Shield },
  manager: { label: "Manager", icon: UserCog },
  employee: { label: "Instructor", icon: Eye },
};

const EmployeeDashboard = () => {
  const { user, isAdmin, userRole, effectiveRole, viewAsRole, setViewAsRole, loading, mustChangePassword, signOut } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabId) || "overview";
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [feedbackDismissedFor, setFeedbackDismissedFor] = useState<string | null>(null);
  const [feedbackPendingFor, setFeedbackPendingFor] = useState<string | null>(null);
  useEffect(() => {
    setFeedbackPendingFor(user && shouldShowFeedbackNotice(user.user_metadata) ? user.id : null);
    // Read once per account; saving metadata must not expose other pop-ups before navigation completes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  const feedbackOpen = !!user && feedbackPendingFor === user.id && feedbackDismissedFor !== user.id;

  // Sync tab from URL when it changes (deep links / notification nav)
  useEffect(() => {
    const t = searchParams.get("tab") as TabId | null;
    if (t && t !== activeTab && tabs.some((x) => x.id === t)) setActiveTab(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const isMobile = useIsMobile();
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  /** Detect if an element (or its ancestor) is horizontally scrollable. */
  const isInsideHorizontalScroller = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    let el: Element | null = target;
    while (el && el !== document.body) {
      const style = window.getComputedStyle(el as Element);
      const overflowX = style.overflowX;
      if (overflowX === "auto" || overflowX === "scroll") {
        const scrollWidth = (el as Element).scrollWidth;
        const clientWidth = (el as Element).clientWidth;
        if (scrollWidth > clientWidth) return true;
      }
      el = el.parentElement;
    }
    return false;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      // Don't hijack horizontal swipes inside scrollable tables/cards.
      if (isInsideHorizontalScroller(e.target)) {
        touchStartX.current = null;
        touchStartY.current = null;
        return;
      }
      if (isMobile) {
        if (dx > 0 && !mobileNavOpen && touchStartX.current < 30) setMobileNavOpen(true);
        else if (dx < 0 && mobileNavOpen) setMobileNavOpen(false);
      } else {
        if (dx < 0 && !sidebarCollapsed) setSidebarCollapsed(true);
        else if (dx > 0 && sidebarCollapsed) setSidebarCollapsed(false);
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };


  useEffect(() => {
    const handler = () => setActiveTab("rosters");
    window.addEventListener("openRoster", handler);
    return () => window.removeEventListener("openRoster", handler);
  }, []);
      <Seo title="Employee Dashboard — Learn to Ride VC" description="Internal staff dashboard for Learn to Ride VC." path="/employee-dashboard" noindex />

  // Presence: broadcast that this user is actively on the site (only while tab is visible)
  useEffect(() => {
    if (!user) return;
    return trackPresence(user.id);
  }, [user]);



  // Unread message threads count for sidebar badge
  const [unreadMessages, setUnreadMessages] = useState(0);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const recompute = async () => {
      const { data: parts } = await supabase
        .from("message_thread_participants")
        .select("thread_id, last_read_at")
        .eq("user_id", user.id);
      if (!parts || parts.length === 0) { if (!cancelled) setUnreadMessages(0); return; }
      const ids = parts.map((p: any) => p.thread_id);
      const { data: threads } = await supabase
        .from("message_threads")
        .select("id, last_message_at")
        .in("id", ids);
      const readMap = new Map(parts.map((p: any) => [p.thread_id, p.last_read_at]));
      const count = (threads || []).reduce((acc: number, t: any) => {
        const lr = readMap.get(t.id);
        if (t.last_message_at && (!lr || new Date(t.last_message_at) > new Date(lr))) return acc + 1;
        return acc;
      }, 0);
      if (!cancelled) setUnreadMessages(count);
    };
    recompute();
    const channel = supabase
      .channel(`sidebar-unread-messages:${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, recompute)
      .on("postgres_changes", { event: "*", schema: "public", table: "message_thread_participants", filter: `user_id=eq.${user.id}` }, recompute)
      .on("postgres_changes", { event: "*", schema: "public", table: "message_threads" }, recompute)
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [user, activeTab]);

  // Open IT tickets count for sidebar badge
  const [openTickets, setOpenTickets] = useState(0);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const isStaff = effectiveRole === "owner" || effectiveRole === "admin" || effectiveRole === "manager";
    const recompute = async () => {
      let q = supabase.from("it_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress"]);
      if (!isStaff) q = q.eq("user_id", user.id);
      const { count } = await q;
      if (!cancelled) setOpenTickets(count || 0);
    };
    recompute();
    const channel = supabase
      .channel(`sidebar-open-tickets:${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "it_tickets" }, recompute)
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [user, effectiveRole, activeTab]);

  // Pending extra-hours requests count (owner only)
  const [pendingExtraHours, setPendingExtraHours] = useState(0);
  useEffect(() => {
    if (!user || effectiveRole !== "owner") { setPendingExtraHours(0); return; }
    let cancelled = false;
    const recompute = async () => {
      const { count } = await supabase
        .from("extra_hours_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (!cancelled) setPendingExtraHours(count || 0);
    };
    recompute();
    const channel = supabase
      .channel("sidebar-pending-extra-hours")
      .on("postgres_changes", { event: "*", schema: "public", table: "extra_hours_requests" }, recompute)
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [user, effectiveRole, activeTab]);

  // Open sub coverage requests count (sidebar badge)
  const [openSubRequests, setOpenSubRequests] = useState(0);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const recompute = async () => {
      const { count } = await supabase
        .from("sub_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "open");
      if (!cancelled) setOpenSubRequests(count || 0);
    };
    recompute();
    const channel = supabase
      .channel("sidebar-open-sub-requests")
      .on("postgres_changes", { event: "*", schema: "public", table: "sub_requests" }, recompute)
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [user, activeTab]);



  // Fetch the logged-in employee's name for the welcome header
  const [employeeName, setEmployeeName] = useState("");
  useEffect(() => {
    if (!user) return;
    const loadName = async () => {
      const { data } = await supabase
        .from("employees")
        .select("full_name")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data?.full_name) {
        setEmployeeName(data.full_name);
      }
    };
    loadName();
  }, [user]);

  // Portal tour: auto-open first time per user, and expose "Take tour" button
  const [tourOpen, setTourOpen] = useState(false);
  useEffect(() => {
    if (!user) return;
    try {
      const seen = localStorage.getItem(`dashboardTourSeen:${user.id}`);
      if (!seen) setTourOpen(true);
    } catch {}
    // Account metadata changes should not restart the first-login tour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Larry's personal greeting: once per day, remind him to rotate his phone and have a great day
  const [larryPopupOpen, setLarryPopupOpen] = useState(false);
  useEffect(() => {
    if (!user) return;
    const email = user.email?.toLowerCase() || "";
    const forceTest = searchParams.get("larry-popup") === "1";
    if (email !== "larry@learntoridevc.com" && !forceTest) return;
    try {
      if (forceTest) {
        setLarryPopupOpen(true);
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      const dismissed = localStorage.getItem(`larryGreetingDismissed:${today}`);
      if (!dismissed) setLarryPopupOpen(true);
    } catch {}
  }, [user, searchParams]);
  const dismissLarryPopup = () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      localStorage.setItem(`larryGreetingDismissed:${today}`, "true");
    } catch {}
    setLarryPopupOpen(false);
  };

  // If owner switches to a view that hides the active tab, send them back to overview
  useEffect(() => {
    const stillVisible = tabs.find(t => t.id === activeTab)?.roles.includes(effectiveRole as any);
    if (!stillVisible) setActiveTab("overview");
  }, [effectiveRole, activeTab]);

  // Per-user custom tab ordering (persisted in localStorage) — declared before any early returns
  const orderKey = user ? `dashboardTabOrder:${user.id}` : "";
  const [tabOrder, setTabOrder] = useState<string[]>([]);
  const [navSearch, setNavSearch] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [reorderMode, setReorderMode] = useState(false);
  const dragId = useRef<string | null>(null);

  useEffect(() => {
    if (!orderKey) return;
    try {
      const saved = localStorage.getItem(orderKey);
      if (saved) setTabOrder(JSON.parse(saved));
    } catch {}
  }, [orderKey]);

  if (!loading && user && mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/employee-login" replace />;
  }

  const baseVisibleTabs = tabs.filter(t => t.roles.includes(effectiveRole as any));


  const persistOrder = (order: string[]) => {
    setTabOrder(order);
    try { if (orderKey) localStorage.setItem(orderKey, JSON.stringify(order)); } catch {}
  };

  const orderedTabs = (() => {
    if (!tabOrder.length) return baseVisibleTabs;
    const map = new Map(baseVisibleTabs.map(t => [t.id, t] as const));
    const ordered = tabOrder.map(id => map.get(id as any)).filter(Boolean) as typeof baseVisibleTabs;
    const rest = baseVisibleTabs.filter(t => !tabOrder.includes(t.id));
    return [...ordered, ...rest];
  })();

  const q = navSearch.trim().toLowerCase();
  const visibleTabs = q ? orderedTabs.filter(t => t.label.toLowerCase().includes(q)) : orderedTabs;
  const useFlatNav = reorderMode || !!q;

  const handleDragStart = (id: string) => { dragId.current = id; };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); };
  const handleDrop = (targetId: string) => {
    const src = dragId.current;
    dragId.current = null;
    if (!src || src === targetId) return;
    const ids = visibleTabs.map(t => t.id as string);
    const from = ids.indexOf(src);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    persistOrder(ids);
  };
  const resetOrder = () => {
    try { if (orderKey) localStorage.removeItem(orderKey); } catch {}
    setTabOrder([]);
  };
  const roleInfo = roleLabels[effectiveRole] || roleLabels.employee;
  const RoleIcon = roleInfo.icon;
  const isOwner = userRole === "owner";
  const isImpersonating = isOwner && !!viewAsRole && viewAsRole !== "owner";

  const handleTabSelect = (id: TabId) => {
    setActiveTab(id);
    setMobileNavOpen(false);
    const next = new URLSearchParams(searchParams);
    if (id === "overview") next.delete("tab"); else next.set("tab", id);
    setSearchParams(next, { replace: true });
  };

  const badgeFor = (id: string) =>
    id === "messages" ? unreadMessages
    : id === "it-tickets" ? openTickets
    : id === "work-log" ? pendingExtraHours
    : id === "sub-coverage" ? openSubRequests
    : 0;

  const renderTabButton = (tab: typeof tabs[number], collapsed: boolean) => {
    const count = badgeFor(tab.id);
    return (
      <button
        key={tab.id}
        data-tour-target={tab.id}
        draggable={reorderMode}
        onDragStart={() => handleDragStart(tab.id)}
        onDragOver={handleDragOver}
        onDrop={() => handleDrop(tab.id)}
        onClick={() => { if (!reorderMode) handleTabSelect(tab.id); }}
        className={`relative w-full flex items-center gap-3 rounded-lg text-sm font-medium transition-colors ${
          collapsed ? "justify-center px-2 py-3" : "px-4 py-2.5"
        } ${
          activeTab === tab.id
            ? "bg-accent/10 text-accent"
            : "text-muted-foreground hover:text-foreground hover:bg-secondary"
        } ${reorderMode ? "cursor-grab active:cursor-grabbing ring-1 ring-dashed ring-border" : ""}`}
        title={collapsed ? tab.label : undefined}
      >
        <tab.icon className="w-5 h-5 flex-shrink-0" />
        {!collapsed && <span className="flex-1 text-left">{tab.label}</span>}
        {count > 0 && (
          collapsed ? (
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-accent" />
          ) : (
            <span className="ml-auto min-w-[1.25rem] h-5 px-1.5 rounded-full bg-accent text-accent-foreground text-[11px] font-semibold flex items-center justify-center">
              {count > 99 ? "99+" : count}
            </span>
          )
        )}
      </button>
    );
  };


  const sidebarInner = (collapsed: boolean) => (
    <>
      {/* Header */}
      <div className={`border-b border-border flex items-start gap-2 ${collapsed ? "p-3 justify-center" : "p-6"}`}>
        {!collapsed && (
          <div className="flex-1 min-w-0">
            <Link to="/" className="text-accent font-bold text-lg">
              Learn to Ride VC
            </Link>
            <p className="text-xs text-muted-foreground mt-1">Employee Portal</p>
            <div className="flex gap-2 mt-3">
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground hover:text-foreground p-0 h-auto"
                onClick={() => handleTabSelect("overview")}
              >
                <LayoutDashboard className="w-3 h-3 mr-1" /> Dashboard
              </Button>
              <span className="text-muted-foreground/30">|</span>
              <Link to="/" className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                <ArrowLeft className="w-3 h-3" /> Website
              </Link>
            </div>
          </div>
        )}
        {!isMobile && (
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1.5 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        )}
      </div>


      {/* Nav items */}
      <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
        {!collapsed && (
          <div className="px-2 pb-2 space-y-2">
            <input
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Search…"
              className="w-full h-8 rounded-md bg-secondary/60 border border-border px-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
            />
            <div className="flex items-center justify-between">
              <button
                onClick={() => setReorderMode(v => !v)}
                className={`text-[11px] font-medium px-2 py-1 rounded ${reorderMode ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary"}`}
                title="Drag tabs to reorder"
              >
                {reorderMode ? "Done" : "Reorder"}
              </button>
              {reorderMode && (
                <button
                  onClick={resetOrder}
                  className="text-[11px] text-muted-foreground hover:text-foreground px-2 py-1 rounded hover:bg-secondary"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        )}
        {useFlatNav
          ? visibleTabs.map((tab) => renderTabButton(tab, collapsed))
          : tabGroups.map((group) => {
              const items = visibleTabs.filter((t) => t.group === group.id);
              if (!items.length) return null;
              const isOpen = collapsed || openGroups[group.id] !== false || items.some((i) => i.id === activeTab);
              return (
                <div key={group.id} className="pb-1">
                  {!collapsed && (
                    <button
                      onClick={() => setOpenGroups((prev) => ({ ...prev, [group.id]: !(prev[group.id] !== false) }))}
                      className="w-full flex items-center justify-between px-4 py-1.5 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/70 hover:text-foreground"
                    >
                      <span>{group.label}</span>
                      <ChevronRight className={`w-3 h-3 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                    </button>
                  )}
                  {collapsed && <div className="my-2 mx-3 border-t border-border" />}
                  {isOpen && <div className="space-y-1">{items.map((tab) => renderTabButton(tab, collapsed))}</div>}
                </div>
              );
            })}
      </nav>

      {/* Collapse toggle (desktop only) */}
      {!isMobile && (
        <div className="flex justify-center py-2">
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-2 rounded-full hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>
      )}

      {/* Footer */}
      <div className={`border-t border-border space-y-3 ${collapsed ? "p-2" : "p-4"}`}>
        {isOwner && !collapsed && (
          <div>
            <label className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium flex items-center gap-1 mb-1.5">
              <Eye className="w-3 h-3" /> View as
            </label>
            <Select
              value={viewAsRole ?? "owner"}
              onValueChange={(v) => setViewAsRole(v === "owner" ? null : (v as any))}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="owner">Owner (default)</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="employee">Instructor</SelectItem>
              </SelectContent>
            </Select>
            {isImpersonating && (
              <button
                type="button"
                onClick={() => setViewAsRole(null)}
                className="mt-1.5 w-full text-[10px] text-accent hover:text-accent/80 flex items-center justify-center gap-1"
              >
                <EyeOff className="w-3 h-3" /> Exit preview, return to Owner
              </button>
            )}
          </div>
        )}
        {!collapsed && (
          <>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1 text-xs font-medium bg-accent/10 text-accent px-2 py-1 rounded-full">
                <RoleIcon className="w-3 h-3" />
                {roleInfo.label}
                {isImpersonating && <span className="text-[10px] opacity-70">(preview)</span>}
              </span>
            </div>
            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
          </>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={signOut}
          className={`${collapsed ? "w-full px-1" : "w-full"}`}
          title="Sign Out"
        >
          <LogOut className="w-4 h-4" />
          {!collapsed && <span className="ml-2">Sign Out</span>}
        </Button>
      </div>
    </>
  );

  return (
    <div
      className="min-h-screen bg-background flex"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Desktop sidebar */}
      {!isMobile && (
        <aside
          className={`bg-card border-r border-border flex flex-col min-h-screen transition-all duration-300 ${
            sidebarCollapsed ? "w-16" : "w-64"
          }`}
        >
          {sidebarInner(sidebarCollapsed)}
        </aside>
      )}

      {/* Mobile slide-in nav */}
      {isMobile && (
        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent side="left" className="p-0 w-72 flex flex-col">
            {sidebarInner(false)}
          </SheetContent>
        </Sheet>
      )}

      {/* Mobile swipe hint */}
      {isMobile && (
        <button
          onClick={() => setMobileNavOpen(true)}
          className="fixed left-0 top-1/2 -translate-y-1/2 z-20 flex items-center py-2 pl-1 pr-1.5 bg-card/70 backdrop-blur-sm border border-border border-l-0 rounded-r-lg shadow-sm active:bg-card"
          aria-label="Open menu"
        >
          <ChevronRight className="w-4 h-4 text-muted-foreground/70" />
        </button>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        {/* Mobile sticky top bar */}
        {isMobile && (
          <div className="sticky top-0 z-30 bg-card/95 backdrop-blur border-b border-border flex items-center justify-between px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="flex items-center gap-2 min-w-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </Button>
              <span className="text-accent font-bold text-base truncate">Learn to Ride VC</span>
            </div>
            <NotificationBell onNavigate={(t) => setActiveTab(t as typeof activeTab)} />
          </div>
        )}

        {isOwner && (
          <div className={`flex items-center gap-2 flex-wrap border-b border-border bg-card/60 ${isMobile ? "px-3 py-2" : "px-8 py-3"}`}>
            <Eye className="w-4 h-4 text-accent" />
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">View as</span>
            <Select
              value={viewAsRole ?? "owner"}
              onValueChange={(v) => setViewAsRole(v === "owner" ? null : (v as any))}
            >
              <SelectTrigger className="h-8 w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="owner">Owner (default)</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="employee">Instructor</SelectItem>
              </SelectContent>
            </Select>
            {isImpersonating && (
              <button
                type="button"
                onClick={() => setViewAsRole(null)}
                className="text-xs text-accent hover:text-accent/80 flex items-center gap-1"
              >
                <EyeOff className="w-3 h-3" /> Exit preview
              </button>
            )}
          </div>
        )}
        <div className={isMobile ? "p-4" : "p-8"}>

          {!isMobile && (
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  Welcome, {employeeName || user?.email || "Rider"}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">We Train with Purpose. We Lead with Safety.</p>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => setTourOpen(true)}>
                  <Sparkles className="w-4 h-4 mr-2" /> Take the portal tour
                </Button>
              </div>
              <NotificationBell onNavigate={(t) => setActiveTab(t as typeof activeTab)} />
            </div>
          )}
          {isMobile && (
            <div className="mb-5">
              <h1 className="text-xl font-bold tracking-tight">
                Welcome, {employeeName || user?.email || "Rider"}
              </h1>
              <p className="text-sm text-muted-foreground mt-1">We Train with Purpose. We Lead with Safety.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setTourOpen(true)}>
                <Sparkles className="w-4 h-4 mr-2" /> Take the portal tour
              </Button>
            </div>
          )}
          <DashboardTour
            role={effectiveRole as any}
            userId={user.id}
            open={tourOpen && !feedbackOpen}
            onOpenChange={setTourOpen}
            onNavigateTab={(t) => handleTabSelect(t as TabId)}
          />

          <FeedbackNotice
            open={feedbackOpen}
            onComplete={(destination) => {
              setFeedbackDismissedFor(user.id);
              setTourOpen(false);
              handleTabSelect(destination);
            }}
          />

          {/* Larry's personalized greeting popup */}
          <Dialog open={larryPopupOpen && !feedbackOpen} onOpenChange={setLarryPopupOpen}>
            <DialogContent className="sm:max-w-md" onInteractOutside={dismissLarryPopup}>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-accent" />
                  Hey Larry!
                </DialogTitle>
                <DialogDescription className="text-base text-foreground/90 pt-2 space-y-2">
                  <p>
                    For the best view of the dashboard, try rotating your phone to landscape.
                  </p>
                  <p className="text-lg font-medium text-accent">
                    Have a duck awesome day! 🦆
                  </p>
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 flex justify-end">
                <Button onClick={dismissLarryPopup} className="w-full sm:w-auto">
                  Quack on! 🦆
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          {(effectiveRole === "owner" || effectiveRole === "admin") && (
            <MissingSeatLimitAlert defaultExpanded={activeTab === "overview" || activeTab === "schedule"} />
          )}
          {activeTab === "overview" && <AdminOverview />}
          {activeTab === "schedule" && <AdminSchedule />}
          {activeTab === "full-schedule" && <ComprehensiveSchedule />}
          {activeTab === "my-schedule" && <ViewerSchedule />}
          {activeTab === "employees" && <AdminEmployees />}
          {activeTab === "bookings" && <AdminBookings />}
          {activeTab === "referrals" && <AdminReferralSources />}
          {activeTab === "earnings" && <EarningsAnalytics />}
          {activeTab === "payment-settings" && <PaymentSettings />}
          {activeTab === "discounts" && <AdminDiscounts />}
          {activeTab === "other-payments" && <OtherPayments />}
          {activeTab === "rosters" && <ClassRosters />}
          {activeTab === "files" && <AdminFiles />}
          {activeTab === "it-tickets" && <ITTickets />}
          {activeTab === "certifications" && <InstructorCertifications />}
          {activeTab === "messages" && <MessagingCenter />}
          {activeTab === "work-log" && <WorkLog />}
          {activeTab === "sub-coverage" && <SubCoverage />}
          {activeTab === "schedule-reporting" && <ScheduleReporting />}
          {activeTab === "signed-waivers" && <SignedWaivers />}
          {activeTab === "registration-issues" && <RegistrationIssues />}
          
          {activeTab === "auto-emails" && <AutoEmails />}
          {activeTab === "analytics" && <WebsiteAnalytics />}
          {activeTab === "roles" && <RolePermissions />}
          {activeTab === "security-questions" && <SecurityQuestionsSetup />}
          {activeTab === "change-password" && <ChangePasswordInline />}
          {activeTab === "how-to" && <HowToGuide />}
        </div>
      </main>
    </div>
  );
};

export default EmployeeDashboard;
