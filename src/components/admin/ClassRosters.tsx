import { assertAutoEmailSent } from "@/lib/autoEmail";
import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Printer, Users, CalendarDays, MapPin, UserCheck, Pencil, Check, X, Plus, Trash2, History, ArrowLeft, Search, Smile, Frown, ClipboardList, RotateCcw, AlertCircle, Clock, FileCheck, FileText, UserX, UserMinus, Undo2, ShieldCheck, ShieldAlert, Archive, CreditCard, Eye } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { roleLabelMap } from "@/components/admin/InstructorAssignment";
import { WaiverStatusEditor } from "@/components/admin/WaiverStatusEditor";

import type { Tables } from "@/integrations/supabase/types";
import { formatPSTDate } from "@/lib/formatDate";
import { isClassPast, formatClassDates, classEndDate, isRegistrationClosed } from "@/lib/classDates";
import { sendRetestScheduledEmail } from "@/lib/retestEmail";
import { isActiveRosterBooking } from "@/lib/rosterEligibility";

type Schedule = Tables<"schedules">;
type Booking = Tables<"bookings"> & {
  result?: "pass" | "fail" | "self_drop" | null;
  retest_type?: "skill" | "knowledge" | "both" | "none" | null;
  dl389_completed?: boolean;
  dl389_completed_at?: string | null;
  dl389_completed_by?: string | null;
  dropped?: boolean;
  dropped_reason?: string | null;
  dropped_at?: string | null;
  dropped_by?: string | null;
  archived?: boolean;
  archive_reason?: string | null;
  archived_at?: string | null;
  archived_by?: string | null;
};

type ViewMode = "active" | "evaluation_pending" | "dl389" | "past" | "pending_retests" | "archived";

const RETEST_WINDOW_DAYS = 60;

const courseLabels: Record<string, string> = {
  basic: "Motorcyclist Training Course",
  intermediate: "Intermediate Course",
  advanced: "Advanced Riding Clinic",
};

const locationLabels: Record<string, string> = {
  "high-desert-hesperia": "High Desert — Hesperia",
  "high-desert-wrightwood": "High Desert — Wrightwood",
  "ventura-county": "Ventura County — Somis",
};

const PART_OPTIONS = [
  { value: "c1", label: "C1 — Classroom 1" },
  { value: "r1", label: "R1 — Range 1" },
  { value: "c2", label: "C2 — Classroom 2" },
  { value: "r2", label: "R2 — Range 2" },
];

const partLabel = (p: string | null | undefined) => {
  if (!p) return "Full class";
  if (p === "full") return "Full class (all parts)";
  if (p.includes(",")) {
    return p.split(",").map(v => PART_OPTIONS.find(o => o.value === v)?.label ?? v.toUpperCase()).join(", ");
  }
  return PART_OPTIONS.find(o => o.value === p)?.label ?? p.toUpperCase();
};

interface FullAssignment {
  schedule_id: string;
  employee_id: string;
  assignment_role: string;
}

// Only MTC (basic) and 1-Day Premier Course students are issued a DL389.
// Everyone else goes straight to the past roster once evaluated.
const issuesDl389 = (b: { course?: string | null; rider_track?: string | null }) =>
  b?.course === "basic" || b?.rider_track === "1dpc";

const daysBetween = (from: Date, to: Date) => {
  const ms = to.getTime() - from.getTime();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
};


const ClassRosters = () => {
  const { user, effectiveRole, userRole } = useAuth();
  // Evaluation controls follow the real role so "view as" doesn't hide Pass/Fail from owners/admins
  const canManageEvaluations = effectiveRole === "owner" || effectiveRole === "admin";
  const [view, setView] = useState<ViewMode>("active");
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState("");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [waiverIds, setWaiverIds] = useState<Set<string>>(new Set());
  const [waiverEmails, setWaiverEmails] = useState<Set<string>>(new Set());
  const [regFormEmails, setRegFormEmails] = useState<Set<string>>(new Set());
  const [modelReleaseByEmail, setModelReleaseByEmail] = useState<Map<string, "signed" | "declined">>(new Map());
  const [pendingGuardianForms, setPendingGuardianForms] = useState<Set<string>>(new Set());
  const [waiverEditFor, setWaiverEditFor] = useState<Booking | null>(null);
  const [savingWaiverStatus, setSavingWaiverStatus] = useState(false);
  const [editStudentFor, setEditStudentFor] = useState<Booking | null>(null);
  const [detailStudent, setDetailStudent] = useState<Booking | null>(null);
  const [editStudentForm, setEditStudentForm] = useState({ first_name: "", last_name: "", preferred_name: "", email: "", phone: "", license_number: "", issuing_state: "", date_of_birth: "" });
  const [savingStudent, setSavingStudent] = useState(false);
  const canEditStudents = effectiveRole === "owner" || effectiveRole === "admin";

  const handleDeleteManual = async (b: Booking) => {
    if (!(b as any).manually_added) return;
    if (!confirm(`Delete ${b.first_name} ${b.last_name} from this roster? This cannot be undone.`)) return;
    const { error } = await supabase.from("bookings").delete().eq("id", b.id);
    if (error) { toast.error("Failed to delete: " + error.message); return; }
    setBookings(prev => prev.filter(x => x.id !== b.id));
    toast.success("Student removed");
  };


  const openEditStudent = (b: Booking) => {
    setEditStudentForm({
      first_name: b.first_name || "",
      last_name: b.last_name || "",
      preferred_name: (b as any).preferred_name || "",
      email: b.email || "",
      phone: b.phone || "",
      license_number: b.license_number || "",
      issuing_state: (b as any).issuing_state || "",
      date_of_birth: b.date_of_birth || "",
    });
    setEditStudentFor(b);
  };

  const handleSaveStudentEdit = async () => {
    if (!editStudentFor) return;
    if (!editStudentForm.first_name.trim() || !editStudentForm.last_name.trim()) {
      toast.error("First and last name are required");
      return;
    }
    setSavingStudent(true);
    const updates: any = {
      first_name: editStudentForm.first_name.trim(),
      last_name: editStudentForm.last_name.trim(),
      preferred_name: editStudentForm.preferred_name.trim() || null,
      email: editStudentForm.email.trim() || null,
      phone: editStudentForm.phone.trim() || null,
      license_number: editStudentForm.license_number.trim() || null,
      issuing_state: editStudentForm.issuing_state.trim() || null,
      date_of_birth: editStudentForm.date_of_birth || null,
    };
    const { error } = await supabase.from("bookings").update(updates).eq("id", editStudentFor.id);
    setSavingStudent(false);
    if (error) { toast.error("Could not save: " + error.message); return; }
    setBookings(prev => prev.map(b => b.id === editStudentFor.id ? { ...b, ...updates } as Booking : b));
    toast.success("Student info updated");
    setEditStudentFor(null);
  };

  const [loading, setLoading] = useState(false);
  const [locationFilter, setLocationFilter] = useState("");
  const [instructorFilter, setInstructorFilter] = useState("");
  const [myAssignedScheduleIds, setMyAssignedScheduleIds] = useState<Set<string>>(new Set());
  const [employees, setEmployees] = useState<{ id: string; full_name: string; user_id: string | null; instructor_number: string | null }[]>([]);
  const [allAssignments, setAllAssignments] = useState<FullAssignment[]>([]);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [showRetestDialog, setShowRetestDialog] = useState(false);
  const [retestForm, setRetestForm] = useState({ first_name: "", last_name: "", phone: "", license_number: "", date_of_birth: "", comment: "" });
  const [addingRetest, setAddingRetest] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Booking[]>([]);
  const [searching, setSearching] = useState(false);
  const [enrollmentCounts, setEnrollmentCounts] = useState<Record<string, number>>({});
  const [retestCounts, setRetestCounts] = useState<Record<string, number>>({});
  const [evalPendingCounts, setEvalPendingCounts] = useState<Record<string, number>>({});
  const [pastSchedules, setPastSchedules] = useState<Schedule[]>([]);
  const [pendingRetests, setPendingRetests] = useState<Booking[]>([]);
  const [evalPendingSchedules, setEvalPendingSchedules] = useState<Schedule[]>([]);
  // Students from cancelled classes who were marked Resolved and still need evaluation.
  const [cancelledEvalBookings, setCancelledEvalBookings] = useState<Booking[]>([]);
  const [dl389Schedules, setDl389Schedules] = useState<Schedule[]>([]);
  const [dl389PendingCounts, setDl389PendingCounts] = useState<Record<string, number>>({});
  // Fail-result dialog state
  const [failDialogBookingId, setFailDialogBookingId] = useState<string | null>(null);
  const [failCanReturn, setFailCanReturn] = useState<"yes" | "no" | null>(null);
  const [failRetestType, setFailRetestType] = useState<"skill" | "knowledge" | "both">("skill");
  const [failComment, setFailComment] = useState("");
  const [savingFail, setSavingFail] = useState(false);
  // Schedule-retest dialog state
  const [scheduleRetestFor, setScheduleRetestFor] = useState<Booking | null>(null);
  const [retestTargetScheduleId, setRetestTargetScheduleId] = useState<string>("");
  const [schedulingRetest, setSchedulingRetest] = useState(false);
  // Reschedule (not retest) dialog state
  const [rescheduleFor, setRescheduleFor] = useState<Booking | null>(null);
  const [rescheduleTargetScheduleId, setRescheduleTargetScheduleId] = useState<string>("");
  const [rescheduleScope, setRescheduleScope] = useState<"full" | "partial">("full");
  const [reschedulePortions, setReschedulePortions] = useState<{ c1: boolean; r1: boolean; c2: boolean; r2: boolean }>({ c1: false, r1: false, c2: false, r2: false });
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleReason, setRescheduleReason] = useState("");
  // Every class move needs its own reason — start blank each time the dialog opens.
  useEffect(() => { setRescheduleReason(""); }, [rescheduleFor?.id]);
  const [closedConfirm, setClosedConfirm] = useState<{ label: string; resolve: (ok: boolean) => void } | null>(null);
  // Classes close once registration closes / class starts. Staff may still place
  // reschedules and retests into them, but must confirm first.
  const confirmClosedClass = (sched: { date: string; location_label: string } | null | undefined): Promise<boolean> => {
    if (!sched || !isRegistrationClosed(sched.date)) return Promise.resolve(true);
    return new Promise(resolve => setClosedConfirm({ label: `${formatPSTDate(sched.date)} · ${sched.location_label}`, resolve }));
  };
  // Fail notes / change-to-cannot-return dialog state
  const [failNotesFor, setFailNotesFor] = useState<Booking | null>(null);
  const [failNotesText, setFailNotesText] = useState("");
  const [savingFailNotes, setSavingFailNotes] = useState(false);
  const [confirmCannotReturn, setConfirmCannotReturn] = useState(false);
  // Per-schedule retest counts: { [schedule_id]: { skill: n, knowledge: n } }
  const [retestCountsByClass, setRetestCountsByClass] = useState<Record<string, { skill: number; knowledge: number }>>({});
  // DL389 view: list of passed students that still need their DL389 created
  const [dl389Students, setDl389Students] = useState<Booking[]>([]);
  const [dl389StudentSchedules, setDl389StudentSchedules] = useState<Record<string, Schedule>>({});
  const [dl389Detail, setDl389Detail] = useState<Booking | null>(null);
  const [savingDl389, setSavingDl389] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  // No-Show / Drop dialog state
  const [noShowFor, setNoShowFor] = useState<Booking | null>(null);
  const [noShowParts, setNoShowParts] = useState<string[]>([]);
  const [noShowReason, setNoShowReason] = useState("");
  const [savingNoShow, setSavingNoShow] = useState(false);
  const [dropFor, setDropFor] = useState<Booking | null>(null);
  const [dropReason, setDropReason] = useState("");
  const [dropCanReschedule, setDropCanReschedule] = useState<"yes" | "no" | null>(null);
  const [savingDrop, setSavingDrop] = useState(false);

  // Self-drop confirmation dialog state
  const [selfDropFor, setSelfDropFor] = useState<Booking | null>(null);
  const [selfDropNote, setSelfDropNote] = useState("");
  const [savingSelfDrop, setSavingSelfDrop] = useState(false);

  // Retest / reschedule fee payment link dialog state
  const [feeLinkFor, setFeeLinkFor] = useState<Booking | null>(null);
  const [feeAmount, setFeeAmount] = useState("");
  const [feeType, setFeeType] = useState<"reschedule" | "other">("reschedule");
  const [feeNote, setFeeNote] = useState("");
  const [sendingFeeLink, setSendingFeeLink] = useState(false);
  // Latest fee payment request per booking (for the sent / paid indicators)
  type FeeStatus = { status: string; amount_cents: number; created_at: string; paid_at: string | null; fee_type: string };
  const [feeStatuses, setFeeStatuses] = useState<Record<string, FeeStatus>>({});

  const loadFeeStatuses = async (ids: string[]) => {
    if (ids.length === 0) { setFeeStatuses({}); return; }
    const { data } = await (supabase as any)
      .from("fee_payment_requests")
      .select("booking_id, status, amount_cents, created_at, paid_at, fee_type")
      .in("booking_id", ids)
      .order("created_at", { ascending: false });
    const map: Record<string, FeeStatus> = {};
    for (const row of (data ?? []) as (FeeStatus & { booking_id: string })[]) {
      const existing = map[row.booking_id];
      // Prefer a paid request, otherwise keep the most recent one
      if (!existing || (row.status === "paid" && existing.status !== "paid")) {
        map[row.booking_id] = row;
      }
    }
    setFeeStatuses(map);
  };




  // Delete → archive dialog (any student)
  const [deleteFor, setDeleteFor] = useState<Booking | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [savingDelete, setSavingDelete] = useState(false);

  // Reschedule-active flag: distinguishes "move active student" from
  // the retest-list reschedule (which clears retest_type on the source).
  const [rescheduleActive, setRescheduleActive] = useState(false);

  // Archived roster state
  const [archivedBookings, setArchivedBookings] = useState<Booking[]>([]);
  const [loadingArchived, setLoadingArchived] = useState(false);




  // Load schedules + employees + assignments based on view
  useEffect(() => {
    const fetchData = async () => {
      const today = new Date().toISOString().split("T")[0];

      // Honor cross-component request to open a specific roster
      const pending = sessionStorage.getItem("openRosterSchedule");
      let pendingId: string | null = null;
      let pendingDate: string | null = null;
      if (pending) {
        try {
          const parsed = JSON.parse(pending);
          pendingId = parsed.id ?? null;
          pendingDate = parsed.date ?? null;
          if (pendingDate) {
            // Use the class END date so a multi-day class in progress stays active.
            const wantPast = isClassPast(pendingDate, parsed.schedule ?? null, today);
            if (wantPast && canManageEvaluations && view !== "past" && view !== "evaluation_pending") { setView("past"); return; }
            if ((!wantPast || !canManageEvaluations) && view !== "active") { setView("active"); return; }
          }
        } catch { /* ignore */ }
      }

      if (!pendingId) setSelectedScheduleId("");

      const [empRes, assignRes] = await Promise.all([
        supabase.from("employees").select("id, full_name, user_id, instructor_number").eq("is_active", true),
        supabase.from("instructor_assignments").select("schedule_id, employee_id, assignment_role"),
      ]);
      if (empRes.data) setEmployees(empRes.data);
      if (assignRes.data) {
        setAllAssignments(assignRes.data);
        const myEmp = (empRes.data ?? []).find(e => e.user_id === user?.id);
        if (myEmp) {
          const myIds = new Set(assignRes.data.filter(a => a.employee_id === myEmp.id).map(a => a.schedule_id));
          setMyAssignedScheduleIds(myIds);
        }
      }

      // A class stays "active" until the day AFTER its final session, so pull a
      // lookback window and split on the class END date, not the start date.
      const lookback = new Date();
      lookback.setDate(lookback.getDate() - 14);
      const lookbackStr = lookback.toISOString().split("T")[0];

      const [recentRes, olderRes] = await Promise.all([
        supabase.from("schedules").select("*").gte("date", lookbackStr).order("date"),
        supabase.from("schedules").select("*").lt("date", lookbackStr).order("date", { ascending: false }),
      ]);

      const recent = recentRes.data ?? [];
      const stillRunning = recent.filter(s => !isClassPast(s.date, s.schedule, today));
      const finishedRecent = recent.filter(s => isClassPast(s.date, s.schedule, today));

      setSchedules(stillRunning.filter(s => !s.cancelled_at));

      // Past schedules = classes whose last day has passed.
      const pastList = [...finishedRecent, ...(olderRes.data ?? [])]
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      setPastSchedules(pastList);


      // Build enrollment + eval-pending counts for ALL relevant schedules
      const allIds = [
        ...stillRunning.map(s => s.id),
        ...pastList.map(s => s.id),
      ];
      if (allIds.length > 0) {
        const { data: bookingRows } = await (supabase as any)
          .from("bookings")
          .select("schedule_id, result, is_retest, dl389_completed, archived, dropped, pending_payment, course, rider_track")
          .in("schedule_id", allIds);
        const counts: Record<string, number> = {};
        const retestCountsLocal: Record<string, number> = {};
        const evalCounts: Record<string, number> = {};
        const dl389Counts: Record<string, number> = {};
        (bookingRows ?? []).forEach((b: { schedule_id: string | null; result: string | null; is_retest: boolean; dl389_completed: boolean; archived?: boolean | null; dropped?: boolean | null; pending_payment: boolean; course?: string | null; rider_track?: string | null }) => {
          if (!b.schedule_id) return;
          // Use the same attendance rule as the opened roster: unpaid,
          // archived and dropped registrations are not attending students.
          if (!isActiveRosterBooking(b)) return;
          if (b.is_retest) {
            retestCountsLocal[b.schedule_id] = (retestCountsLocal[b.schedule_id] || 0) + 1;
          } else {
            counts[b.schedule_id] = (counts[b.schedule_id] || 0) + 1;
          }
          if (!b.result) {
            evalCounts[b.schedule_id] = (evalCounts[b.schedule_id] || 0) + 1;
          } else if (b.result === "pass" && !b.dl389_completed && issuesDl389(b)) {
            // Only MTC (basic) and 1DPC students receive a DL389 certificate.
            dl389Counts[b.schedule_id] = (dl389Counts[b.schedule_id] || 0) + 1;
          }
        });


        setEnrollmentCounts(counts);
        setRetestCounts(retestCountsLocal);
        setEvalPendingCounts(evalCounts);
        setDl389PendingCounts(dl389Counts);

        // Eval-pending schedules = past schedules with un-evaluated students,
        // EXCLUDING any schedule that has been cancelled (those students live
        // in their own synthetic "Cancelled Classes" bucket below).
        const liveEvalPending = pastList.filter(s =>
          (evalCounts[s.id] || 0) > 0 && !s.cancelled_at
        );

        // Pull bookings tied to ANY cancelled schedule (past or future) where
        // the student was marked resolved (needs_reschedule=false) but still
        // has no result. These deserve their own evaluation slot since the
        // original class is gone.
        const { data: cancelledSchedRows } = await supabase
          .from("schedules")
          .select("id")
          .not("cancelled_at", "is", null);
        const cancelledIds = (cancelledSchedRows ?? []).map(r => r.id);
        let cancelledEvalList: Booking[] = [];
        if (cancelledIds.length > 0) {
          const { data: cBks } = await (supabase as any)
            .from("bookings")
            .select("*")
            .in("schedule_id", cancelledIds)
            .is("result", null)
            .eq("needs_reschedule", false);
          cancelledEvalList = (cBks ?? []) as Booking[];
        }
        setCancelledEvalBookings(cancelledEvalList);

        // Build the final eval-pending list. If we have any cancelled-class
        // students, prepend a synthetic schedule entry so the bucket is
        // clickable from the same list UI.
        const finalEvalList: Schedule[] = [...liveEvalPending];
        if (cancelledEvalList.length > 0) {
          finalEvalList.unshift({
            id: "__cancelled_eval__",
            date: today,
            course: "basic",
            location: "cancelled",
            location_label: "Cancelled Classes — Resolved Students",
            group_name: "Needs Evaluation",
            schedule: "",
            spots_available: 0,
            price: "",
            cancelled_at: null,
            cancelled_by: null,
            cancellation_reason: null,
            created_at: today,
            updated_at: today,
            created_by: null,
          } as unknown as Schedule);
          // Surface the count in the per-card pending badge.
          evalCounts["__cancelled_eval__"] = cancelledEvalList.length;
          setEvalPendingCounts({ ...evalCounts });
        }
        setEvalPendingSchedules(finalEvalList);
        // DL389-pending schedules = past, fully evaluated, but at least one passed student still needs DL389
        setDl389Schedules(pastList.filter(s => (evalCounts[s.id] || 0) === 0 && (dl389Counts[s.id] || 0) > 0 && !s.cancelled_at));
      } else {
        setEnrollmentCounts({});
        setRetestCounts({});
        setEvalPendingCounts({});
        setEvalPendingSchedules([]);
        setCancelledEvalBookings([]);
        setDl389PendingCounts({});
        setDl389Schedules([]);
      }

      // Pending retest/reschedule = failed students eligible to return, plus
      // students who self-dropped (they leave the roster but stay visible here).
      const [{ data: retestRows }, { data: selfDropRows }] = await Promise.all([
        (supabase as any)
          .from("bookings")
          .select("*")
          .eq("result", "fail")
          .in("retest_type", ["skill", "knowledge", "both"]),
        // Every self-dropped student stays visible here, even if the
        // reschedule flag was never set (or was cleared by mistake) — otherwise
        // they vanish from the roster with no way to find them again.
        (supabase as any)
          .from("bookings")
          .select("*")
          .eq("result", "self_drop")
          .eq("archived", false),

      ]);
      const merged = [...((retestRows ?? []) as Booking[]), ...((selfDropRows ?? []) as Booking[])];
      const seen = new Set<string>();
      const deduped = merged.filter(b => (seen.has(b.id) ? false : (seen.add(b.id), true)));
      setPendingRetests(deduped);
      loadFeeStatuses(deduped.map(b => b.id));


      if (pendingId) {
        const inActive = stillRunning.some(s => s.id === pendingId);
        const inPast = pastList.some(s => s.id === pendingId);
        if (inActive || inPast) {
          setSelectedScheduleId(pendingId);
          sessionStorage.removeItem("openRosterSchedule");
        }
      }
    };
    fetchData();
    const interval = setInterval(fetchData, 300000); // refresh every 5 min
    return () => clearInterval(interval);
  }, [user?.id, view]);

  useEffect(() => {
    if (!selectedScheduleId) {
      setBookings([]);
      return;
    }
    // Synthetic bucket: students from cancelled classes who were marked Resolved.
    if (selectedScheduleId === "__cancelled_eval__") {
      setBookings(cancelledEvalBookings);
      return;
    }
    const fetchBookings = async () => {
      setLoading(true);
      const { data } = await supabase
        .from("bookings")
        .select("*")
        .eq("schedule_id", selectedScheduleId)
        .eq("pending_payment", false)
        .order("last_name");
      if (data) setBookings(data as Booking[]);
      // Look up which of these bookings actually have a signed waiver on file
      const waiverIdList = (data ?? [])
        .map((b: any) => b.waiver_id)
        .filter((x: string | null): x is string => !!x);
      if (waiverIdList.length > 0) {
        const { data: w } = await (supabase as any)
          .from("signed_waivers")
          .select("id")
          .in("id", waiverIdList);
        setWaiverIds(new Set((w ?? []).map((row: { id: string }) => row.id)));
      } else {
        setWaiverIds(new Set());
      }
      // Look up registration form + model release + waiver-by-email for these students
      const emails = Array.from(new Set((data ?? []).map((b: any) => (b.email || "").toLowerCase()).filter(Boolean)));
      if (emails.length > 0) {
        const scheduleDate = schedules.find(s => s.id === selectedScheduleId)?.date || null;
        let extrasQuery = (supabase as any)
          .from("signed_waivers")
          .select("signer_email, document_type, schedule_id, schedule_date, is_minor, guardian_signature_drawn")
          .in("document_type", ["cmsp_waiver", "cmsp_registration_form", "cmsp_model_release", "cmsp_model_release_decline"]);

        extrasQuery = scheduleDate
          ? extrasQuery.or(`schedule_id.eq.${selectedScheduleId},schedule_date.eq.${scheduleDate}`)
          : extrasQuery.eq("schedule_id", selectedScheduleId);

        const { data: extras } = await extrasQuery;
        const regSet = new Set<string>();
        const wEmails = new Set<string>();
        const mrMap = new Map<string, "signed" | "declined">();
        const pendingGuardian = new Set<string>(); // email:doc pairs awaiting in-person guardian sig
        const studentEmails = new Set(emails);
        (extras ?? []).forEach((r: any) => {
          const em = (r.signer_email || "").toLowerCase();
          if (!studentEmails.has(em)) return;
          const matchesClass = r.schedule_id === selectedScheduleId || (scheduleDate && r.schedule_date === scheduleDate);
          if (!matchesClass) return;
          // Minor forms that require a guardian signature aren't complete until the
          // guardian signs (either online or in person via admin toggle).
          const isPending = !!r.is_minor && !r.guardian_signature_drawn;
          if (r.document_type === "cmsp_waiver") {
            if (isPending) pendingGuardian.add(`${em}:waiver`);
            else wEmails.add(em);
          } else if (r.document_type === "cmsp_registration_form") {
            regSet.add(em);
          } else if (r.document_type === "cmsp_model_release") {
            if (isPending) pendingGuardian.add(`${em}:model_release`);
            else mrMap.set(em, "signed");
          } else if (r.document_type === "cmsp_model_release_decline" && !mrMap.has(em)) {
            mrMap.set(em, "declined");
          }
        });
        setWaiverEmails(wEmails);
        setRegFormEmails(regSet);
        setModelReleaseByEmail(mrMap);
        setPendingGuardianForms(pendingGuardian);
      } else {
        setWaiverEmails(new Set());
        setRegFormEmails(new Set());
        setModelReleaseByEmail(new Map());
        setPendingGuardianForms(new Set());
      }
      setLoading(false);
    };
    fetchBookings();
  }, [selectedScheduleId, cancelledEvalBookings, schedules]);

  // When the Schedule Retest dialog opens, fetch retest counts for matching upcoming classes
  useEffect(() => {
    if (!scheduleRetestFor) return;
    const fetchCounts = async () => {
      const todayStr = new Date().toISOString().split("T")[0];
      const failedDate = new Date((scheduleRetestFor.schedule_date || "") + "T00:00:00");
      const deadlineDate = new Date(failedDate);
      deadlineDate.setDate(deadlineDate.getDate() + RETEST_WINDOW_DAYS);
      const deadlineStr = deadlineDate.toISOString().split("T")[0];
      const candidateIds = schedules
        .filter(s => s.course === scheduleRetestFor.course && classEndDate(s.date, s.schedule) >= todayStr && s.date <= deadlineStr)
        .map(s => s.id);
      if (candidateIds.length === 0) {
        setRetestCountsByClass({});
        return;
      }
      const { data } = await (supabase as any)
        .from("bookings")
        .select("schedule_id, roster_comment")
        .in("schedule_id", candidateIds)
        .eq("is_retest", true);
      const counts: Record<string, { skill: number; knowledge: number }> = {};
      (data ?? []).forEach((row: { schedule_id: string | null; roster_comment: string | null }) => {
        if (!row.schedule_id) return;
        if (!counts[row.schedule_id]) counts[row.schedule_id] = { skill: 0, knowledge: 0 };
        const c = (row.roster_comment || "").toLowerCase();
        const hasSkill = c.includes("skill");
        const hasKnowledge = c.includes("knowledge");
        if (hasSkill && hasKnowledge) {
          counts[row.schedule_id].skill += 1;
          counts[row.schedule_id].knowledge += 1;
        } else if (hasKnowledge) {
          counts[row.schedule_id].knowledge += 1;
        } else {
          counts[row.schedule_id].skill += 1; // default: treat unlabeled retests as skill
        }
      });
      setRetestCountsByClass(counts);
    };
    fetchCounts();
  }, [scheduleRetestFor, schedules]);


  // Global student search across all bookings
  useEffect(() => {
    const term = studentSearch.trim();
    if (term.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const handle = setTimeout(async () => {
      const like = `%${term}%`;
      const orFilter = [
        `first_name.ilike.${like}`,
        `last_name.ilike.${like}`,
        `email.ilike.${like}`,
        `phone.ilike.${like}`,
        `license_number.ilike.${like}`,
        `city.ilike.${like}`,
        `state.ilike.${like}`,
        `zip.ilike.${like}`,
        `address.ilike.${like}`,
      ].join(",");
      const { data } = await supabase
        .from("bookings")
        .select("*")
        .or(orFilter)
        .order("schedule_date", { ascending: false })
        .limit(50);
      setSearchResults((data ?? []) as Booking[]);
      setSearching(false);
    }, 250);
    return () => clearTimeout(handle);
  }, [studentSearch]);

  const allKnownSchedules = [...schedules, ...pastSchedules, ...evalPendingSchedules];
  const selectedSchedule = allKnownSchedules.find(s => s.id === selectedScheduleId);
  // IRC students register their own motorcycle — show it on the roster for that course only.
  const showBikeCol = selectedSchedule?.course === "intermediate";

  const nonRetestBookings = bookings.filter(b => !b.is_retest && !b.archived);
  const regularBookings = nonRetestBookings.filter(isActiveRosterBooking);
  const droppedBookings = nonRetestBookings.filter(b => b.dropped);
  const retestBookings = bookings.filter(b => b.is_retest && isActiveRosterBooking(b));
  // Everyone attending the class (regular + retests) for the emergency contact sheet
  const emergencyContactRows = [...regularBookings, ...retestBookings];

  const DUTY_CODES_SET = new Set(["c1", "r1", "c2", "r2"]);
  const DUTY_ORDER = ["c1", "r1", "c2", "r2"];
  const selectedAssignments = (() => {
    const rows = allAssignments.filter(a => a.schedule_id === selectedScheduleId);
    const grouped = new Map<string, { name: string; number: string | null; role: string; duties: string[] }>();
    rows.forEach(a => {
      const emp = employees.find(e => e.id === a.employee_id);
      const name = emp?.full_name ?? "Unknown";
      const number = emp?.instructor_number ?? null;
      let entry = grouped.get(a.employee_id);
      if (!entry) {
        entry = { name, number, role: "instructor_1", duties: [] };
        grouped.set(a.employee_id, entry);
      }
      if (DUTY_CODES_SET.has(a.assignment_role)) entry.duties.push(a.assignment_role);
      else entry.role = a.assignment_role;
    });
    return Array.from(grouped.values()).map(e => {
      const roleLabel = roleLabelMap[e.role] ?? e.role;
      const dutyLabels = DUTY_ORDER.filter(d => e.duties.includes(d)).map(d => (roleLabelMap[d] ?? d).toUpperCase());
      const role = dutyLabels.length > 0 ? `${roleLabel}: ${dutyLabels.join("/")}` : roleLabel;
      const displayName = e.number ? `${e.name} #${e.number}` : e.name;
      return { name: displayName, role };
    });
  })();

  // Pick which schedule list drives the current view.
  // Past Roster shows every class whose date has passed, immediately — the
  // Evaluation Pending and DL389 queues run as separate, parallel workflows.

  const baseSchedules = view === "active"
    ? schedules.filter(s => !s.cancelled_at)
    : view === "past"
      ? pastSchedules
      : view === "evaluation_pending"
        ? evalPendingSchedules
        : [];

  const filteredSchedules = baseSchedules.filter(s => {
    if (locationFilter && locationFilter !== "all" && s.location !== locationFilter) return false;
    if (instructorFilter === "my-classes") {
      return myAssignedScheduleIds.has(s.id);
    }
    if (instructorFilter && instructorFilter !== "all") {
      const empAssignedIds = new Set(allAssignments.filter(a => a.employee_id === instructorFilter).map(a => a.schedule_id));
      return empAssignedIds.has(s.id);
    }
    return true;
  });

  const handleSaveComment = async (bookingId: string) => {
    const { error } = await supabase
      .from("bookings")
      .update({ roster_comment: commentDraft.trim() || null })
      .eq("id", bookingId);
    if (error) {
      toast.error("Failed to save comment");
      return;
    }
    setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, roster_comment: commentDraft.trim() || null } : b));
    setEditingCommentId(null);
    setCommentDraft("");
    toast.success("Comment saved");
  };

  // Re-flag a cancelled-class student so they go back into the
  // "Needs Rescheduling" list (used when a Resolved click was a mistake).
  const handleRestoreToReschedule = async (booking: Booking) => {
    if (!confirm(`Move ${booking.first_name} ${booking.last_name} back to the Needs Rescheduling list?`)) return;
    const { error } = await supabase
      .from("bookings")
      .update({
        needs_reschedule: true,
        rescheduled_at: null,
        rescheduled_by: null,
      })
      .eq("id", booking.id);
    if (error) {
      toast.error("Failed to restore student");
      return;
    }
    setBookings(prev => prev.filter(b => b.id !== booking.id));
    setCancelledEvalBookings(prev => prev.filter(b => b.id !== booking.id));
    toast.success(`${booking.first_name} ${booking.last_name} moved back to Needs Rescheduling.`);
  };

  // Manually mark waivers / registration form / model release as signed in person.
  // Inserts sentinel rows into signed_waivers so the roster badges turn green.
  const handleSaveWaiverStatus = async (
    b: Booking,
    flags: { waiver: boolean; reg_form: boolean; model_release: "signed" | "declined" | "none" }
  ) => {
    const email = (b.email || "").toLowerCase().trim();
    if (!email) { toast.error("Student has no email on file"); return; }
    const sched = schedules.find(s => s.id === selectedScheduleId) || null;
    const sentinel = "(marked signed in person)";
    const baseRow = {
      document_version: "manual-in-person",
      document_text: sentinel,
      document_hash: sentinel,
      signer_first_name: b.first_name || "",
      signer_middle_name: (b as any).middle_name || null,
      signer_last_name: b.last_name || "",
      signer_email: email,
      signer_phone: b.phone || null,
      date_of_birth: b.date_of_birth || null,
      license_number: b.license_number || null,
      license_state: (b as any).issuing_state || null,
      signature_typed: sentinel,
      signature_drawn: sentinel,
      consent_acknowledgments: [{ manual_in_person: true, marked_at: new Date().toISOString() }],
      course: b.course || null,
      location: b.location || null,
      location_label: b.location_label || null,
      schedule_id: b.schedule_id || selectedScheduleId || null,
      schedule_date: b.schedule_date || sched?.date || null,
    };

    const inserts: any[] = [];
    if (flags.waiver && !(waiverEmails.has(email) || ((b as any).waiver_id && waiverIds.has((b as any).waiver_id)))) {
      inserts.push({ ...baseRow, document_type: "cmsp_waiver" });
    }
    if (flags.reg_form && !regFormEmails.has(email)) {
      inserts.push({ ...baseRow, document_type: "cmsp_registration_form" });
    }
    const currentMR = modelReleaseByEmail.get(email);
    if (flags.model_release === "signed" && currentMR !== "signed") {
      inserts.push({ ...baseRow, document_type: "cmsp_model_release" });
    } else if (flags.model_release === "declined" && currentMR !== "declined") {
      inserts.push({ ...baseRow, document_type: "cmsp_model_release_decline" });
    }

    if (inserts.length === 0) { setWaiverEditFor(null); return; }

    setSavingWaiverStatus(true);
    const { error } = await (supabase as any).from("signed_waivers").insert(inserts);
    setSavingWaiverStatus(false);
    if (error) { toast.error("Could not save: " + error.message); return; }

    // Update local sets so badges turn green immediately
    setWaiverEmails(prev => {
      const next = new Set(prev);
      if (flags.waiver) next.add(email);
      return next;
    });
    setRegFormEmails(prev => {
      const next = new Set(prev);
      if (flags.reg_form) next.add(email);
      return next;
    });
    setModelReleaseByEmail(prev => {
      const next = new Map(prev);
      if (flags.model_release === "signed") next.set(email, "signed");
      else if (flags.model_release === "declined") next.set(email, "declined");
      return next;
    });
    toast.success("Waiver status updated");
    setWaiverEditFor(null);
  };


  const handleAddRetest = async () => {
    if (!selectedSchedule || !retestForm.first_name.trim() || !retestForm.last_name.trim() || !retestForm.phone.trim()) {
      toast.error("First name, last name, and phone are required");
      return;
    }
    if (!(await confirmClosedClass(selectedSchedule))) return;
    setAddingRetest(true);
    const { data, error } = await supabase.from("bookings").insert({
      first_name: retestForm.first_name.trim(),
      last_name: retestForm.last_name.trim(),
      phone: retestForm.phone.trim(),
      license_number: retestForm.license_number.trim() || null,
      date_of_birth: retestForm.date_of_birth || null,
      email: "retest@placeholder.com",
      course: selectedSchedule.course,
      location: selectedSchedule.location,
      location_label: selectedSchedule.location_label,
      schedule_id: selectedSchedule.id,
      schedule_date: selectedSchedule.date,
      booking_status: "confirmed",
      payment_status: "paid",
      is_retest: true,
      roster_comment: retestForm.comment.trim() || null,
      manually_added: true,
    } as any).select().single();

    if (error) {
      toast.error("Failed to add retest student");
    } else if (data) {
      setBookings(prev => [...prev, data as Booking]);
      setRetestForm({ first_name: "", last_name: "", phone: "", license_number: "", date_of_birth: "", comment: "" });
      setShowRetestDialog(false);
      toast.success("Retest student added");
    }
    setAddingRetest(false);
  };

  const handleRemoveRetest = async (bookingId: string) => {
    const { error } = await supabase.from("bookings").delete().eq("id", bookingId).eq("is_retest", true);
    if (error) {
      toast.error("Failed to remove retest student");
      return;
    }
    setBookings(prev => prev.filter(b => b.id !== bookingId));
    toast.success("Retest student removed");
  };

  // ===== No-Show: flag student to be rescheduled =====
  const openNoShow = (b: Booking) => {
    setNoShowFor(b);
    setNoShowParts([]);
    setNoShowReason("");
  };

  const submitNoShow = async () => {
    if (!noShowFor) return;
    if (noShowParts.length === 0) {
      toast.error("Pick at least one part the student missed");
      return;
    }
    if (!noShowReason.trim()) {
      toast.error("A reason is required before moving a student to Needs Rescheduling");
      return;
    }
    setSavingNoShow(true);
    const isFull = noShowParts.length === PART_OPTIONS.length;
    const partValue = isFull ? "full" : [...noShowParts].sort().join(",");
    const sched = selectedSchedule;
    const { error } = await (supabase as any)
      .from("bookings")
      .update({
        needs_reschedule: true,
        reschedule_part: partValue,
        reschedule_reason: `No-show: ${noShowReason.trim()}`,
        original_schedule_id: sched?.id ?? noShowFor.schedule_id,
        original_schedule_date: sched?.date ?? noShowFor.schedule_date,
        original_location_label: sched?.location_label ?? noShowFor.location_label,
        original_course: sched?.course ?? noShowFor.course,
      })
      .eq("id", noShowFor.id);
    setSavingNoShow(false);
    if (error) {
      toast.error("Failed to mark as no-show");
      return;
    }
    setBookings(prev => prev.map(b => b.id === noShowFor.id ? { ...b, needs_reschedule: true, reschedule_part: partValue } : b));
    setNoShowFor(null);
    toast.success(`${noShowFor.first_name} ${noShowFor.last_name} flagged as no-show — moved to Needs Rescheduling.`);
  };

  // ===== Drop: remove from class with admin/owner-only reason =====
  const openDrop = (b: Booking) => {
    setDropFor(b);
    setDropReason(b.dropped_reason || "");
    setDropCanReschedule(null);
  };

  const submitDrop = async () => {
    if (!dropFor) return;
    if (!dropReason.trim()) {
      toast.error("A reason is required to drop a student");
      return;
    }
    if (dropCanReschedule === null) {
      toast.error("Please choose whether this student can be rescheduled");
      return;
    }
    setSavingDrop(true);
    const sched = selectedSchedule;
    const canReschedule = dropCanReschedule === "yes";
    const updates: Record<string, unknown> = {
      dropped: true,
      dropped_reason: dropReason.trim(),
      dropped_at: new Date().toISOString(),
      dropped_by: user?.id ?? null,
    };
    if (canReschedule) {
      // Send to Needs Rescheduling list (treated like a full-class reschedule)
      updates.needs_reschedule = true;
      updates.reschedule_part = "full";
      updates.reschedule_reason = `Dropped: ${dropReason.trim()}`;
      updates.original_schedule_id = sched?.id ?? dropFor.schedule_id;
      updates.original_schedule_date = sched?.date ?? dropFor.schedule_date;
      updates.original_location_label = sched?.location_label ?? dropFor.location_label;
      updates.original_course = sched?.course ?? dropFor.course;
    } else {
      updates.needs_reschedule = false;
    }
    const { error } = await (supabase as any)
      .from("bookings")
      .update(updates)
      .eq("id", dropFor.id);
    setSavingDrop(false);
    if (error) {
      toast.error("Failed to drop student");
      return;
    }
    setBookings(prev => prev.map(b => b.id === dropFor.id ? { ...b, ...updates } as Booking : b));
    const name = `${dropFor.first_name} ${dropFor.last_name}`;
    setDropFor(null);
    toast.success(canReschedule
      ? `${name} dropped and moved to Needs Rescheduling.`
      : `${name} dropped — recorded in past roster.`);
  };

  // ===== Self drop: student withdraws themselves =====
  const submitSelfDrop = async () => {
    if (!selfDropFor) return;
    if (!selfDropNote.trim()) {
      toast.error("A reason is required to drop a student");
      return;
    }
    setSavingSelfDrop(true);
    const b = selfDropFor;
    const sched = selectedSchedule;
    const trimmed = selfDropNote.trim();
    const stamp = new Date().toLocaleDateString("en-US", { timeZone: "America/Los_Angeles" });
    const line = `Self drop ${stamp}${trimmed ? `: ${trimmed}` : ""}`;
    const mergedComment = b.roster_comment ? `${b.roster_comment}\n${line}` : line;

    const updates: Record<string, unknown> = {
      result: "self_drop",
      retest_type: null,
      roster_comment: mergedComment,
      dropped: true,
      dropped_reason: trimmed ? `Self drop: ${trimmed}` : "Self drop",
      dropped_at: new Date().toISOString(),
      dropped_by: user?.id ?? null,
      needs_reschedule: true,
      reschedule_part: "full",
      reschedule_reason: trimmed ? `Self drop: ${trimmed}` : "Self drop",
      original_schedule_id: sched?.id ?? b.schedule_id,
      original_schedule_date: sched?.date ?? b.schedule_date,
      original_location_label: sched?.location_label ?? b.location_label,
      original_course: sched?.course ?? b.course,
    };

    const { error } = await (supabase as any).from("bookings").update(updates).eq("id", b.id);
    setSavingSelfDrop(false);
    if (error) {
      toast.error("Failed to record the self drop: " + error.message);
      return;
    }
    setBookings(prev => prev.map(x => x.id === b.id ? { ...x, ...updates } as Booking : x));
    setPendingRetests(prev => (prev.some(x => x.id === b.id) ? prev : [...prev, { ...b, ...updates } as Booking]));
    setSelfDropFor(null);
    setSelfDropNote("");
    toast.success(`${b.first_name} ${b.last_name} self-dropped — moved to Pending Retest/Reschedule.`);
  };

  // ===== Rescheduling fee: email a manually-priced payment link (retests are never charged) =====
  const openFeeLink = (b: Booking) => {
    setFeeLinkFor(b);
    setFeeAmount("");
    setFeeType("reschedule");
    setFeeNote("");
  };

  const sendFeeLink = async () => {
    if (!feeLinkFor) return;
    const dollars = Number(feeAmount.replace(/[^0-9.]/g, ""));
    if (!isFinite(dollars) || dollars <= 0) {
      toast.error("Enter the fee amount in dollars");
      return;
    }
    const amountCents = Math.round(dollars * 100);
    setSendingFeeLink(true);
    try {
      const token = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(/-/g, "");
      const { error: insErr } = await (supabase as any).from("fee_payment_requests").insert({
        booking_id: feeLinkFor.id,
        token,
        fee_type: feeType,
        amount_cents: amountCents,
        note: feeNote.trim() || null,
        created_by: user?.id ?? null,
      });
      if (insErr) throw insErr;

      const payLink = `${window.location.origin}/pay-fee?token=${token}`;
      const amountLabel = (amountCents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
      const feeLabel = feeType === "reschedule" ? "rescheduling fee" : "course fee";
      const guardianEmail = (feeLinkFor.guardian_email || "").trim();
      const { data: emailResult, error } = await supabase.functions.invoke("send-auto-email", {
        body: {
          trigger_event: "fee_payment_link",
          recipientEmail: feeLinkFor.email,
          location: feeLinkFor.location,
          course: feeLinkFor.course,
          additionalRecipients:
            guardianEmail && guardianEmail.toLowerCase() !== feeLinkFor.email.toLowerCase() ? [guardianEmail] : [],
          variables: {
            firstName: feeLinkFor.first_name,
            lastName: feeLinkFor.last_name,
            course: courseLabels[feeLinkFor.course] || feeLinkFor.course,
            locationLabel: feeLinkFor.location_label,
            scheduleDate: feeLinkFor.schedule_date ? ` — ${feeLinkFor.schedule_date}` : "",
            amount: amountLabel,
            feeLabel,
            note: feeNote.trim(),
            payLink,
            email: feeLinkFor.email,
          },
        },
      });
      assertAutoEmailSent(emailResult, error);
      setFeeStatuses(prev => ({
        ...prev,
        [feeLinkFor.id]: {
          status: "pending",
          amount_cents: amountCents,
          created_at: new Date().toISOString(),
          paid_at: null,
          fee_type: feeType,
        },
      }));
      toast.success(`${amountLabel} payment link sent to ${feeLinkFor.email}`);
      setFeeLinkFor(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send the payment link");
    } finally {
      setSendingFeeLink(false);
    }
  };




  const handleUndropStudent = async (b: Booking) => {
    if (!confirm(`Restore ${b.first_name} ${b.last_name} to the active roster?`)) return;
    const { error } = await (supabase as any)
      .from("bookings")
      .update({
        dropped: false,
        dropped_reason: null,
        dropped_at: null,
        dropped_by: null,
      })
      .eq("id", b.id);
    if (error) {
      toast.error("Failed to restore student");
      return;
    }
    setBookings(prev => prev.map(x => x.id === b.id ? { ...x, dropped: false, dropped_reason: null } : x));
    toast.success("Student restored to roster");
  };

  const handlePrint = () => {
    if (!printRef.current) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>Class Roster</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; color: #111; font-size: 11px; }
            h1 { font-size: 18px; margin-bottom: 2px; text-align: center; }
            h2 { font-size: 14px; margin: 0; text-align: center; font-weight: normal; color: #555; }
            .header { margin-bottom: 12px; }
            .instructors { font-size: 11px; margin-bottom: 6px; }
            .instructors span { font-weight: 600; }
            .roster-table { width: 100%; border-collapse: collapse; font-size: 11px; }
            .roster-table thead { display: table-header-group; }
            .roster-table tfoot { display: table-footer-group; }
            .roster-table tr { page-break-inside: avoid; }
            .roster-table th, .roster-table td { border: 1px solid #999; padding: 3px 4px; text-align: left; }
            .roster-table th { background: #e8e8e8; font-weight: 600; font-size: 10px; }
            .roster-table th.class-info-cell { background: #fff; border: none; padding: 6px 0 8px; text-align: center; }
            .roster-table th.class-info-cell .title { font-size: 16px; font-weight: 700; }
            .roster-table th.class-info-cell .sub { font-size: 12px; font-weight: normal; color: #555; margin-top: 2px; }
            .roster-table th.class-info-cell .instructors { font-size: 11px; margin-top: 4px; font-weight: normal; }
            .roster-table th.class-info-cell .count { font-size: 11px; margin-top: 4px; font-weight: 600; }
            .roster-table th.legend-cell { background: #fff; border: none; padding: 0 0 6px; text-align: center; }
            .roster-table th.legend-cell .legend { display: flex; justify-content: center; gap: 16px; font-size: 10px; color: #333; }
            .roster-table th.legend-cell .legend span strong { margin-right: 3px; }
            .roster-table td.center { text-align: center; }
            .roster-table .check-col { width: 20px; text-align: center; padding: 3px 2px; }
            .roster-table .score-col { width: 26px; text-align: center; }
            .roster-table .id-verify-col { width: 30px; text-align: center; padding: 3px 2px; }
            .roster-table .phone-col { white-space: nowrap; }
            .roster-table .comment-col { min-width: 140px; }
            .count { font-size: 11px; margin-bottom: 6px; font-weight: 600; }
            .section-title { font-size: 13px; font-weight: 700; margin: 16px 0 6px; page-break-after: avoid; }
            .office-tracking { margin-top: 16px; font-size: 11px; font-weight: 600; }
            .empty-rows td { height: 22px; }
            @media print { body { padding: 0; } @page { margin: 0.5in; size: landscape; } }
            .emergency-page { margin-top: 14px; page-break-before: auto; break-before: auto; page-break-inside: avoid; }
          </style>
        </head>
        <body>
          ${printRef.current.innerHTML}
        </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 300);
  };

  const emptyRosterRows = (count: number, startNum: number) => {
    const rows = [];
    for (let i = 0; i < count; i++) {
      rows.push(
        <tr key={`empty-${i}`} className="empty-rows">
          <td>{startNum + i}</td>
          <td></td><td></td>
          <td className="center"></td><td className="center"></td><td className="center"></td>
          <td></td><td></td><td className="center"></td><td></td>
          {showBikeCol && <td></td>}
          <td className="center"></td><td className="center"></td><td className="center"></td><td className="center"></td>
          <td></td>
          <td className="center"></td><td className="center"></td>
        </tr>
      );
    }
    return rows;
  };

  const emptyRetestRows = (count: number, startNum: number) => {
    const rows = [];
    for (let i = 0; i < count; i++) {
      rows.push(
        <tr key={`retest-empty-${i}`} className="empty-rows">
          <td>{startNum + i}</td>
          <td></td><td></td><td></td><td></td><td></td><td></td>
          {showBikeCol && <td></td>}
          <td></td><td></td><td></td><td></td><td></td>
        </tr>
      );
    }
    return rows;
  };

  const handleSetResult = async (bookingId: string, next: "pass" | "fail" | "self_drop" | null) => {
    // For 'fail' we open a dialog to capture retest eligibility + optional comment
    if (next === "fail") {
      const b = bookings.find(x => x.id === bookingId);
      setFailDialogBookingId(bookingId);
      setFailCanReturn(null);
      setFailRetestType("skill");
      setFailComment("");
      return;
    }
    if (next === "self_drop") {
      const current = bookings.find(x => x.id === bookingId) || null;
      setSelfDropFor(current);
      setSelfDropNote("");
      return;
    }

    const updates: any = { result: next };
    if (next === null) updates.retest_type = null;
    if (next === "pass") updates.retest_type = null;

    const { error } = await (supabase as any)
      .from("bookings")
      .update(updates)
      .eq("id", bookingId);
    if (error) {
      toast.error("Failed to update result");
      return;
    }
    setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, ...updates } : b));
    toast.success(next === null ? "Result cleared" : "Marked as Pass");
  };


  const closeFailDialog = () => {
    setFailDialogBookingId(null);
    setFailCanReturn(null);
    setFailRetestType("skill");
    setFailComment("");
  };

  const saveFailDecision = async () => {
    if (!failDialogBookingId || !failCanReturn) return;
    setSavingFail(true);
    const current = bookings.find(b => b.id === failDialogBookingId);
    const trimmed = failComment.trim();

    // Append the eval comment to the roster_comment so it travels with the student's record.
    let mergedComment = current?.roster_comment || "";
    if (trimmed) {
      const stamp = new Date().toLocaleDateString("en-US", { timeZone: "America/Los_Angeles" });
      const prefix = failCanReturn === "yes" ? "Eval note" : "Eval note (archived)";
      const line = `${prefix} ${stamp}: ${trimmed}`;
      mergedComment = mergedComment ? `${mergedComment}\n${line}` : line;
    }

    const updates: any = {
      result: "fail",
      retest_type: failCanReturn === "yes" ? failRetestType : "none",
      roster_comment: mergedComment || null,
    };
    // Failed students always stay on the roster — no dropping/removal here.


    const { error } = await supabase
      .from("bookings")
      .update(updates)
      .eq("id", failDialogBookingId);
    setSavingFail(false);
    if (error) {
      toast.error("Failed to update result");
      return;
    }
    setBookings(prev => prev.map(b => b.id === failDialogBookingId ? { ...b, ...updates } : b));
    closeFailDialog();
    toast.success(
      failCanReturn === "yes"
        ? `Marked as Fail — moved to Pending Retest/Reschedule`
        : `Marked as Fail — not eligible to return (stays on the roster)`
    );
  };

  const renderResultCell = (b: Booking) => {
    const result = b.result as "pass" | "fail" | "self_drop" | null | undefined;
    const retest = b.retest_type as string | null | undefined;
    return (
      <td className="p-3">
        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => handleSetResult(b.id, result === "pass" ? null : "pass")}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold border transition-colors ${
              result === "pass"
                ? "bg-green-500/20 text-green-500 border-green-500/40"
                : "text-muted-foreground border-border hover:text-green-500 hover:bg-green-500/10 hover:border-green-500/40"
            }`}
            title={result === "pass" ? "Click to clear" : "Mark as Pass"}
            aria-label="Mark as Pass"
          >
            <Smile className="w-4 h-4" /> Pass
          </button>
          <button
            type="button"
            onClick={() => handleSetResult(b.id, result === "fail" ? null : "fail")}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold border transition-colors ${
              result === "fail"
                ? "bg-destructive/20 text-destructive border-destructive/40"
                : "text-muted-foreground border-border hover:text-destructive hover:bg-destructive/10 hover:border-destructive/40"
            }`}
            title={result === "fail" ? "Click to clear" : "Mark as Fail"}
            aria-label="Mark as Fail"
          >
            <Frown className="w-4 h-4" /> Fail
          </button>
          <button
            type="button"
            onClick={() => handleSetResult(b.id, result === "self_drop" ? null : "self_drop")}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold border transition-colors ${
              result === "self_drop"
                ? "bg-amber-500/20 text-amber-500 border-amber-500/40"
                : "text-muted-foreground border-border hover:text-amber-500 hover:bg-amber-500/10 hover:border-amber-500/40"
            }`}
            title={result === "self_drop" ? "Click to clear" : "Mark as Self Drop"}
            aria-label="Mark as Self Drop"
          >
            <UserMinus className="w-4 h-4" /> Self Drop
          </button>
        </div>

        {result === "self_drop" && (
          <div className="text-[10px] text-center mt-1 text-amber-500">Self dropped — pending reschedule</div>
        )}

        {result === "fail" && retest && (
          <div className="text-[10px] text-center mt-1 text-muted-foreground">
            {retest === "skill" ? "Skill retest"
              : retest === "knowledge" ? "Knowledge retest"
              : retest === "both" ? "Skill & Knowledge retest"
              : "Not eligible"}
          </div>
        )}

      </td>
    );
  };

  const isMinorOnClass = (b: Booking, classDate?: string | null): boolean => {
    const dob = b.date_of_birth;
    const cls = classDate || b.schedule_date;
    if (!dob || !cls) return false;
    const d = new Date(dob + "T00:00:00");
    const c = new Date(cls + "T00:00:00");
    if (isNaN(d.getTime()) || isNaN(c.getTime())) return false;
    let age = c.getFullYear() - d.getFullYear();
    const m = c.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && c.getDate() < d.getDate())) age--;
    return age < 18;
  };

  const stripEvalNotes = (raw: string): string =>
    raw
      .split("\n")
      .filter(line => !/^\s*Eval note\b/i.test(line))
      .join("\n")
      .trim();

  const extractEvalNotes = (raw: string | null | undefined): string =>
    (raw || "")
      .split("\n")
      .filter(line => /^\s*Eval note\b/i.test(line))
      .join("\n")
      .trim();

  const replaceEvalNotes = (raw: string | null | undefined, newNotesText: string): string => {
    const remainder = stripEvalNotes(raw || "");
    const trimmed = newNotesText.trim();
    if (!trimmed) return remainder;
    const stamp = new Date().toLocaleDateString("en-US", { timeZone: "America/Los_Angeles" });
    const line = `Eval note ${stamp}: ${trimmed}`;
    return remainder ? `${remainder}\n${line}` : line;
  };


  const displayComment = (b: Booking, classDate?: string | null): string => {
    const minor = isMinorOnClass(b, classDate);
    const base = stripEvalNotes(b.roster_comment || "");
    if (!minor) return base;
    if (/\bminor\b/i.test(base)) return base;
    return base ? `Minor — ${base}` : "Minor";
  };

  const renderCommentCell = (b: Booking) => (
    <td className="p-3">
      {editingCommentId === b.id ? (
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={commentDraft}
            onChange={e => setCommentDraft(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") handleSaveComment(b.id); if (e.key === "Escape") setEditingCommentId(null); }}
            className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            autoFocus
          />
          <button onClick={() => handleSaveComment(b.id)} className="text-primary hover:text-primary/80">
            <Check className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setEditingCommentId(null)} className="text-muted-foreground hover:text-foreground">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div
          className="flex items-center gap-1 cursor-pointer group"
          onClick={() => { setEditingCommentId(b.id); setCommentDraft(b.roster_comment || ""); }}
        >
          <span className={displayComment(b) ? "text-foreground text-xs" : "text-muted-foreground text-xs italic"}>
            {displayComment(b) || "Add comment..."}
          </span>
          <Pencil className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      )}
    </td>
  );

  // ---- Checkpoint & Score cells (owner/admin only writes) ----
  const toggleCheckpoint = async (b: Booking, key: "checkpoint_c1" | "checkpoint_r1" | "checkpoint_c2" | "checkpoint_r2") => {
    const next = !(b as any)[key];
    const { error } = await supabase.from("bookings").update({ [key]: next } as any).eq("id", b.id);
    if (error) { toast.error("Failed to update"); return; }
    setBookings(prev => prev.map(x => x.id === b.id ? { ...x, [key]: next } as any : x));
  };

  const bulkToggleCheckpoint = async (
    rows: Booking[],
    key: "checkpoint_c1" | "checkpoint_r1" | "checkpoint_c2" | "checkpoint_r2",
  ) => {
    if (rows.length === 0) return;
    const allChecked = rows.every(r => Boolean((r as any)[key]));
    const next = !allChecked;
    const ids = rows.map(r => r.id);
    const { error } = await supabase.from("bookings").update({ [key]: next } as any).in("id", ids);
    if (error) { toast.error("Failed to update column"); return; }
    setBookings(prev => prev.map(x => ids.includes(x.id) ? { ...x, [key]: next } as any : x));
    toast.success(next ? `All ${key.slice(-2).toUpperCase()} checked` : `All ${key.slice(-2).toUpperCase()} cleared`);
  };


  const renderCheckpointCell = (b: Booking, key: "checkpoint_c1" | "checkpoint_r1" | "checkpoint_c2" | "checkpoint_r2") => {
    const checked = Boolean((b as any)[key]);
    if (!canManageEvaluations) {
      return <td className="p-3 text-center text-muted-foreground">{checked ? "✓" : "☐"}</td>;
    }
    return (
      <td className="p-3 text-center">
        <button
          type="button"
          onClick={() => toggleCheckpoint(b, key)}
          className={`inline-flex items-center justify-center w-6 h-6 rounded border transition-colors ${
            checked
              ? "bg-green-500/20 text-green-500 border-green-500/50"
              : "border-border text-muted-foreground hover:border-primary hover:text-primary"
          }`}
          aria-label={checked ? "Uncheck" : "Check"}
          title={checked ? "Click to uncheck" : "Click to check"}
        >
          {checked ? <Check className="w-3.5 h-3.5" /> : ""}
        </button>
      </td>
    );
  };

  const [scoreDraft, setScoreDraft] = useState<Record<string, string>>({});
  const commitScore = async (b: Booking, key: "ks_score" | "ss_score", raw: string) => {
    const v = raw.trim().slice(0, 3);
    const current = ((b as any)[key] || "") as string;
    if (v === current) return;
    const { error } = await supabase.from("bookings").update({ [key]: v || null } as any).eq("id", b.id);
    if (error) { toast.error("Failed to save score"); return; }
    setBookings(prev => prev.map(x => x.id === b.id ? { ...x, [key]: v || null } as any : x));
  };

  const renderScoreCell = (b: Booking, key: "ks_score" | "ss_score") => {
    const stored = ((b as any)[key] || "") as string;
    if (!canManageEvaluations) {
      return <td className="p-3 text-center text-muted-foreground">{stored || "—"}</td>;
    }
    const draftKey = `${b.id}:${key}`;
    const value = scoreDraft[draftKey] ?? stored;
    return (
      <td className="p-3 text-center">
        <input
          type="text"
          maxLength={3}
          value={value}
          onChange={e => setScoreDraft(prev => ({ ...prev, [draftKey]: e.target.value.slice(0, 3) }))}
          onBlur={e => commitScore(b, key, e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className="w-12 text-center bg-background border border-border rounded px-1 py-0.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="—"
        />
      </td>
    );
  };


  const handleScheduleRetest = async () => {
    if (!scheduleRetestFor || !retestTargetScheduleId) {
      toast.error("Please choose a class");
      return;
    }
    const target = schedules.find(s => s.id === retestTargetScheduleId);
    if (!target) {
      toast.error("Selected class not found");
      return;
    }
    if (!(await confirmClosedClass(target))) return;
    setSchedulingRetest(true);
    const src = scheduleRetestFor;
    const { data, error } = await supabase.from("bookings").insert({
      first_name: src.first_name,
      last_name: src.last_name,
      phone: src.phone,
      email: src.email && src.email !== "retest@placeholder.com" ? src.email : "retest@placeholder.com",
      license_number: src.license_number || null,
      date_of_birth: src.date_of_birth || null,
      course: target.course,
      location: target.location,
      location_label: target.location_label,
      schedule_id: target.id,
      schedule_date: target.date,
      booking_status: "confirmed",
      payment_status: "paid",
      is_retest: true,
      roster_comment: src.retest_type === "skill"
        ? "Skill retest"
        : src.retest_type === "both"
          ? "Skill & Knowledge retest"
          : "Knowledge retest",
      manually_added: true,
    } as any).select().single();


    if (error || !data) {
      setSchedulingRetest(false);
      toast.error("Failed to schedule retest");
      return;
    }
    // Clear retest_type on the original failed booking so it leaves the Pending Retests list
    await (supabase as any)
      .from("bookings")
      .update({ retest_type: null })
      .eq("id", src.id);

    // Retest confirmation: arrival time + location only (never the full class schedule).
    const retestEmail = src.email && src.email !== "retest@placeholder.com" ? src.email : "";
    if (retestEmail) {
      const res = await sendRetestScheduledEmail({
        email: retestEmail,
        firstName: src.first_name,
        lastName: src.last_name,
        courseKey: target.course,
        courseLabel: courseLabels[target.course] || target.course,
        location: target.location,
        locationLabel: target.location_label,
        scheduleDate: target.date,
        scheduleDetail: target.schedule,
        retestType: src.retest_type ?? null,
      });
      if ("sent" in res) toast.success("Retest scheduled — confirmation email sent");
      else toast.warning("Retest scheduled, but the confirmation email could not be sent");
    } else {
      toast.success("Retest scheduled");
    }

    setSchedulingRetest(false);
    setPendingRetests(prev => prev.filter(b => b.id !== src.id));
    setScheduleRetestFor(null);
    setRetestTargetScheduleId("");
  };

  const handleReschedule = async () => {
    if (!rescheduleFor || !rescheduleTargetScheduleId) {
      toast.error("Please choose a class");
      return;
    }
    const target = schedules.find(s => s.id === rescheduleTargetScheduleId);
    if (!target) {
      toast.error("Selected class not found");
      return;
    }
    const moveReason = rescheduleReason.trim();
    if (!moveReason) {
      toast.error("A reason is required to move a student to another class");
      return;
    }
    if (!(await confirmClosedClass(target))) return;
    const selectedPortions = (["c1", "r1", "c2", "r2"] as const).filter(k => reschedulePortions[k]);
    if (rescheduleScope === "partial" && selectedPortions.length === 0) {
      toast.error("Select at least one portion (C1, R1, C2, or R2)");
      return;
    }
    setRescheduling(true);
    const src = rescheduleFor;
    const portionsLabel = selectedPortions.map(p => p.toUpperCase()).join(", ");
    const comment = (rescheduleScope === "full"
      ? "Reschedule"
      : `Reschedule — ${portionsLabel} only`) + ` (Reason: ${moveReason})`;

    if (rescheduleActive) {
      // Move the active student's booking to the new class in place —
      // no drop record, no clone. Append the reschedule note to the roster comment.
      const prevComment = (src.roster_comment || "").trim();
      const noteLine = `${comment} from ${src.schedule_date || ""} ${src.location_label || ""}`.trim();
      const mergedComment = prevComment ? `${prevComment}\n${noteLine}` : noteLine;
      const { error } = await (supabase as any)
        .from("bookings")
        .update({
          schedule_id: target.id,
          schedule_date: target.date,
          course: target.course,
          location: target.location,
          location_label: target.location_label,
          roster_comment: mergedComment,
          // Moving a student into a new class always makes them active there:
          // clear any prior drop / self-drop / evaluation state.
          dropped: false,
          dropped_reason: null,
          dropped_at: null,
          dropped_by: null,
          needs_reschedule: false,
          reschedule_part: null,
          result: null,
          retest_type: null,
          booking_status: "confirmed",
          move_reason: moveReason,
        })
        .eq("id", src.id);
      setRescheduling(false);
      if (error) { toast.error("Failed to reschedule: " + error.message); return; }
      setBookings(prev => prev.filter(b => b.id !== src.id));
      setRescheduleFor(null);
      setRescheduleActive(false);
      setRescheduleTargetScheduleId("");
      toast.success(`Moved to ${target.date} at ${target.location_label}`);
      return;
    }

    const { data, error } = await supabase.from("bookings").insert({
      first_name: src.first_name,
      last_name: src.last_name,
      phone: src.phone,
      email: src.email && src.email !== "retest@placeholder.com" ? src.email : "retest@placeholder.com",
      license_number: src.license_number || null,
      date_of_birth: src.date_of_birth || null,
      course: target.course,
      location: target.location,
      location_label: target.location_label,
      schedule_id: target.id,
      schedule_date: target.date,
      booking_status: "confirmed",
      payment_status: "paid",
      roster_comment: comment,
      manually_added: true,
    } as any).select().single();

    if (error || !data) {
      setRescheduling(false);
      toast.error("Failed to reschedule");
      return;
    }
    // Clear retest_type on the original failed booking so it leaves the Pending Retest/Reschedule list
    await (supabase as any)
      .from("bookings")
      .update({ retest_type: null })
      .eq("id", src.id);

    setRescheduling(false);
    setPendingRetests(prev => prev.filter(b => b.id !== src.id));
    setRescheduleFor(null);
    setRescheduleTargetScheduleId("");
    toast.success(`Rescheduled to ${target.date} at ${target.location_label}`);
  };

  // Archive (soft-delete) any booking with a required comment.
  const openDeleteStudent = (b: Booking) => {
    setDeleteFor(b);
    setDeleteReason("");
    setDeleteConfirmed(false);
  };

  const submitDeleteStudent = async () => {
    if (!deleteFor) return;
    if (!deleteReason.trim()) { toast.error("A comment is required"); return; }
    if (!deleteConfirmed) { toast.error("Please confirm the deletion"); return; }
    setSavingDelete(true);
    const updates = {
      archived: true,
      archive_reason: deleteReason.trim(),
      archived_at: new Date().toISOString(),
      archived_by: user?.id ?? null,
    };
    const { error } = await (supabase as any).from("bookings").update(updates).eq("id", deleteFor.id);
    setSavingDelete(false);
    if (error) { toast.error("Failed to delete: " + error.message); return; }
    const name = `${deleteFor.first_name} ${deleteFor.last_name}`;
    setBookings(prev => prev.filter(b => b.id !== deleteFor.id));
    setDeleteFor(null);
    toast.success(`${name} deleted and moved to Archived Students.`);
  };


  const openFailNotes = (b: Booking) => {
    setFailNotesFor(b);
    const raw = extractEvalNotes(b.roster_comment);
    const cleaned = raw
      .split("\n")
      .map(l => l.replace(/^\s*Eval note[^:]*:\s*/i, "").trim())
      .filter(Boolean)
      .join("\n");
    setFailNotesText(cleaned);
    setConfirmCannotReturn(false);
  };

  const closeFailNotes = () => {
    setFailNotesFor(null);
    setFailNotesText("");
    setSavingFailNotes(false);
    setConfirmCannotReturn(false);
  };

  const saveFailNotes = async () => {
    if (!failNotesFor) return;
    setSavingFailNotes(true);
    const merged = replaceEvalNotes(failNotesFor.roster_comment, failNotesText);
    const { error } = await supabase
      .from("bookings")
      .update({ roster_comment: merged || null } as any)
      .eq("id", failNotesFor.id);
    setSavingFailNotes(false);
    if (error) { toast.error("Failed to save notes"); return; }
    setBookings(prev => prev.map(b => b.id === failNotesFor.id ? { ...b, roster_comment: merged || null } : b));
    setPendingRetests(prev => prev.map(b => b.id === failNotesFor.id ? { ...b, roster_comment: merged || null } : b));
    toast.success("Notes updated");
    closeFailNotes();
  };

  const changeToCannotReturn = async () => {
    if (!failNotesFor) return;
    if (!failNotesText.trim()) {
      toast.error("A reason is required to drop a student — add it in the notes box");
      return;
    }
    setSavingFailNotes(true);
    const merged = replaceEvalNotes(failNotesFor.roster_comment, failNotesText);
    const reason = failNotesText.trim();
    const updates: any = {
      roster_comment: merged || null,
      retest_type: "none",
      dropped: true,
      dropped_reason: reason,
      dropped_at: new Date().toISOString(),
      dropped_by: user?.id ?? null,
    };
    const { error } = await supabase
      .from("bookings")
      .update(updates)
      .eq("id", failNotesFor.id);
    setSavingFailNotes(false);
    if (error) { toast.error("Failed to update"); return; }
    setBookings(prev => prev.map(b => b.id === failNotesFor.id ? { ...b, ...updates } : b));
    setPendingRetests(prev => prev.filter(b => b.id !== failNotesFor.id));
    toast.success("Student archived — not returning");
    closeFailNotes();
  };



  // ========================
  // DL389 view
  // ========================
  // Fetch all passed students still pending DL389 when the user opens DL389 view
  useEffect(() => {
    if (view !== "dl389" || !canManageEvaluations) return;
    const fetchDl389 = async () => {
      const today = new Date().toISOString().split("T")[0];
      const { data } = await (supabase as any)
        .from("bookings")
        .select("*")
        .eq("result", "pass")
        .eq("dl389_completed", false)
        .lt("schedule_date", today)
        .order("schedule_date", { ascending: false });
      // Only MTC and 1DPC students receive a DL389; all other courses skip this queue.
      const list = ((data ?? []) as Booking[]).filter(b => issuesDl389(b as any));
      setDl389Students(list);

      // Build a quick lookup for the student's class info
      const ids = Array.from(new Set(list.map(b => b.schedule_id).filter(Boolean))) as string[];
      if (ids.length > 0) {
        const { data: scheds } = await supabase
          .from("schedules")
          .select("*")
          .in("id", ids);
        const map: Record<string, Schedule> = {};
        (scheds ?? []).forEach(s => { map[s.id] = s as Schedule; });
        setDl389StudentSchedules(map);
      } else {
        setDl389StudentSchedules({});
      }
    };
    fetchDl389();
  }, [view, canManageEvaluations]);

  // First Tuesday strictly after the student's class date (pickup deadline).
  const firstTuesdayAfter = (iso: string | null | undefined): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    const base = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
    const offset = ((2 - base.getDay() + 7) % 7) || 7; // 2 = Tuesday, never same day
    const d = new Date(base);
    d.setDate(base.getDate() + offset);
    return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  };

  const sendDl389ReadyEmail = async (booking: Booking, schedule?: Schedule) => {
    // MTC (basic) and 1DPC students only — no other course issues a DL389.
    if (!issuesDl389(booking as any)) return;
    const is1dpc = (booking as any).rider_track === "1dpc";
    const guardianEmail = ((booking as any).guardian_email || "").trim();


    // Compute the actual class completion date (last session) and the rider's age on that date.
    const completionDateISO =
      booking.schedule_date && schedule ? classEndDate(booking.schedule_date, schedule.schedule) : booking.schedule_date;
    const completionDateFormatted = completionDateISO ? formatPSTDate(completionDateISO) : "";

    let under21Note = "";
    if (booking.date_of_birth && completionDateISO) {
      const birth = new Date(booking.date_of_birth);
      const end = new Date(completionDateISO);
      let age = end.getFullYear() - birth.getFullYear();
      const m = end.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && end.getDate() < birth.getDate())) age--;
      if (age < 21) {
        under21Note = "If you are under 21, you must keep your certificate for 6 months along with your permit.";
      }
    }

    try {
      const { data: dlResult, error: dlError } = await supabase.functions.invoke("send-auto-email", {
        body: {
          trigger_event: "dl389_ready",
          recipientEmail: booking.email,
          location: booking.location,
          course: is1dpc ? "1dpc" : booking.course,
          additionalRecipients:
            guardianEmail && guardianEmail.toLowerCase() !== booking.email.toLowerCase() ? [guardianEmail] : [],
          variables: {
            firstName: booking.first_name,
            lastName: booking.last_name,
            course: is1dpc ? "1-Day Premier Course" : (courseLabels[booking.course] || booking.course),

            locationLabel: booking.location_label,
            scheduleDate: booking.schedule_date ? formatPSTDate(booking.schedule_date) : "",
            pickupDeadline: firstTuesdayAfter(booking.schedule_date),
            email: booking.email,
            classEndDate: completionDateFormatted,
            under21Note,
          },
        },
      });
      assertAutoEmailSent(dlResult, dlError);
    } catch (e) {
      console.warn("DL389 ready email failed to dispatch:", e);
      toast.error(`Certificate-ready email to ${booking.email} was NOT sent. ${e instanceof Error ? e.message : ""}`);
    }
  };


  const handleMarkDl389Created = async (booking: Booking, completed: boolean, schedule?: Schedule) => {
    setSavingDl389(true);
    const updates: any = {
      dl389_completed: completed,
      dl389_completed_at: completed ? new Date().toISOString() : null,
      dl389_completed_by: completed ? user?.id ?? null : null,
    };
    const { error } = await (supabase as any)
      .from("bookings")
      .update(updates)
      .eq("id", booking.id);
    setSavingDl389(false);
    if (error) {
      toast.error("Failed to update DL389 status");
      return;
    }
    if (completed) await sendDl389ReadyEmail(booking, schedule);
    if (completed) {
      // Remove from list — student moves to Past Roster
      setDl389Students(prev => prev.filter(b => b.id !== booking.id));
      // Update counts so Past Roster includes the schedule once empty
      if (booking.schedule_id) {
        setDl389PendingCounts(prev => {
          const next = { ...prev };
          const remaining = (next[booking.schedule_id!] || 1) - 1;
          if (remaining <= 0) {
            delete next[booking.schedule_id!];
            setDl389Schedules(prevS => prevS.filter(s => s.id !== booking.schedule_id));
          } else {
            next[booking.schedule_id!] = remaining;
          }
          return next;
        });
      }
      setDl389Detail(null);
      toast.success(
        booking.course === "basic"
          ? "DL389 marked as created — pickup email sent, student moved to Past Roster"
          : "DL389 marked as created — student moved to Past Roster",
      );
    } else {
      toast.success("DL389 status cleared");
    }
  };

  const renderDL389 = () => {
    const grouped: Record<string, Booking[]> = {};
    dl389Students.forEach(b => {
      const key = b.schedule_id || "unknown";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(b);
    });
    const groupKeys = Object.keys(grouped).sort((a, b) => {
      const da = dl389StudentSchedules[a]?.date || "";
      const db = dl389StudentSchedules[b]?.date || "";
      return db.localeCompare(da);
    });

    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <FileCheck className="w-6 h-6" /> DL389
          </h1>
          <Button variant="outline" onClick={() => setView("active")}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Class Rosters
          </Button>
        </div>

        <p className="text-sm text-muted-foreground mb-4">
          Passed students awaiting their DL389 form. Click a student to view their full info, then check the box to mark the DL389 as created — the student will move into the Past Roster.
        </p>

        {dl389Students.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-12 text-center">
            <FileCheck className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No students waiting on a DL389 right now.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {groupKeys.map(key => {
              const sched = dl389StudentSchedules[key];
              const courseName = sched ? (courseLabels[sched.course] || sched.course) : "Class";
              return (
                <div key={key} className="bg-card border border-border rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-secondary/50 border-b border-border">
                    <div className="font-semibold text-foreground">{courseName}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {sched?.date} • {sched?.location_label}
                    </div>
                  </div>
                  <div className="divide-y divide-border">
                    {grouped[key].map(b => (
                      <button
                        key={b.id}
                        onClick={() => setDl389Detail(b)}
                        className="w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="text-sm font-semibold text-foreground uppercase">
                            {b.first_name} {b.last_name}
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {b.license_number ? `ID ${b.license_number}` : "No ID #"} • {b.phone}
                          </div>
                        </div>
                        <div className="text-xs text-primary flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5" /> View & Mark
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Student detail dialog */}
        <Dialog open={!!dl389Detail} onOpenChange={open => { if (!open) setDl389Detail(null); }}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>DL389 — Student Info</DialogTitle>
              <DialogDescription>
                Review this student's information, then check the box to confirm the DL389 has been created.
              </DialogDescription>
            </DialogHeader>
            {dl389Detail && (() => {
              const b = dl389Detail;
              const sched = b.schedule_id ? dl389StudentSchedules[b.schedule_id] : undefined;
              const courseName = sched ? (courseLabels[sched.course] || sched.course) : (courseLabels[b.course] || b.course);
              const Field = ({ label, value }: { label: string; value: string | null | undefined }) => (
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
                  <div className="text-sm text-foreground mt-0.5">{value && value !== "retest@placeholder.com" ? value : "—"}</div>
                </div>
              );
              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="First Name" value={b.first_name} />
                    <Field label="Last Name" value={b.last_name} />
                    <Field label="Phone" value={b.phone} />
                    <Field label="Email" value={b.email} />
                    <Field label="Date of Birth" value={b.date_of_birth} />
                    <Field label="Gender" value={b.gender} />
                    <Field label="ID #" value={b.license_number} />
                    <Field label="DL Expiration" value={b.license_expiration} />
                    <Field label="Issuing State" value={b.issuing_state} />
                    <Field label="Issuing Country" value={b.issuing_country} />
                  </div>
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Address</div>
                    <div className="text-sm text-foreground mt-0.5">
                      {[b.address, b.city, b.state, b.zip].filter(Boolean).join(", ") || "—"}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
                    <Field label="Course" value={courseName} />
                    <Field label="Class Date" value={sched?.date || b.schedule_date} />
                    <Field label="Location" value={sched?.location_label || b.location_label} />
                    <Field label="Result" value="Pass" />
                  </div>
                  {b.roster_comment && (
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Roster Comment</div>
                      <div className="text-sm text-foreground mt-0.5">{b.roster_comment}</div>
                    </div>
                  )}
                  <div className="flex items-start gap-3 p-3 rounded-md border border-border bg-secondary/40">
                    <Checkbox
                      id={`dl389-${b.id}`}
                      checked={!!b.dl389_completed}
                      disabled={savingDl389}
                      onCheckedChange={checked => handleMarkDl389Created(b, checked === true, sched)}
                      className="mt-0.5"
                    />
                    <label htmlFor={`dl389-${b.id}`} className="text-sm text-foreground cursor-pointer select-none">
                      <span className="font-semibold">DL389 has been created</span>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Checking this will move the student into the Past Roster.
                      </div>
                    </label>
                  </div>
                </div>
              );
            })()}
            <DialogFooter>
              <Button variant="ghost" onClick={() => setDl389Detail(null)}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  };

  const renderPendingRetests = () => {
    const today = new Date();
    // Auto-move expired (>60 days) — these stay only in Past Roster.
    const eligible = pendingRetests
      .filter(b => {
        if (!b.schedule_date) return false;
        const failed = new Date(b.schedule_date + "T00:00:00");
        const deadline = new Date(failed);
        deadline.setDate(deadline.getDate() + RETEST_WINDOW_DAYS);
        return deadline >= today;
      })
      .sort((a, b) => (a.schedule_date || "").localeCompare(b.schedule_date || ""));

    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <RotateCcw className="w-6 h-6" /> Pending Retest/Reschedule
          </h1>
          <Button variant="outline" onClick={() => setView("active")}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Class Rosters
          </Button>
        </div>

        {eligible.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-12 text-center">
            <Clock className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No students currently awaiting a retest within the 60-day window.</p>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">

              <thead>
                <tr className="border-b border-border bg-secondary/50">
                  <th className="text-left p-3 font-medium text-muted-foreground">Student</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Phone</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Original Class</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Retest Type</th>
                  <th className="text-center p-3 font-medium text-muted-foreground">Days Remaining</th>
                  <th className="text-center p-3 font-medium text-muted-foreground">Action</th>
                </tr>
              </thead>
              <tbody>
                {eligible.map(b => {
                  const failed = new Date((b.schedule_date || "") + "T00:00:00");
                  const deadline = new Date(failed);
                  deadline.setDate(deadline.getDate() + RETEST_WINDOW_DAYS);
                  const daysLeft = daysBetween(today, deadline);
                  const courseName = courseLabels[b.course] || b.course;
                  const urgent = daysLeft <= 14;
                  return (
                    <tr key={b.id} className="border-b border-border/50 hover:bg-secondary/30">
                      <td className="p-3">
                        <div className="font-semibold text-foreground uppercase">{b.first_name} {b.last_name}</div>
                        {b.license_number && <div className="text-xs text-muted-foreground">DL {b.license_number}</div>}
                      </td>
                      <td className="p-3 text-muted-foreground">{b.phone}</td>
                      <td className="p-3">
                        <div className="text-foreground">{courseName}</div>
                        <div className="text-xs text-muted-foreground">{b.schedule_date} • {b.location_label}</div>
                      </td>
                      <td className="p-3">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                          b.result === "self_drop" ? "bg-muted text-muted-foreground"
                            : b.retest_type === "skill" ? "bg-primary/20 text-primary"
                            : b.retest_type === "both" ? "bg-accent/30 text-foreground"
                            : "bg-amber-500/20 text-amber-500"
                        }`}>
                          {b.result === "self_drop" ? "Self drop"
                            : b.retest_type === "skill" ? "Skill"
                            : b.retest_type === "both" ? "Skill & Knowledge"
                            : "Knowledge"}
                        </span>
                        {b.result === "self_drop" && b.dropped_reason && (
                          <div className="text-[10px] text-muted-foreground mt-1 max-w-[180px]">{b.dropped_reason}</div>
                        )}
                      </td>
                      <td className={`p-3 text-center font-semibold ${urgent ? "text-destructive" : "text-foreground"}`}>
                        {daysLeft} {daysLeft === 1 ? "day" : "days"}
                        <div className="text-[10px] font-normal text-muted-foreground">deadline {deadline.toISOString().split("T")[0]}</div>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex flex-col gap-1.5 items-stretch">
                          {b.result !== "self_drop" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => { setScheduleRetestFor(b); setRetestTargetScheduleId(""); }}
                            >
                              <CalendarDays className="w-3.5 h-3.5 mr-1.5" /> Schedule Retest
                            </Button>
                          )}
                          {b.result === "self_drop" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="border border-border/60"
                              onClick={() => {
                                setRescheduleFor(b);
                                setRescheduleTargetScheduleId("");
                                setRescheduleScope("full");
                                setReschedulePortions({ c1: false, r1: false, c2: false, r2: false });
                              }}
                            >
                              <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reschedule
                            </Button>
                          )}
                          {(() => {
                            // Retests are never charged a fee — only self-drop reschedules can get a link
                            if (b.result !== "self_drop") return null;
                            const fee = feeStatuses[b.id];
                            if (!fee) return null;
                            const amt = (fee.amount_cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
                            const paid = fee.status === "paid";
                            const when = new Date(paid && fee.paid_at ? fee.paid_at : fee.created_at)
                              .toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" });
                            return (
                              <span
                                className={`inline-flex items-center justify-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                                  paid
                                    ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/40"
                                    : "bg-amber-500/15 text-amber-500 border-amber-500/40"
                                }`}
                                title={paid ? `Fee paid ${when}` : `Payment link sent ${when} — not paid yet`}
                              >
                                {paid ? <Check className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                {paid ? `Fee paid ${amt}` : `Fee link sent ${amt}`}
                              </span>
                            );
                          })()}
                          {canManageEvaluations && b.result === "self_drop" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="border border-border/60"
                              onClick={() => openFeeLink(b)}
                            >
                              <CreditCard className="w-3.5 h-3.5 mr-1.5" />
                              {feeStatuses[b.id] ? "Send Another Fee Link" : "Send Rescheduling Fee Link"}
                            </Button>
                          )}

                          <Button
                            size="sm"
                            variant="ghost"
                            className="border border-border/60"
                            onClick={() => openFailNotes(b)}
                          >
                            <FileText className="w-3.5 h-3.5 mr-1.5" /> Fail Notes / Change Status
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Schedule Retest dialog */}
        <Dialog open={!!scheduleRetestFor} onOpenChange={open => { if (!open) { setScheduleRetestFor(null); setRetestTargetScheduleId(""); } }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Schedule Retest</DialogTitle>
              <DialogDescription>
                {scheduleRetestFor && (
                  <>
                    Book <span className="font-semibold text-foreground">{scheduleRetestFor.first_name} {scheduleRetestFor.last_name}</span> into an upcoming{" "}
                    <span className="font-semibold text-foreground">
                      {courseLabels[scheduleRetestFor.course] || scheduleRetestFor.course}
                    </span>{" "}
                    class as a {scheduleRetestFor.retest_type === "skill" ? "Skill" : scheduleRetestFor.retest_type === "both" ? "Skill & Knowledge" : "Knowledge"} retest.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            {scheduleRetestFor && (() => {
              const src = scheduleRetestFor;
              const failedDate = new Date((src.schedule_date || "") + "T00:00:00");
              const deadlineDate = new Date(failedDate);
              deadlineDate.setDate(deadlineDate.getDate() + RETEST_WINDOW_DAYS);
              const todayStr = new Date().toISOString().split("T")[0];
              const deadlineStr = deadlineDate.toISOString().split("T")[0];
              const candidates = schedules
                .filter(s =>
                  s.course === src.course &&
                  classEndDate(s.date, s.schedule) >= todayStr &&
                  s.date <= deadlineStr
                )
                .sort((a, b) => a.date.localeCompare(b.date));

              if (candidates.length === 0) {
                return (
                  <div className="bg-muted/50 border border-border rounded-md p-4 text-sm text-muted-foreground">
                    No upcoming {courseLabels[src.course] || src.course} classes with open spots are available before the {deadlineStr} deadline.
                  </div>
                );
              }
              return (
                <div className="space-y-3">
                  <label className="text-xs font-medium text-muted-foreground block">
                    Choose a class (must be on or before {deadlineStr})
                  </label>
                  <Select value={retestTargetScheduleId} onValueChange={setRetestTargetScheduleId}>
                    <SelectTrigger><SelectValue placeholder="Select an available class" /></SelectTrigger>
                    <SelectContent>
                      {candidates.map(s => {
                        const rc = retestCountsByClass[s.id] || { skill: 0, knowledge: 0 };
                        const totalRetests = rc.skill + rc.knowledge;
                        const retestSummary = totalRetests === 0
                          ? "no retests scheduled"
                          : `${totalRetests} retest${totalRetests !== 1 ? "s" : ""} (${rc.skill} skill, ${rc.knowledge} knowledge)`;
                        return (
                          <SelectItem key={s.id} value={s.id}>
                            {s.date} • {s.location_label} • {s.spots_available} spot{s.spots_available !== 1 ? "s" : ""} open • {retestSummary}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              );
            })()}
            <DialogFooter>
              <Button variant="ghost" onClick={() => { setScheduleRetestFor(null); setRetestTargetScheduleId(""); }}>
                Cancel
              </Button>
              <Button
                onClick={handleScheduleRetest}
                disabled={!retestTargetScheduleId || schedulingRetest}
              >
                {schedulingRetest ? "Scheduling…" : "Schedule Retest"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Reschedule dialog */}
        <Dialog
          open={!!rescheduleFor}
          onOpenChange={open => {
            if (!open) {
              setRescheduleFor(null);
              setRescheduleActive(false);
              setRescheduleTargetScheduleId("");
              setRescheduleScope("full");
              setReschedulePortions({ c1: false, r1: false, c2: false, r2: false });
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reschedule Student</DialogTitle>
              <DialogDescription>
                {rescheduleFor && (
                  <>
                    Move <span className="font-semibold text-foreground">{rescheduleFor.first_name} {rescheduleFor.last_name}</span> into another upcoming{" "}
                    <span className="font-semibold text-foreground">{courseLabels[rescheduleFor.course] || rescheduleFor.course}</span> class.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            {rescheduleFor && (() => {
              const src = rescheduleFor;
              const todayStr = new Date().toISOString().split("T")[0];
              // Retest students don't occupy a seat, so open-spot count doesn't limit them.
              const candidates = schedules
                .filter(s => s.course === src.course && classEndDate(s.date, s.schedule) >= todayStr && s.id !== src.schedule_id && (src.is_retest || s.spots_available > 0))
                .sort((a, b) => a.date.localeCompare(b.date));

              return (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground block">Choose a class</label>
                    {candidates.length === 0 ? (
                      <div className="bg-muted/50 border border-border rounded-md p-3 text-sm text-muted-foreground">
                        No upcoming {courseLabels[src.course] || src.course} classes with open spots.
                      </div>
                    ) : (
                      <Select value={rescheduleTargetScheduleId} onValueChange={setRescheduleTargetScheduleId}>
                        <SelectTrigger><SelectValue placeholder="Select an available class" /></SelectTrigger>
                        <SelectContent>
                          {candidates.map(s => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.date} • {s.location_label} • {s.spots_available} spot{s.spots_available !== 1 ? "s" : ""} open
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground block">Reason for the move (required)</label>
                    <Textarea
                      value={rescheduleReason}
                      onChange={e => setRescheduleReason(e.target.value)}
                      placeholder="e.g. Work conflict — student asked for a later weekend"
                      rows={2}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground block">What are they attending?</label>
                    <RadioGroup value={rescheduleScope} onValueChange={(v) => setRescheduleScope(v as "full" | "partial")}>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="full" id="resch-full" />
                        <Label htmlFor="resch-full" className="cursor-pointer text-sm">Full class</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="partial" id="resch-partial" />
                        <Label htmlFor="resch-partial" className="cursor-pointer text-sm">Partial — choose portions below</Label>
                      </div>
                    </RadioGroup>
                  </div>

                  {rescheduleScope === "partial" && (
                    <div className="space-y-2 pl-2 border-l-2 border-border">
                      <label className="text-xs font-medium text-muted-foreground block">Portions</label>
                      <div className="flex flex-wrap gap-4">
                        {(["c1", "r1", "c2", "r2"] as const).map(k => (
                          <div key={k} className="flex items-center gap-2">
                            <Checkbox
                              id={`resch-${k}`}
                              checked={reschedulePortions[k]}
                              onCheckedChange={(checked) =>
                                setReschedulePortions(prev => ({ ...prev, [k]: checked === true }))
                              }
                            />
                            <Label htmlFor={`resch-${k}`} className="cursor-pointer text-sm uppercase">{k}</Label>
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-muted-foreground">Selected portions will be noted in the roster comment for the new class.</p>
                    </div>
                  )}
                </div>
              );
            })()}
            <DialogFooter>
              <Button variant="ghost" onClick={() => setRescheduleFor(null)}>Cancel</Button>
              <Button
                onClick={handleReschedule}
                disabled={!rescheduleTargetScheduleId || !rescheduleReason.trim() || rescheduling}
              >
                {rescheduling ? "Rescheduling…" : "Reschedule"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Fail notes / cannot-return dialog */}
        <Dialog open={!!failNotesFor} onOpenChange={open => { if (!open) closeFailNotes(); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Fail Notes</DialogTitle>
              <DialogDescription>
                {failNotesFor && (
                  <>
                    Edit the failure reason for <span className="font-semibold text-foreground">{failNotesFor.first_name} {failNotesFor.last_name}</span>.
                    Notes are saved to the student's record and are not shown on the printed roster.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <Textarea
                value={failNotesText}
                onChange={e => setFailNotesText(e.target.value)}
                placeholder="Why did they fail? (e.g. Failed skill test — cone weave, needs practice)"
                rows={5}
              />
              {confirmCannotReturn && (
                <div className="border border-destructive/40 bg-destructive/10 rounded-md p-3 text-sm text-foreground">
                  This will archive the student as <span className="font-semibold">Not eligible to return</span> and remove them from the Pending Retest/Reschedule list. Continue?
                </div>
              )}
            </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="ghost" onClick={closeFailNotes} disabled={savingFailNotes}>Cancel</Button>
              {!confirmCannotReturn ? (
                <>
                  <Button
                    variant="outline"
                    className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setConfirmCannotReturn(true)}
                    disabled={savingFailNotes}
                  >
                    <UserX className="w-4 h-4 mr-1.5" /> Change to Cannot Return
                  </Button>
                  <Button onClick={saveFailNotes} disabled={savingFailNotes}>
                    {savingFailNotes ? "Saving…" : "Save Notes"}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={() => setConfirmCannotReturn(false)} disabled={savingFailNotes}>Back</Button>
                  <Button
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={changeToCannotReturn}
                    disabled={savingFailNotes || !failNotesText.trim()}
                  >
                    {savingFailNotes ? "Archiving…" : "Confirm — Cannot Return"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  };


  // ========================
  // Render
  // ========================
  // Force-redirect non-privileged users away from restricted views
  useEffect(() => {
    if (!canManageEvaluations && view !== "active") {
      setView("active");
    }
  }, [canManageEvaluations, view]);

  // Load archived (soft-deleted) bookings for admin/owner archive view
  useEffect(() => {
    if (view !== "archived" || !canManageEvaluations) return;
    let cancelled = false;
    const load = async () => {
      setLoadingArchived(true);
      const { data } = await (supabase as any)
        .from("bookings")
        .select("*")
        .eq("archived", true)
        .order("archived_at", { ascending: false });
      if (!cancelled) {
        setArchivedBookings((data ?? []) as Booking[]);
        setLoadingArchived(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [view, canManageEvaluations]);

  const sharedDialogs = (
    <>
      {/* Retest / reschedule fee payment link */}
      <Dialog open={!!feeLinkFor} onOpenChange={o => { if (!o) setFeeLinkFor(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send a fee payment link</DialogTitle>
            <DialogDescription>
              {feeLinkFor ? `${feeLinkFor.first_name} ${feeLinkFor.last_name} (${feeLinkFor.email})` : ""} will get an
              email with a secure card-payment link for the exact amount you set here.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Fee type</Label>
              <Select value={feeType} onValueChange={v => setFeeType(v as typeof feeType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  
                  <SelectItem value="reschedule">Rescheduling fee</SelectItem>
                  <SelectItem value="other">Other fee</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Amount (USD)</Label>
              <Input
                inputMode="decimal"
                value={feeAmount}
                onChange={e => setFeeAmount(e.target.value)}
                placeholder="e.g. 75.00"
              />
              <p className="text-xs text-muted-foreground">Any amount — no course pricing rules apply to this charge.</p>
            </div>
            <div className="space-y-2">
              <Label>Note to the student (optional)</Label>
              <Textarea value={feeNote} onChange={e => setFeeNote(e.target.value)} rows={3} placeholder="e.g. Skills retest on the next available Sunday." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setFeeLinkFor(null)}>Cancel</Button>
            <Button onClick={sendFeeLink} disabled={sendingFeeLink}>
              {sendingFeeLink ? "Sending…" : "Send payment link"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!closedConfirm} onOpenChange={o => { if (!o && closedConfirm) { closedConfirm.resolve(false); setClosedConfirm(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><AlertCircle className="w-5 h-5 text-destructive" /> This class is closed</DialogTitle>
            <DialogDescription>
              Registration for {closedConfirm?.label} has closed. Do you still want to place this student in it?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { closedConfirm?.resolve(false); setClosedConfirm(null); }}>Go back</Button>
            <Button onClick={() => { closedConfirm?.resolve(true); setClosedConfirm(null); }}>Yes, continue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  if (view === "pending_retests" && canManageEvaluations) {
    return <>{renderPendingRetests()}{sharedDialogs}</>;
  }
  if (view === "dl389" && canManageEvaluations) {
    return <>{renderDL389()}{sharedDialogs}</>;
  }
  if (view === "archived" && canManageEvaluations) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Archive className="w-6 h-6 text-muted-foreground" /> Archived Students
          </h1>
          <Button variant="outline" onClick={() => setView("active")}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to Class Rosters
          </Button>
        </div>
        <p className="text-xs text-muted-foreground mb-4">
          Students deleted from any roster are kept here with the comment provided at deletion. Records in the archive cannot be deleted.
        </p>
        {loadingArchived ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : archivedBookings.length === 0 ? (
          <div className="bg-card border border-border rounded-xl p-8 text-center">
            <Archive className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No archived students.</p>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary/40">
                  <th className="text-left p-3 font-medium text-muted-foreground">Student</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Class</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Location</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Class Date</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Reason / Comment</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Deleted</th>
                </tr>
              </thead>
              <tbody>
                {archivedBookings.map(b => (
                  <tr key={b.id} className="border-b border-border/50">
                    <td className="p-3 font-medium text-foreground uppercase">{b.first_name} {b.last_name}</td>
                    <td className="p-3 text-muted-foreground">{courseLabels[b.course] || b.course}</td>
                    <td className="p-3 text-muted-foreground">{b.location_label || "—"}</td>
                    <td className="p-3 text-muted-foreground">{b.schedule_date || "—"}</td>
                    <td className="p-3 text-foreground italic whitespace-pre-wrap">{b.archive_reason || "—"}</td>
                    <td className="p-3 text-muted-foreground text-xs">{b.archived_at ? formatPSTDate(b.archived_at) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  const viewTitle =
    view === "past" ? "Past Class Rosters" :
    view === "evaluation_pending" ? "Evaluation Pending" :
    "Class Rosters";

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-foreground">{viewTitle}</h1>
        <div className="flex items-center gap-2 flex-wrap">
          {view === "active" && canManageEvaluations && (
            <>
              <Button variant="outline" onClick={() => { setSelectedScheduleId(""); setView("evaluation_pending"); }}>
                <ClipboardList className="w-4 h-4 mr-2" /> Evaluation Pending
                {evalPendingSchedules.length > 0 && (
                  <span className="ml-2 bg-amber-500/20 text-amber-500 px-1.5 py-0.5 rounded text-xs font-bold">
                    {evalPendingSchedules.length}
                  </span>
                )}
              </Button>
              <Button variant="outline" onClick={() => { setSelectedScheduleId(""); setView("dl389"); }}>
                <FileCheck className="w-4 h-4 mr-2" /> DL389
                {dl389Schedules.length > 0 && (
                  <span className="ml-2 bg-blue-500/20 text-blue-500 px-1.5 py-0.5 rounded text-xs font-bold">
                    {Object.values(dl389PendingCounts).reduce((a, b) => a + b, 0)}
                  </span>
                )}
              </Button>
              <Button variant="outline" onClick={() => { setSelectedScheduleId(""); setView("pending_retests"); }}>
                <RotateCcw className="w-4 h-4 mr-2" /> Pending Retest/Reschedule
                {pendingRetests.length > 0 && (
                  <span className="ml-2 bg-primary/20 text-primary px-1.5 py-0.5 rounded text-xs font-bold">
                    {pendingRetests.length}
                  </span>
                )}
              </Button>
              <Button variant="outline" onClick={() => { setSelectedScheduleId(""); setView("past"); }}>
                <History className="w-4 h-4 mr-2" /> Past Rosters
              </Button>
              <Button variant="outline" onClick={() => { setSelectedScheduleId(""); setView("archived"); }}>
                <Archive className="w-4 h-4 mr-2" /> Archived Students
              </Button>
            </>
          )}
          {view === "evaluation_pending" && selectedScheduleId && (
            <Button variant="outline" onClick={() => setSelectedScheduleId("")}>
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Evaluation Pending
            </Button>
          )}
          {view !== "active" && (
            <Button variant="outline" onClick={() => { setSelectedScheduleId(""); setView("active"); }}>
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to Class Rosters
            </Button>
          )}
          {selectedSchedule && (
            <>
              {view === "active" && canManageEvaluations && (
                <Dialog open={showRetestDialog} onOpenChange={setShowRetestDialog}>
                  <DialogTrigger asChild>
                    <Button variant="outline">
                      <Plus className="w-4 h-4 mr-2" /> Add Retest Student
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add Retest Student</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 mt-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1 block">First Name *</label>
                          <Input value={retestForm.first_name} onChange={e => setRetestForm(p => ({ ...p, first_name: e.target.value }))} />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1 block">Last Name *</label>
                          <Input value={retestForm.last_name} onChange={e => setRetestForm(p => ({ ...p, last_name: e.target.value }))} />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground mb-1 block">Phone *</label>
                        <Input value={retestForm.phone} onChange={e => setRetestForm(p => ({ ...p, phone: e.target.value }))} />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1 block">ID #</label>
                          <Input value={retestForm.license_number} onChange={e => setRetestForm(p => ({ ...p, license_number: e.target.value }))} />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground mb-1 block">Date of Birth</label>
                          <Input type="date" value={retestForm.date_of_birth} onChange={e => setRetestForm(p => ({ ...p, date_of_birth: e.target.value }))} />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground mb-1 block">Instructor Notes (what are they retesting for?)</label>
                        <Textarea
                          value={retestForm.comment}
                          onChange={e => setRetestForm(p => ({ ...p, comment: e.target.value }))}
                          placeholder="e.g. Skill retest — dropped bike during eval"
                          className="min-h-[80px] text-sm"
                        />
                      </div>
                      <Button onClick={handleAddRetest} disabled={addingRetest} className="w-full">
                        {addingRetest ? "Adding..." : "Add to Retest Roster"}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              )}
              <Button onClick={handlePrint}>
                <Printer className="w-4 h-4 mr-2" /> Print Roster
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Student Search */}
      <div className="mb-4">
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={studentSearch}
            onChange={e => setStudentSearch(e.target.value)}
            placeholder="Search students by name, email, phone, ID #, city, ZIP…"
            className="pl-9 pr-9"
          />
          {studentSearch && (
            <button
              onClick={() => setStudentSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {studentSearch.trim().length >= 2 && (
          <div className="mt-2 bg-card border border-border rounded-lg overflow-hidden">
            {searching ? (
              <p className="px-4 py-3 text-sm text-muted-foreground">Searching…</p>
            ) : searchResults.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted-foreground">No students found.</p>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-border">
                {searchResults.map(b => {
                  const sched = allKnownSchedules.find(s => s.id === b.schedule_id);
                  const courseName = sched ? (courseLabels[sched.course] || sched.course) : (courseLabels[b.course] || b.course);
                  const dateStr = sched?.date || b.schedule_date || "Unscheduled";
                  const locLabel = sched?.location_label || b.location_label;
                  return (
                    <button
                      key={b.id}
                      onClick={() => {
                        if (b.schedule_id) {
                          const today = new Date().toISOString().split("T")[0];
                          const isPast = !!(sched
                            ? isClassPast(sched.date, sched.schedule, today)
                            : b.schedule_date && isClassPast(b.schedule_date, null, today));
                          if (isPast && canManageEvaluations && view === "active") setView("past");
                          else if ((!isPast || !canManageEvaluations) && view !== "active") setView("active");
                          setTimeout(() => setSelectedScheduleId(b.schedule_id!), 50);
                          setStudentSearch("");
                        }
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors flex items-start justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-foreground">
                          {b.first_name} {b.last_name}
                          {b.is_retest && <span className="ml-2 text-xs text-primary">(Retest)</span>}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 truncate">
                          {b.email !== "retest@placeholder.com" ? b.email : ""}{b.email !== "retest@placeholder.com" && b.phone ? " • " : ""}{b.phone}
                          {b.license_number ? ` • DL ${b.license_number}` : ""}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-medium text-foreground">{courseName}</div>
                        <div className="text-xs text-muted-foreground">{dateStr} • {locLabel}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <Select value={locationFilter} onValueChange={v => { setLocationFilter(v); setSelectedScheduleId(""); }}>
          <SelectTrigger className="w-[220px]"><SelectValue placeholder="All Locations" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Locations</SelectItem>
            {Object.entries(locationLabels).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={instructorFilter} onValueChange={v => { setInstructorFilter(v); setSelectedScheduleId(""); }}>
          <SelectTrigger className="w-[240px]">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-muted-foreground" />
              <SelectValue placeholder="All Instructors" />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Instructors</SelectItem>
            <SelectItem value="my-classes">My Assigned Classes</SelectItem>
            {employees.map(e => (
              <SelectItem key={e.id} value={e.id}>{e.instructor_number ? `${e.full_name} #${e.instructor_number}` : e.full_name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selectedScheduleId && (
          <Button variant="outline" onClick={() => setSelectedScheduleId("")}>
            <ArrowLeft className="w-4 h-4 mr-2" /> Back to classes
          </Button>
        )}
      </div>

      {/* Class list — clickable */}
      {!selectedScheduleId && (
        <div className="mb-6">
          {filteredSchedules.length === 0 ? (
            <div className="bg-card border border-border rounded-xl p-6 text-sm text-muted-foreground">
              {view === "evaluation_pending"
                ? "No classes have students awaiting evaluation. Great work!"
                : `No ${view === "past" ? "past" : "upcoming"} classes match the current filters.`}
            </div>
          ) : (
            <div className="bg-card border border-border rounded-xl divide-y divide-border overflow-hidden">
              {filteredSchedules.map(s => {
                const assignedNames = Array.from(new Set(
                  allAssignments
                    .filter(a => a.schedule_id === s.id)
                    .map(a => {
                      const emp = employees.find(e => e.id === a.employee_id);
                      if (!emp) return null;
                      return emp.instructor_number ? `${emp.full_name} #${emp.instructor_number}` : emp.full_name;
                    })
                    .filter(Boolean) as string[]
                ));
                const pending = evalPendingCounts[s.id] || 0;
                return (
                  <button
                    key={s.id}
                    onClick={() => setSelectedScheduleId(s.id)}
                    className="w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                        {courseLabels[s.course] || s.course}
                        {s.cancelled_at && (
                          <span className="bg-destructive/20 text-destructive px-1.5 py-0.5 rounded text-xs font-bold uppercase tracking-wide">
                            Cancelled
                          </span>
                        )}
                        {view === "evaluation_pending" && (
                          <span className="bg-amber-500/20 text-amber-500 px-1.5 py-0.5 rounded text-xs font-bold flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" /> {pending} pending
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span className="flex items-center gap-1"><CalendarDays className="w-3 h-3" /> {formatClassDates(s.date, s.schedule) || s.date}</span>
                        <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {s.location_label}</span>
                        {assignedNames.length > 0 && (
                          <span className="flex items-center gap-1"><UserCheck className="w-3 h-3" /> {assignedNames.join(", ")}</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-semibold text-foreground">
                        {enrollmentCounts[s.id] || 0} registered
                      </div>
                      {(retestCounts[s.id] || 0) > 0 && (
                        <div className="text-xs text-primary font-medium">
                          {retestCounts[s.id]} retest{retestCounts[s.id] !== 1 ? "s" : ""}
                        </div>
                      )}
                      <div className="text-xs text-muted-foreground">{s.spots_available} spots open</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Roster */}
      {loading && <p className="text-muted-foreground">Loading roster...</p>}

      {selectedSchedule && !loading && (
        <>
          {/* On-screen display */}
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex items-center gap-4 mb-1">
              <h2 className="text-lg font-bold text-foreground">
                {courseLabels[selectedSchedule.course] || selectedSchedule.course}
              </h2>
            </div>
            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mb-2">
              <span className="flex items-center gap-1"><CalendarDays className="w-4 h-4" /> {formatClassDates(selectedSchedule.date, selectedSchedule.schedule) || selectedSchedule.date}</span>
              <span className="flex items-center gap-1"><MapPin className="w-4 h-4" /> {selectedSchedule.location_label}</span>
              <span className="flex items-center gap-1"><Users className="w-4 h-4" /> {regularBookings.length} student{regularBookings.length !== 1 ? "s" : ""} enrolled</span>
            </div>

            {selectedAssignments.length > 0 && (
              <div className="flex flex-wrap gap-3 mb-4">
                {selectedAssignments.map((a, i) => (
                  <span key={i} className="text-xs bg-secondary px-2.5 py-1 rounded-full text-foreground">
                    <span className="font-semibold">{a.name}</span> — {a.role}
                  </span>
                ))}
              </div>
            )}

            {selectedScheduleId === "__cancelled_eval__" && regularBookings.length > 0 && (
              <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-foreground flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-destructive shrink-0" />
                <span>
                  These students were marked <strong>Resolved</strong> from a cancelled class.
                  Evaluate them here, or click <strong>Restore</strong> to send them back to the
                  Cancellations &rsaquo; Needs Rescheduling list.
                </span>
              </div>
            )}

            {regularBookings.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                <span className="font-semibold text-foreground">Form legend:</span>
                <span className="inline-flex items-center gap-1 text-emerald-500" title="Form completed/signed"><span className="font-bold">✓</span> Done</span>
                <span className="inline-flex items-center gap-1 text-amber-500" title="Form not completed/signed"><span className="font-bold">✗</span> Not done</span>
                <span className="inline-flex items-center gap-1 text-amber-500" title="Awaiting parent/guardian in-person signature"><span className="font-bold">⏳</span> Guardian pending</span>
                <span className="inline-flex items-center gap-1 text-red-500" title="Model release declined"><span className="font-bold">D</span> Declined</span>
              </div>
            )}

            {regularBookings.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center">No students enrolled in this class yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs [&_th]:!p-2 [&_td]:!p-2 [&_.min-w-\[180px\]]:!min-w-[110px]">
                  <thead>
                    <tr className="border-b border-border bg-secondary/50">
                      <th className="text-left p-3 font-medium text-muted-foreground">#</th>
                      <th className="text-left p-3 font-medium text-muted-foreground">First</th>
                      <th className="text-left p-3 font-medium text-muted-foreground">Last</th>
                      <th className="text-left p-3 font-medium text-muted-foreground">Phone</th>
                      <th className="text-left p-3 font-medium text-muted-foreground">ID #</th>
                      <th className="text-left p-3 font-medium text-muted-foreground">DOB</th>
                      {showBikeCol && (
                        <th className="text-left p-3 font-medium text-muted-foreground">Bike</th>
                      )}
                      {(["checkpoint_c1","checkpoint_r1","checkpoint_c2","checkpoint_r2"] as const).map((k) => {
                        const label = k.slice(-2).toUpperCase();
                        const allChecked = regularBookings.length > 0 && regularBookings.every(r => Boolean((r as any)[k]));
                        return (
                          <th key={k} className="text-center p-3 font-medium text-muted-foreground w-10">
                            {canManageEvaluations ? (
                              <button
                                type="button"
                                onClick={() => bulkToggleCheckpoint(regularBookings, k)}
                                title={allChecked ? `Uncheck all ${label}` : `Check all ${label}`}
                                className={`inline-flex flex-col items-center leading-tight px-1 py-0.5 rounded hover:bg-secondary transition-colors ${allChecked ? "text-green-500" : ""}`}
                              >
                                <span>{label}</span>
                                <span className="text-[9px] font-normal opacity-70">{allChecked ? "clear all" : "all"}</span>
                              </button>
                            ) : label}
                          </th>
                        );
                      })}

                      <th className="text-left p-3 font-medium text-muted-foreground min-w-[180px]">Comments</th>
                      <th className="text-center p-3 font-medium text-muted-foreground">KS</th>
                      <th className="text-center p-3 font-medium text-muted-foreground">SS</th>
                      {canManageEvaluations && (
                        <th className="text-center p-3 font-medium text-muted-foreground">Result</th>
                      )}
                      {selectedScheduleId === "__cancelled_eval__" && canManageEvaluations && (
                        <th className="text-center p-3 font-medium text-muted-foreground">Action</th>
                      )}
                      {view === "active" && selectedScheduleId !== "__cancelled_eval__" && canManageEvaluations && (
                        <th className="text-center p-3 font-medium text-muted-foreground">Manage</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {regularBookings.map((b, i) => (
                      <tr key={b.id} className="border-b border-border/50 hover:bg-secondary/30">
                        <td className="p-3 text-muted-foreground">{i + 1}</td>
                        <td className="p-3 font-medium text-foreground uppercase">
                          {b.first_name}
                          {(b as any).preferred_name ? <span className="ml-1 text-muted-foreground normal-case">("{(b as any).preferred_name}")</span> : null}
                        </td>
                        <td className="p-3 font-medium text-foreground uppercase">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{b.last_name}</span>
                            {isMinorOnClass(b, selectedSchedule?.date) && (
                              <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/40" title="Student is under 18">
                                MINOR
                              </span>
                            )}
                            {(() => {
                              const em = (b.email || "").toLowerCase();
                              const hasWaiver = ((b as any).waiver_id && waiverIds.has((b as any).waiver_id)) || waiverEmails.has(em);
                              const waiverPending = pendingGuardianForms.has(`${em}:waiver`);
                              const sym = hasWaiver ? "✓" : waiverPending ? "⏳" : "✗";
                              const title = hasWaiver
                                ? "Waiver signed"
                                : waiverPending
                                ? "Waiver awaiting parent/guardian signature (in person)"
                                : "Waiver not signed";
                              const cls = hasWaiver
                                ? "bg-emerald-500/15 text-emerald-500"
                                : waiverPending
                                ? "bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/40"
                                : "bg-amber-500/15 text-amber-500";
                              return (
                                <span title={title} aria-label={title} className={`inline-flex items-center text-[10px] font-bold px-1 rounded ${cls}`}>
                                  WAIVER {sym}
                                </span>
                              );
                            })()}
                            {(() => {
                              const em = (b.email || "").toLowerCase();
                              const hasReg = regFormEmails.has(em);
                              const sym = hasReg ? "✓" : "✗";
                              const title = hasReg ? "Registration form completed" : "Registration form not completed";
                              const cls = hasReg ? "bg-emerald-500/15 text-emerald-500" : "bg-amber-500/15 text-amber-500";
                              return (
                                <span title={title} aria-label={title} className={`inline-flex items-center text-[10px] font-bold px-1 rounded ${cls}`}>
                                  REG {sym}
                                </span>
                              );
                            })()}
                            {(() => {
                              const em = (b.email || "").toLowerCase();
                              const mr = modelReleaseByEmail.get(em);
                              const mrPending = pendingGuardianForms.has(`${em}:model_release`);
                              const sym = mr === "signed" ? "✓" : mr === "declined" ? "D" : mrPending ? "⏳" : "✗";
                              const title = mr === "signed"
                                ? "Model release accepted"
                                : mr === "declined"
                                ? "Model release declined"
                                : mrPending
                                ? "Model release awaiting parent/guardian signature (in person)"
                                : "Model release not completed";
                              const cls = mr === "signed"
                                ? "bg-emerald-500/15 text-emerald-500"
                                : mr === "declined"
                                ? "bg-red-500/20 text-red-500 ring-1 ring-red-500/40"
                                : mrPending
                                ? "bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/40"
                                : "bg-amber-500/15 text-amber-500";
                              return (
                                <span title={title} aria-label={title} className={`inline-flex items-center text-[10px] font-bold px-1 rounded ${cls}`}>
                                  MODEL {sym}
                                </span>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() => setDetailStudent(b)}
                              title="View full registration details"
                              className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border bg-secondary/60 text-foreground text-[10px] font-semibold hover:bg-secondary"
                            >
                              <Eye className="w-3 h-3" /> View
                            </button>
                            {canEditStudents && (
                              <button
                                type="button"
                                onClick={() => setWaiverEditFor(b)}
                                title="Mark waivers signed in person"
                                className="ml-1 text-muted-foreground hover:text-foreground inline-flex items-center"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            {canEditStudents && (
                              <button
                                type="button"
                                onClick={() => openEditStudent(b)}
                                title="Edit student information"
                                className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded border border-accent/40 bg-accent/10 text-accent text-[10px] font-semibold hover:bg-accent/20"
                              >
                                <Pencil className="w-3 h-3" /> Edit
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-muted-foreground">{b.phone}</td>
                        <td className="p-3 text-muted-foreground">{b.license_number || "—"}</td>
                        <td className="p-3 text-muted-foreground">{b.date_of_birth || "—"}</td>
                        {showBikeCol && (
                          <td className="p-3 text-muted-foreground">{(b as any).bike_info || "—"}</td>
                        )}
                        {renderCheckpointCell(b, "checkpoint_c1")}
                        {renderCheckpointCell(b, "checkpoint_r1")}
                        {renderCheckpointCell(b, "checkpoint_c2")}
                        {renderCheckpointCell(b, "checkpoint_r2")}
                        {renderCommentCell(b)}
                        {renderScoreCell(b, "ks_score")}
                        {renderScoreCell(b, "ss_score")}
                        {canManageEvaluations && renderResultCell(b)}
                        {selectedScheduleId === "__cancelled_eval__" && canManageEvaluations && (
                          <td className="p-3 text-center">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRestoreToReschedule(b)}
                              title="Move back to Needs Rescheduling"
                            >
                              <RotateCcw className="w-3 h-3 mr-1" /> Restore
                            </Button>
                          </td>
                        )}
                        {view === "active" && selectedScheduleId !== "__cancelled_eval__" && canManageEvaluations && (
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openNoShow(b)}
                                title="Mark as No-Show (move to Needs Rescheduling)"
                                aria-label="Mark as No-Show"
                                className="p-1.5 rounded-full text-muted-foreground hover:text-amber-500 hover:bg-amber-500/10 transition-colors"
                              >
                                <UserX className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRescheduleFor(b);
                                  setRescheduleActive(true);
                                  setRescheduleTargetScheduleId("");
                                  setRescheduleScope("full");
                                  setReschedulePortions({ c1: false, r1: false, c2: false, r2: false });
                                }}
                                title="Reschedule student to another class (no drop)"
                                aria-label="Reschedule student"
                                className="p-1.5 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openDrop(b)}
                                title="Drop student from class (admin/owner only)"
                                aria-label="Drop student"
                                className="p-1.5 rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                              >
                                <UserMinus className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openDeleteStudent(b)}
                                title="Delete student (moves to Archived Students)"
                                aria-label="Delete student"
                                className="p-1.5 rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}



            {/* Retest section on-screen */}
            <div className="mt-6 pt-4 border-t border-border">
              <h3 className="text-md font-bold text-foreground mb-3">RETESTS</h3>
              {retestBookings.length === 0 ? (
                <p className="text-muted-foreground text-sm text-center py-3">No retest students added. Use the "Add Retest Student" button above.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs [&_th]:!p-2 [&_td]:!p-2 [&_.min-w-\[180px\]]:!min-w-[110px]">
                    <thead>
                      <tr className="border-b border-border bg-secondary/50">
                        <th className="text-left p-3 font-medium text-muted-foreground">#</th>
                        <th className="text-left p-3 font-medium text-muted-foreground">First</th>
                        <th className="text-left p-3 font-medium text-muted-foreground">Last</th>
                        <th className="text-left p-3 font-medium text-muted-foreground">Phone</th>
                        <th className="text-left p-3 font-medium text-muted-foreground">ID #</th>
                        <th className="text-left p-3 font-medium text-muted-foreground">DOB</th>
                        {showBikeCol && (
                          <th className="text-left p-3 font-medium text-muted-foreground">Bike</th>
                        )}
                        <th className="text-left p-3 font-medium text-muted-foreground min-w-[180px]">Comments</th>
                        <th className="text-center p-3 font-medium text-muted-foreground">KS</th>
                        <th className="text-center p-3 font-medium text-muted-foreground">SS</th>
                        {canManageEvaluations && (
                          <th className="text-center p-3 font-medium text-muted-foreground">Result</th>
                        )}
                        <th className="text-center p-3 font-medium text-muted-foreground w-10"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {retestBookings.map((b, i) => (
                        <tr key={b.id} className="border-b border-border/50 hover:bg-secondary/30">
                          <td className="p-3 text-muted-foreground">{i + 1}</td>
                          <td className="p-3 font-medium text-foreground uppercase">
                            {b.first_name}
                            {(b as any).preferred_name ? <span className="ml-1 text-muted-foreground normal-case">("{(b as any).preferred_name}")</span> : null}
                          </td>
                          <td className="p-3 font-medium text-foreground uppercase">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span>{b.last_name}</span>
                              {isMinorOnClass(b, selectedSchedule?.date) && (
                                <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/40" title="Student is under 18">
                                  MINOR
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3 text-muted-foreground">{b.phone}</td>
                          <td className="p-3 text-muted-foreground">{b.license_number || "—"}</td>
                          <td className="p-3 text-muted-foreground">{b.date_of_birth || "—"}</td>
                          {showBikeCol && (
                            <td className="p-3 text-muted-foreground">{(b as any).bike_info || "—"}</td>
                          )}
                          {renderCommentCell(b)}
                          {renderScoreCell(b, "ks_score")}
                          {renderScoreCell(b, "ss_score")}
                          {canManageEvaluations && renderResultCell(b)}
                          <td className="p-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button onClick={() => handleRemoveRetest(b.id)} className="text-destructive hover:text-destructive/80">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Emergency contacts (on screen) */}
          <div className="bg-card border border-border rounded-xl overflow-hidden mt-6">
            <div className="px-4 py-3 border-b border-border">
              <h3 className="font-semibold">Emergency Contacts</h3>
              <p className="text-xs text-muted-foreground">Included automatically when you print the roster.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr className="text-left">
                    <th className="px-3 py-2 font-medium">Student</th>
                    <th className="px-3 py-2 font-medium">Student Phone</th>
                    <th className="px-3 py-2 font-medium">Emergency Contact</th>
                    <th className="px-3 py-2 font-medium">Relationship</th>
                    <th className="px-3 py-2 font-medium">Emergency Phone</th>
                    <th className="px-3 py-2 font-medium">Parent/Guardian</th>
                    <th className="px-3 py-2 font-medium">Guardian Phone</th>
                  </tr>
                </thead>
                <tbody>
                  {emergencyContactRows.map((b) => (
                    <tr key={b.id} className="border-t border-border">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{b.last_name}, {b.first_name}</span>
                          {isMinorOnClass(b, selectedSchedule?.date) && (
                            <span className="inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 ring-1 ring-amber-500/40" title="Student is under 18">
                              MINOR
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2">{b.phone || "—"}</td>
                      <td className="px-3 py-2">{(b as any).emergency_contact_name || "—"}</td>
                      <td className="px-3 py-2">{(b as any).emergency_contact_relationship || "—"}</td>
                      <td className="px-3 py-2">{(b as any).emergency_contact_phone || "—"}</td>
                      <td className="px-3 py-2">
                        {(b as any).guardian_name
                          ? `${(b as any).guardian_name}${(b as any).guardian_relationship ? ` (${(b as any).guardian_relationship})` : ""}`
                          : "—"}
                      </td>
                      <td className="px-3 py-2">{(b as any).guardian_phone || "—"}</td>
                    </tr>
                  ))}
                  {emergencyContactRows.length === 0 && (
                    <tr><td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">No students enrolled.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>


          {/* Hidden printable roster */}
          <div className="hidden">
            <div ref={printRef}>
              <table className="roster-table">
                <thead>
                  <tr>
                    <th className="class-info-cell" colSpan={showBikeCol ? 18 : 17}>
                      <div className="title">CLASS ROSTER — {selectedSchedule.location_label}</div>
                      <div className="sub">{selectedSchedule.date} — {selectedSchedule.schedule}</div>
                      {selectedAssignments.length > 0 && (
                        <div className="instructors">
                          Instructors: {selectedAssignments.map(a => `${a.name} (${a.role})`).join(" / ")}
                        </div>
                      )}
                      <div className="count">{regularBookings.length} Student{regularBookings.length !== 1 ? "s" : ""} Enrolled</div>
                    </th>
                  </tr>
                  <tr>
                    <th className="legend-cell" colSpan={showBikeCol ? 18 : 17}>
                      <div className="legend">
                        <span><strong>✓</strong> Done</span>
                        <span><strong>✗</strong> Not done</span>
                        <span><strong>⏳</strong> Guardian pending</span>
                        <span><strong>D</strong> Declined</span>
                      </div>
                    </th>
                  </tr>
                  <tr>
                    <th>#</th>
                    <th>First</th>
                    <th>Last</th>
                    <th className="check-col">Waiver</th>
                    <th className="check-col">Reg</th>
                    <th className="check-col">Model</th>
                    <th className="phone-col">Phone No.</th>
                    <th>ID #</th>
                    <th className="id-verify-col">ID ✓</th>
                    <th>Birthdate</th>
                    {showBikeCol && <th>Bike</th>}
                    <th className="check-col">C1</th>
                    <th className="check-col">R1</th>
                    <th className="check-col">C2</th>
                    <th className="check-col">R2</th>
                    <th className="comment-col">Comments</th>
                    <th className="score-col">KS Score</th>
                    <th className="score-col">SS Score</th>
                  </tr>
                </thead>
                <tbody>
                  {regularBookings.map((b, i) => (
                    <tr key={b.id}>
                      <td>{i + 1}</td>
                      <td style={{ textTransform: "uppercase" }}>
                        {b.first_name}
                        {(b as any).preferred_name ? <span style={{ textTransform: "none", marginLeft: 4, fontWeight: 400 }}>("{(b as any).preferred_name}")</span> : null}
                      </td>
                      <td style={{ textTransform: "uppercase" }}>
                        {b.last_name}
                        {isMinorOnClass(b, selectedSchedule.date) && (
                          <span style={{ fontSize: 9, fontWeight: 700, color: "#d97706", marginLeft: 4, textTransform: "none" }}>(MINOR)</span>
                        )}
                      </td>
                      <td className="center" style={{ fontWeight: 700 }}>
                        {(((b as any).waiver_id && waiverIds.has((b as any).waiver_id)) || waiverEmails.has((b.email || "").toLowerCase())) ? "✓" : "✗"}
                      </td>
                      <td className="center" style={{ fontWeight: 700 }}>
                        {regFormEmails.has((b.email || "").toLowerCase()) ? "✓" : "✗"}
                      </td>
                      <td className="center" style={{ fontWeight: 700 }}>
                        {(() => {
                          const em = (b.email || "").toLowerCase();
                          const mr = modelReleaseByEmail.get(em);
                          const mrPending = pendingGuardianForms.has(`${em}:model_release`);
                          return mr === "signed" ? "✓" : mr === "declined" ? "D" : mrPending ? "⏳" : "✗";
                        })()}
                      </td>
                      <td className="phone-col">{b.phone}</td>
                      <td>{b.license_number || ""}</td>
                      <td className="center"></td>
                      <td>{b.date_of_birth || ""}</td>
                      {showBikeCol && <td style={{ fontSize: 10, whiteSpace: "normal" }}>{(b as any).bike_info || ""}</td>}
                      <td className="center">{(b as any).checkpoint_c1 ? "✓" : ""}</td>
                      <td className="center">{(b as any).checkpoint_r1 ? "✓" : ""}</td>
                      <td className="center">{(b as any).checkpoint_c2 ? "✓" : ""}</td>
                      <td className="center">{(b as any).checkpoint_r2 ? "✓" : ""}</td>
                      <td style={{ fontSize: 10, whiteSpace: "normal" }}>{displayComment(b, selectedSchedule.date)}</td>
                      <td className="center">{(b as any).ks_score || ""}</td>
                      <td className="center">{(b as any).ss_score || ""}</td>
                    </tr>
                  ))}
                  {emptyRosterRows(Math.max(0, 12 - regularBookings.length), regularBookings.length + 1)}
                </tbody>
              </table>

              <div className="section-title">RETESTS</div>
              <table className="roster-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>First</th>
                    <th>Last</th>
                    <th className="phone-col">Phone No.</th>
                    <th>ID #</th>
                    <th className="id-verify-col">ID ✓</th>
                    <th>Birthdate</th>
                    {showBikeCol && <th>Bike</th>}
                    <th>Retake Knowledge?</th>
                    <th>Retake Skills?</th>
                    <th className="comment-col">Comments</th>
                    <th className="score-col">KS Score</th>
                    <th className="score-col">SS Score</th>
                  </tr>
                </thead>
                <tbody>
                  {retestBookings.map((b, i) => (
                    <tr key={b.id}>
                      <td>{i + 1}</td>
                      <td style={{ textTransform: "uppercase" }}>{b.first_name}</td>
                      <td style={{ textTransform: "uppercase" }}>
                        {b.last_name}
                        {isMinorOnClass(b, selectedSchedule.date) && (
                          <span style={{ fontSize: 9, fontWeight: 700, color: "#d97706", marginLeft: 4, textTransform: "none" }}>(MINOR)</span>
                        )}
                      </td>
                      <td className="phone-col">{b.phone}</td>
                      <td>{b.license_number || ""}</td>
                      <td className="center"></td>
                      <td>{b.date_of_birth || ""}</td>
                      {showBikeCol && <td style={{ fontSize: 10, whiteSpace: "normal" }}>{(b as any).bike_info || ""}</td>}
                      <td className="center"></td>
                      <td className="center"></td>
                      <td style={{ fontSize: 10, whiteSpace: "normal" }}>{displayComment(b, selectedSchedule.date)}</td>
                      <td className="center">{(b as any).ks_score || ""}</td>
                      <td className="center">{(b as any).ss_score || ""}</td>
                    </tr>
                  ))}
                  {emptyRetestRows(Math.max(0, 5 - retestBookings.length), retestBookings.length + 1)}
                </tbody>
              </table>

              {/* Emergency contact page — prints on its own page with the roster */}
              <div className="emergency-page">
                <div className="title" style={{ fontSize: 16, fontWeight: 700, textAlign: "center" }}>
                  EMERGENCY CONTACTS — {selectedSchedule.location_label}
                </div>
                <div className="sub" style={{ fontSize: 12, textAlign: "center", color: "#555", marginBottom: 10 }}>
                  {selectedSchedule.date} — {selectedSchedule.schedule}
                </div>
                <table className="roster-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student</th>
                      <th className="phone-col">Student Phone</th>
                      <th>Emergency Contact</th>
                      <th>Relationship</th>
                      <th className="phone-col">Emergency Phone</th>
                      <th>Parent/Guardian (if minor)</th>
                      <th className="phone-col">Guardian Phone</th>
                    </tr>
                  </thead>
                  <tbody>
                    {emergencyContactRows.map((b, i) => (
                      <tr key={b.id}>
                        <td>{i + 1}</td>
                        <td style={{ textTransform: "uppercase" }}>
                          {b.last_name}, {b.first_name}
                          {isMinorOnClass(b, selectedSchedule.date) && (
                            <span style={{ fontSize: 9, fontWeight: 700, color: "#d97706", marginLeft: 4, textTransform: "none" }}>(MINOR)</span>
                          )}
                        </td>
                        <td className="phone-col">{b.phone || ""}</td>
                        <td>{(b as any).emergency_contact_name || ""}</td>
                        <td>{(b as any).emergency_contact_relationship || ""}</td>
                        <td className="phone-col">{(b as any).emergency_contact_phone || ""}</td>
                        <td>
                          {(b as any).guardian_name
                            ? `${(b as any).guardian_name}${(b as any).guardian_relationship ? ` (${(b as any).guardian_relationship})` : ""}`
                            : ""}
                        </td>
                        <td className="phone-col">{(b as any).guardian_phone || ""}</td>
                      </tr>
                    ))}
                    {emergencyContactRows.length === 0 && (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center" }}>No students enrolled.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="office-tracking">
                FOR OFFICE TRACKING: [ ] REMS &nbsp; [ ] DL389 LOG &nbsp; [ ] IRs &nbsp; [ ] C/O LOG
              </div>

            </div>
          </div>
        </>
      )}

      {!selectedScheduleId && !loading && view === "active" && (
        <div className="bg-card border border-border rounded-xl p-12 text-center">
          <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">Select a class above to view its roster.</p>
        </div>
      )}

      {/* Fail-result dialog: can return, retest type, and comment */}
      <Dialog open={!!failDialogBookingId} onOpenChange={open => { if (!open) closeFailDialog(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark as Fail</DialogTitle>
            <DialogDescription>
              Decide whether this student can return. Eligible students move to Pending Retest/Reschedule with a {RETEST_WINDOW_DAYS}-day countdown. Either way the student stays on the class roster. Comments are saved to the student's record.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div>
              <div className="text-sm font-medium text-foreground mb-2">Can this student return?</div>
              <RadioGroup
                value={failCanReturn ?? ""}
                onValueChange={(v) => setFailCanReturn(v as "yes" | "no")}
                className="grid grid-cols-1 gap-2"
              >
                <label className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${failCanReturn === "yes" ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/40"}`}>
                  <RadioGroupItem value="yes" id="fail-return-yes" className="mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold flex items-center gap-2">
                      <RotateCcw className="w-4 h-4 text-primary" /> Yes — can return
                    </div>
                    <div className="text-xs text-muted-foreground">Moves to Pending Retest/Reschedule.</div>
                  </div>
                </label>
                <label className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${failCanReturn === "no" ? "border-destructive bg-destructive/5" : "border-border hover:bg-secondary/40"}`}>
                  <RadioGroupItem value="no" id="fail-return-no" className="mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold flex items-center gap-2">
                      <Archive className="w-4 h-4 text-destructive" /> No — cannot return
                    </div>
                    <div className="text-xs text-muted-foreground">Recorded as a final fail — student stays on the roster.</div>
                  </div>
                </label>
              </RadioGroup>
            </div>

            {failCanReturn === "yes" && (
              <div>
                <div className="text-sm font-medium text-foreground mb-2">Retest type</div>
                <RadioGroup
                  value={failRetestType}
                  onValueChange={(v) => setFailRetestType(v as "skill" | "knowledge" | "both")}
                  className="grid grid-cols-1 gap-2"
                >
                  <label className="flex items-center gap-2 p-2 rounded-md border border-border cursor-pointer hover:bg-secondary/40">
                    <RadioGroupItem value="skill" id="fail-rt-skill" />
                    <span className="text-sm">Skill Retest</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-md border border-border cursor-pointer hover:bg-secondary/40">
                    <RadioGroupItem value="knowledge" id="fail-rt-knowledge" />
                    <span className="text-sm">Knowledge Retest</span>
                  </label>
                  <label className="flex items-center gap-2 p-2 rounded-md border border-border cursor-pointer hover:bg-secondary/40">
                    <RadioGroupItem value="both" id="fail-rt-both" />
                    <span className="text-sm">Skill &amp; Knowledge Retest</span>
                  </label>
                </RadioGroup>
              </div>
            )}

            <div>
              <Label htmlFor="fail-comment" className="text-sm font-medium">
                Comment {failCanReturn === "no" ? "(saved to student record & archive reason)" : "(saved to student record)"}
              </Label>
              <Textarea
                id="fail-comment"
                value={failComment}
                onChange={(e) => setFailComment(e.target.value)}
                placeholder="e.g. Dropped bike during eval — needs more low-speed practice"
                className="mt-1"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={closeFailDialog} disabled={savingFail}>Cancel</Button>
            <Button
              onClick={saveFailDecision}
              disabled={!failCanReturn || savingFail}
              variant={failCanReturn === "no" ? "destructive" : "default"}
            >
              {savingFail ? "Saving..." : failCanReturn === "no" ? "Archive Student" : "Mark Fail & Move"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* No-Show dialog */}
      <Dialog open={!!noShowFor} onOpenChange={open => { if (!open) setNoShowFor(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserX className="w-5 h-5 text-amber-500" /> Mark as No-Show
            </DialogTitle>
            <DialogDescription>
              {noShowFor && (
                <>
                  Flag <span className="font-semibold text-foreground">{noShowFor.first_name} {noShowFor.last_name}</span> as a no-show
                  for one or more parts of this class. They'll be added to the <strong>Needs Rescheduling</strong> list.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-2">Which part(s) did they miss?</div>
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={noShowParts.length === PART_OPTIONS.length}
                    onCheckedChange={v => setNoShowParts(v ? PART_OPTIONS.map(o => o.value) : [])}
                  />
                  <span className="font-semibold">Entire class (all parts)</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-1">
                  {PART_OPTIONS.map(o => (
                    <label key={o.value} className="flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox
                        checked={noShowParts.includes(o.value)}
                        onCheckedChange={v => setNoShowParts(prev =>
                          v ? Array.from(new Set([...prev, o.value])) : prev.filter(p => p !== o.value)
                        )}
                      />
                      {o.label}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Reason (required)</label>
              <Textarea
                value={noShowReason}
                onChange={e => setNoShowReason(e.target.value)}
                placeholder="e.g. Did not show up, no call"
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNoShowFor(null)}>Cancel</Button>
            <Button onClick={submitNoShow} disabled={savingNoShow || noShowParts.length === 0 || !noShowReason.trim()}>
              {savingNoShow ? "Saving…" : "Mark No-Show & Move to Reschedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Drop dialog — admin/owner only */}
      <Dialog open={!!dropFor} onOpenChange={open => { if (!open) setDropFor(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserMinus className="w-5 h-5 text-destructive" /> Drop Student from Class
            </DialogTitle>
            <DialogDescription>
              {dropFor && (
                <>
                  Drop <span className="font-semibold text-foreground">{dropFor.first_name} {dropFor.last_name}</span> from this class.
                  A reason is required and will be saved to their record — visible only to admin and owner accounts.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Reason for dropping *</label>
              <Textarea
                value={dropReason}
                onChange={e => setDropReason(e.target.value)}
                placeholder="e.g. Unsafe riding behavior, refused to follow safety instructions, voluntarily withdrew, etc."
                rows={4}
                autoFocus
              />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-2">Can this student be rescheduled into another class? *</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDropCanReschedule("yes")}
                  className={`text-left p-3 rounded-md border transition-colors ${
                    dropCanReschedule === "yes"
                      ? "border-accent bg-accent/10 text-foreground"
                      : "border-border hover:bg-secondary/40 text-muted-foreground"
                  }`}
                >
                  <div className="font-semibold text-sm flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" /> Yes — reschedule
                  </div>
                  <div className="text-[11px] mt-0.5">Moves them to the Needs Rescheduling list.</div>
                </button>
                <button
                  type="button"
                  onClick={() => setDropCanReschedule("no")}
                  className={`text-left p-3 rounded-md border transition-colors ${
                    dropCanReschedule === "no"
                      ? "border-destructive bg-destructive/10 text-foreground"
                      : "border-border hover:bg-secondary/40 text-muted-foreground"
                  }`}
                >
                  <div className="font-semibold text-sm flex items-center gap-1.5">
                    <X className="w-3.5 h-3.5" /> No — final drop
                  </div>
                  <div className="text-[11px] mt-0.5">Goes to past roster, marked Dropped.</div>
                </button>
              </div>
            </div>
            <div className="text-xs text-muted-foreground bg-secondary/40 border border-border rounded-md p-2">
              This note stays attached to the student's record and is only visible to admin and owner accounts.
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDropFor(null)}>Cancel</Button>
            <Button
              onClick={submitDrop}
              disabled={savingDrop || !dropReason.trim() || dropCanReschedule === null}
              variant="destructive"
            >
              {savingDrop ? "Dropping…" : dropCanReschedule === "yes" ? "Drop & Move to Reschedule" : "Drop Student"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <WaiverStatusEditor
        booking={waiverEditFor}
        open={!!waiverEditFor}
        onOpenChange={(o) => { if (!o) setWaiverEditFor(null); }}
        currentWaiver={waiverEditFor ? (waiverEmails.has((waiverEditFor.email || "").toLowerCase()) || (((waiverEditFor as any).waiver_id) && waiverIds.has((waiverEditFor as any).waiver_id))) : false}
        currentReg={waiverEditFor ? regFormEmails.has((waiverEditFor.email || "").toLowerCase()) : false}
        currentMR={waiverEditFor ? (modelReleaseByEmail.get((waiverEditFor.email || "").toLowerCase()) || "none") : "none"}
        saving={savingWaiverStatus}
        onSave={(flags) => waiverEditFor && handleSaveWaiverStatus(waiverEditFor, flags)}
      />

      <Dialog open={!!editStudentFor} onOpenChange={(o) => { if (!o) setEditStudentFor(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Student Information</DialogTitle>
            <DialogDescription>
              Update this student's roster details. Changes apply to this booking only.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground">First name *</label>
              <Input value={editStudentForm.first_name} onChange={e => setEditStudentForm(f => ({ ...f, first_name: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Last name *</label>
              <Input value={editStudentForm.last_name} onChange={e => setEditStudentForm(f => ({ ...f, last_name: e.target.value }))} />
            </div>
            <div className="col-span-2">
              <label className="text-xs text-muted-foreground">Preferred name</label>
              <Input value={editStudentForm.preferred_name} onChange={e => setEditStudentForm(f => ({ ...f, preferred_name: e.target.value }))} />
            </div>
            <div className="col-span-2">
              <label className="text-xs text-muted-foreground">Email</label>
              <Input type="email" value={editStudentForm.email} onChange={e => setEditStudentForm(f => ({ ...f, email: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Phone</label>
              <Input value={editStudentForm.phone} onChange={e => setEditStudentForm(f => ({ ...f, phone: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Date of birth</label>
              <Input type="date" value={editStudentForm.date_of_birth} onChange={e => setEditStudentForm(f => ({ ...f, date_of_birth: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">License / ID number</label>
              <Input value={editStudentForm.license_number} onChange={e => setEditStudentForm(f => ({ ...f, license_number: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Issuing state</label>
              <Input maxLength={4} value={editStudentForm.issuing_state} onChange={e => setEditStudentForm(f => ({ ...f, issuing_state: e.target.value.toUpperCase() }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditStudentFor(null)} disabled={savingStudent}>Cancel</Button>
            <Button onClick={handleSaveStudentEdit} disabled={savingStudent}>
              {savingStudent ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Full registration details (read-only) — available on every roster, including past */}
      <Dialog open={!!detailStudent} onOpenChange={(o) => { if (!o) setDetailStudent(null); }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Registration Details</DialogTitle>
            <DialogDescription>
              Everything this student entered when they signed up.
            </DialogDescription>
          </DialogHeader>
          {detailStudent && (() => {
            const b = detailStudent as any;
            const Field = ({ label, value }: { label: string; value: string | null | undefined }) => (
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
                <div className="text-sm text-foreground mt-0.5 break-words">{value && value !== "retest@placeholder.com" ? value : "—"}</div>
              </div>
            );
            const address = [b.address, b.city, b.state, b.zip].filter(Boolean).join(", ");
            const discount = b.discount_amount_cents > 0
              ? `$${(b.discount_amount_cents / 100).toFixed(2)}${b.discount_reason ? ` (${b.discount_reason})` : ""}${b.discount_code ? ` — code ${b.discount_code}` : ""}`
              : null;
            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  <Field label="First Name" value={b.first_name} />
                  <Field label="Middle Name" value={b.middle_name} />
                  <Field label="Last Name" value={b.last_name} />
                  <Field label="Preferred Name" value={b.preferred_name} />
                  <Field label="Email" value={b.email} />
                  <Field label="Phone" value={b.phone} />
                  <Field label="Date of Birth" value={b.date_of_birth} />
                  <Field label="Gender" value={b.gender} />
                  <Field label="Referral Source" value={b.referral_source} />
                </div>
                <div className="pt-3 border-t border-border">
                  <Field label="Address" value={address || null} />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-border">
                  <Field label="License / ID #" value={b.license_number} />
                  <Field label="Issuing State" value={b.issuing_state} />
                  <Field label="Issuing Country" value={b.issuing_country} />
                  <Field label="License Expiration" value={b.license_expiration} />
                  <Field label="Motorcycle" value={b.bike_info} />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-border">
                  <Field label="Emergency Contact" value={b.emergency_contact_name} />
                  <Field label="Relationship" value={b.emergency_contact_relationship} />
                  <Field label="Emergency Phone" value={b.emergency_contact_phone} />
                </div>
                {(b.guardian_name || b.guardian_phone || b.guardian_email) && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-border">
                    <Field label="Parent/Guardian" value={b.guardian_name} />
                    <Field label="Relationship" value={b.guardian_relationship} />
                    <Field label="Guardian Phone" value={b.guardian_phone} />
                    <Field label="Guardian Email" value={b.guardian_email} />
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-border">
                  <Field label="Course" value={courseLabels[b.course] || b.course} />
                  <Field label="Location" value={b.location_label} />
                  <Field label="Class Date" value={b.schedule_date} />
                  <Field label="Fee" value={b.fee} />
                  <Field label="Discount" value={discount} />
                  <Field label="Payment Status" value={b.payment_status} />
                  <Field label="Payment Method" value={b.payment_provider} />
                  <Field label="Booking Status" value={b.booking_status} />
                  <Field label="Registered" value={b.created_at ? formatPSTDate(b.created_at) : null} />
                  {b.is_retest && <Field label="Retest" value={b.retest_type ? `Yes — ${b.retest_type}` : "Yes"} />}
                  {b.manually_added && <Field label="Entered By" value="Office (manual entry)" />}
                </div>
                {b.roster_comment && (
                  <div className="pt-3 border-t border-border">
                    <Field label="Roster Comment" value={b.roster_comment} />
                  </div>
                )}
              </div>
            );
          })()}
          <DialogFooter>
            {canEditStudents && detailStudent && (
              <Button variant="outline" onClick={() => { openEditStudent(detailStudent); setDetailStudent(null); }}>
                <Pencil className="w-3 h-3 mr-1" /> Edit
              </Button>
            )}
            <Button variant="ghost" onClick={() => setDetailStudent(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Active-roster Reschedule dialog (moves student in place, no drop) */}
      <Dialog
        open={!!rescheduleFor && rescheduleActive}
        onOpenChange={open => {
          if (!open) {
            setRescheduleFor(null);
            setRescheduleActive(false);
            setRescheduleTargetScheduleId("");
            setRescheduleScope("full");
            setReschedulePortions({ c1: false, r1: false, c2: false, r2: false });
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-primary" /> Reschedule Student
            </DialogTitle>
            <DialogDescription>
              {rescheduleFor && (
                <>
                  Move <span className="font-semibold text-foreground">{rescheduleFor.first_name} {rescheduleFor.last_name}</span> to another upcoming{" "}
                  <span className="font-semibold text-foreground">{courseLabels[rescheduleFor.course] || rescheduleFor.course}</span> class. The student will not be dropped.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          {rescheduleFor && (() => {
            const src = rescheduleFor;
            const todayStr = new Date().toISOString().split("T")[0];
            const candidates = schedules
              .filter(s => s.course === src.course && classEndDate(s.date, s.schedule) >= todayStr && s.id !== src.schedule_id && (src.is_retest || s.spots_available > 0))
              .sort((a, b) => a.date.localeCompare(b.date));
            return (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground block">Choose a class</label>
                  {candidates.length === 0 ? (
                    <div className="bg-muted/50 border border-border rounded-md p-3 text-sm text-muted-foreground">
                      No upcoming {courseLabels[src.course] || src.course} classes with open spots.
                    </div>
                  ) : (
                    <Select value={rescheduleTargetScheduleId} onValueChange={setRescheduleTargetScheduleId}>
                      <SelectTrigger><SelectValue placeholder="Select an available class" /></SelectTrigger>
                      <SelectContent>
                        {candidates.map(s => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.date} • {s.location_label} • {s.spots_available} spot{s.spots_available !== 1 ? "s" : ""} open
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground block">Reason for the move (required)</label>
                  <Textarea
                    value={rescheduleReason}
                    onChange={e => setRescheduleReason(e.target.value)}
                    placeholder="e.g. Work conflict — student asked for a later weekend"
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground block">What are they attending?</label>
                  <RadioGroup value={rescheduleScope} onValueChange={(v) => setRescheduleScope(v as "full" | "partial")}>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value="full" id="a-resch-full" />
                      <Label htmlFor="a-resch-full" className="cursor-pointer text-sm">Full class</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value="partial" id="a-resch-partial" />
                      <Label htmlFor="a-resch-partial" className="cursor-pointer text-sm">Partial — choose portions below</Label>
                    </div>
                  </RadioGroup>
                </div>
                {rescheduleScope === "partial" && (
                  <div className="space-y-2 pl-2 border-l-2 border-border">
                    <label className="text-xs font-medium text-muted-foreground block">Portions</label>
                    <div className="flex flex-wrap gap-4">
                      {(["c1", "r1", "c2", "r2"] as const).map(k => (
                        <div key={k} className="flex items-center gap-2">
                          <Checkbox
                            id={`a-resch-${k}`}
                            checked={reschedulePortions[k]}
                            onCheckedChange={(checked) =>
                              setReschedulePortions(prev => ({ ...prev, [k]: checked === true }))
                            }
                          />
                          <Label htmlFor={`a-resch-${k}`} className="cursor-pointer text-sm uppercase">{k}</Label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setRescheduleFor(null); setRescheduleActive(false); }}>Cancel</Button>
            <Button onClick={handleReschedule} disabled={!rescheduleTargetScheduleId || !rescheduleReason.trim() || rescheduling}>
              {rescheduling ? "Moving…" : "Reschedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete → Archive dialog */}
      <Dialog open={!!deleteFor} onOpenChange={o => { if (!o) { setDeleteFor(null); setDeleteReason(""); setDeleteConfirmed(false); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-destructive" /> Delete Student
            </DialogTitle>
            <DialogDescription>
              {deleteFor && (
                <>
                  Delete <span className="font-semibold text-foreground">{deleteFor.first_name} {deleteFor.last_name}</span> from this roster. The record moves to <span className="font-semibold text-foreground">Archived Students</span> with your comment and cannot be deleted again.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Comment (required)</label>
              <Textarea
                value={deleteReason}
                onChange={e => setDeleteReason(e.target.value)}
                placeholder="Why is this student being deleted?"
                rows={3}
              />
            </div>
            <label className="flex items-start gap-2 text-sm text-foreground cursor-pointer">
              <Checkbox checked={deleteConfirmed} onCheckedChange={c => setDeleteConfirmed(c === true)} />
              <span>I confirm I want to delete this student. This will remove them from the roster and archive the record.</span>
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteFor(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={submitDeleteStudent}
              disabled={savingDelete || !deleteReason.trim() || !deleteConfirmed}
            >
              {savingDelete ? "Deleting…" : "Delete & Archive"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Self drop confirmation */}
      <Dialog open={!!selfDropFor} onOpenChange={o => { if (!o) { setSelfDropFor(null); setSelfDropNote(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm self drop</DialogTitle>
            <DialogDescription>
              {selfDropFor ? `${selfDropFor.first_name} ${selfDropFor.last_name}` : "This student"} will not be marked
              pass or fail. They'll be removed from this roster, their seat reopens immediately, and they'll appear
              under Pending Retest/Reschedule.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Why is the student self-dropping? (required)</Label>
            <Textarea
              value={selfDropNote}
              onChange={e => setSelfDropNote(e.target.value)}
              placeholder="e.g. Not comfortable riding today — wants to come back later"
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setSelfDropFor(null); setSelfDropNote(""); }}>Cancel</Button>
            <Button onClick={submitSelfDrop} disabled={savingSelfDrop || !selfDropNote.trim()}>
              {savingSelfDrop ? "Saving…" : "Confirm self drop"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {sharedDialogs}
    </div>

  );

};

export default ClassRosters;
