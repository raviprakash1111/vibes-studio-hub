import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  CheckCircle2,
  XCircle,
  CalendarDays,
  Plus,
  Trash2,
  CalendarCheck,
  CalendarRange,
  Clock,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useActiveTrainers } from "@/hooks/useTrainers";
import { useStudents } from "@/hooks/useStudents";
import { QK } from "@/lib/queryKeys";

export const Route = createFileRoute("/attendance")({
  component: AttendancePage,
  head: () => ({ meta: [{ title: "Attendance & Scheduling — VIBES STUDIO" }] }),
});

const DAYS_OF_WEEK = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function AttendancePage() {
  const qc = useQueryClient();

  // Dialog State
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [newSchedule, setNewSchedule] = useState({
    batch: "",
    day_of_week: "1",
    start_time: "17:00",
    end_time: "18:00",
    trainer_id: "none",
  });

  // Attendance Sheet Filter State
  const [classDate, setClassDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [batchSelect, setBatchSelect] = useState("all");

  // Local Attendance State — buffered before saving
  const [attendanceState, setAttendanceState] = useState<Record<string, "present" | "absent">>({});
  const [isDirty, setIsDirty] = useState(false);

  // ── Queries ─────────────────────────────────────────────────────────────────

  const { data: students = [], isLoading: loadingStudents } = useStudents();

  const { data: schedules = [], isLoading: loadingSchedules } = useQuery({
    queryKey: QK.schedules,
    queryFn: async () => {
      const { data, error } = await supabase.from("schedules").select("*");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: trainers = [] } = useActiveTrainers();

  const trainerMap = useMemo(() => {
    const map = new Map<string, string>();
    trainers.forEach((t: any) => map.set(t.id, t.name));
    return map;
  }, [trainers]);

  const { data: existingAttendance = [], isLoading: loadingAttendance } = useQuery({
    queryKey: QK.attendanceRecords(classDate),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("*")
        .eq("class_date", classDate);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!classDate,
  });

  // ── Derived data ─────────────────────────────────────────────────────────────

  // Extract dynamic batch options from students
  const batchOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s: any) => s.batch && set.add(s.batch));
    return Array.from(set).sort();
  }, [students]);

  // Students visible in the attendance sheet based on current batch filter
  const activeStudentsForBatch = useMemo(() => {
    return students.filter(
      (s: any) => s.status === "continuing" && (batchSelect === "all" || s.batch === batchSelect)
    );
  }, [students, batchSelect]);

  // ── Effects ──────────────────────────────────────────────────────────────────

  // When existing attendance records or the visible student list changes,
  // re-initialise local state (only if not dirty — don't clobber unsaved changes)
  useEffect(() => {
    if (isDirty) return;

    const stateMap: Record<string, "present" | "absent"> = {};
    activeStudentsForBatch.forEach((student: any) => {
      const recorded = existingAttendance.find((rec: any) => rec.student_id === student.id);
      stateMap[student.id] = recorded ? (recorded.status as "present" | "absent") : "present";
    });
    setAttendanceState(stateMap);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingAttendance, activeStudentsForBatch]);

  // Reset dirty flag when date or batch changes (new "session")
  useEffect(() => {
    setIsDirty(false);
  }, [classDate, batchSelect]);

  // ── Mutations ────────────────────────────────────────────────────────────────

  const saveAttendance = useMutation({
    mutationFn: async () => {
      if (activeStudentsForBatch.length === 0) {
        throw new Error("No students in this batch to save attendance for.");
      }

      const records = activeStudentsForBatch.map((s: any) => {
        const existing = existingAttendance.find((rec: any) => rec.student_id === s.id);
        return {
          ...(existing?.id ? { id: existing.id } : {}),
          student_id: s.id,
          batch: s.batch ?? batchSelect,
          class_date: classDate,
          status: attendanceState[s.id] ?? "present",
        };
      });

      const { error } = await supabase.from("attendance").upsert(records);
      if (error) throw error;
    },
    onSuccess: () => {
      setIsDirty(false);
      qc.invalidateQueries({ queryKey: QK.attendanceRecords(classDate) });
      qc.invalidateQueries({ queryKey: ["student-attendance"] });
      toast.success("Attendance saved successfully! ✓");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to save attendance");
    },
  });

  const addSchedule = useMutation({
    mutationFn: async (payload: any) => {
      const { error } = await supabase.from("schedules").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-schedules"] });
      setScheduleOpen(false);
      setNewSchedule({ batch: "", day_of_week: "1", start_time: "17:00", end_time: "18:00", trainer_id: "none" });
      toast.success("Class schedule added");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to add schedule");
    },
  });

  const deleteSchedule = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("schedules").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["attendance-schedules"] });
      toast.success("Schedule deleted");
    },
    onError: (e: any) => {
      toast.error(e.message || "Failed to delete schedule");
    },
  });

  // ── Handlers ─────────────────────────────────────────────────────────────────

  const handleStatusToggle = (studentId: string, status: "present" | "absent") => {
    setAttendanceState((prev) => ({ ...prev, [studentId]: status }));
    setIsDirty(true);
  };

  const handleMarkAll = (status: "present" | "absent") => {
    const stateMap: Record<string, "present" | "absent"> = {};
    activeStudentsForBatch.forEach((s: any) => { stateMap[s.id] = status; });
    setAttendanceState((prev) => ({ ...prev, ...stateMap }));
    setIsDirty(true);
    toast.success(`All marked ${status === "present" ? "Present" : "Absent"} — click Save to apply.`);
  };

  const handleAddScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchedule.batch) {
      toast.error("Please select or enter a batch");
      return;
    }
    addSchedule.mutate({
      batch: newSchedule.batch,
      day_of_week: Number(newSchedule.day_of_week),
      start_time: newSchedule.start_time,
      end_time: newSchedule.end_time,
      trainer_id: newSchedule.trainer_id === "none" || !newSchedule.trainer_id ? null : newSchedule.trainer_id,
    });
  };

  // ── Derived stats ─────────────────────────────────────────────────────────────

  const presentCount = useMemo(
    () => activeStudentsForBatch.filter((s: any) => (attendanceState[s.id] ?? "present") === "present").length,
    [activeStudentsForBatch, attendanceState]
  );
  const absentCount = activeStudentsForBatch.length - presentCount;

  // Group schedules by day of week
  const groupedSchedules = useMemo(() => {
    const daysArr = Array.from({ length: 7 }, (_, idx) => ({
      dayIndex: idx,
      dayName: DAYS_OF_WEEK[idx],
      slots: [] as any[],
    }));

    schedules.forEach((sch: any) => {
      const dayIdx = Number(sch.day_of_week);
      if (dayIdx >= 0 && dayIdx < 7) {
        daysArr[dayIdx].slots.push(sch);
      }
    });

    daysArr.forEach((day) => {
      day.slots.sort((a, b) => a.start_time.localeCompare(b.start_time));
    });

    return daysArr;
  }, [schedules]);

  const isLoadingData = loadingStudents || loadingSchedules || loadingAttendance;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div
        className="rounded-2xl p-6 text-white"
        style={{ background: "var(--gradient-vibes)" }}
      >
        <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
          <CalendarCheck className="w-6 h-6 animate-pulse" /> Class Scheduling &amp; Attendance
        </h1>
        <p className="opacity-90 mt-1">
          Mark student attendance and manage the weekly class scheduler for all dance styles.
        </p>
      </div>

      <Tabs defaultValue="sheets" className="w-full">
        <TabsList className="grid w-full grid-cols-2 mb-6">
          <TabsTrigger value="sheets" className="flex items-center gap-1.5">
            <UserCheck className="w-4 h-4" /> Attendance Sheets
          </TabsTrigger>
          <TabsTrigger value="schedule" className="flex items-center gap-1.5">
            <CalendarRange className="w-4 h-4" /> Weekly Schedule
          </TabsTrigger>
        </TabsList>

        {/* ── Tab 1: Attendance Sheet ─────────────────────────────────────── */}
        <TabsContent value="sheets" className="space-y-4">
          {/* Filter bar */}
          <Card className="p-4 flex flex-col md:flex-row gap-4 items-end">
            <div className="flex-1 space-y-1 w-full">
              <Label htmlFor="date-picker">Class Date</Label>
              <Input
                id="date-picker"
                type="date"
                value={classDate}
                onChange={(e) => setClassDate(e.target.value)}
                className="h-10"
              />
            </div>

            <div className="flex-1 space-y-1 w-full">
              <Label>Select Batch</Label>
              <Select value={batchSelect} onValueChange={setBatchSelect}>
                <SelectTrigger className="w-full h-10"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Batches</SelectItem>
                  {batchOptions.map((b) => (
                    <SelectItem key={b} value={b}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              className="w-full md:w-auto h-10 px-6 cursor-pointer font-medium"
              style={{ background: "var(--gradient-vibes)" }}
              disabled={saveAttendance.isPending || activeStudentsForBatch.length === 0}
              onClick={() => saveAttendance.mutate()}
            >
              {saveAttendance.isPending ? "Saving..." : isDirty ? "💾 Save Attendance*" : "Save Attendance"}
            </Button>
          </Card>

          {/* Stats bar */}
          {activeStudentsForBatch.length > 0 && (
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div className="flex items-center gap-3">
                <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-300 px-3 py-1 text-sm font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                  Present: {presentCount}
                </Badge>
                <Badge className="bg-rose-100 text-rose-800 border border-rose-300 px-3 py-1 text-sm font-semibold">
                  <XCircle className="w-3.5 h-3.5 mr-1.5" />
                  Absent: {absentCount}
                </Badge>
                <Badge className="bg-muted text-muted-foreground border px-3 py-1 text-sm font-semibold">
                  <Users className="w-3.5 h-3.5 mr-1.5" />
                  Total: {activeStudentsForBatch.length}
                </Badge>
              </div>

              {/* Quick bulk action buttons */}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  onClick={() => handleMarkAll("present")}
                >
                  Mark All Present
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs border-rose-300 text-rose-700 hover:bg-rose-50 cursor-pointer"
                  onClick={() => handleMarkAll("absent")}
                >
                  Mark All Absent
                </Button>
              </div>
            </div>
          )}

          {/* Student Sheet List */}
          <Card className="overflow-hidden shadow-sm">
            {isLoadingData ? (
              <div className="p-12 text-center text-muted-foreground">Loading attendance info...</div>
            ) : activeStudentsForBatch.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Users className="w-10 h-10 mx-auto text-muted-foreground/50" />
                <p className="text-muted-foreground font-medium">
                  {batchSelect === "all"
                    ? "No active (continuing) students found."
                    : `No active students in batch "${batchSelect}".`}
                </p>
                <p className="text-xs text-muted-foreground">
                  Check the Students page and ensure their status is set to "Continuing".
                </p>
              </div>
            ) : (
              <div className="divide-y border-b">
                {activeStudentsForBatch.map((s: any, idx: number) => {
                  const status = attendanceState[s.id] ?? "present";
                  return (
                    <div
                      key={s.id}
                      className={`p-4 flex items-center justify-between gap-4 transition-all ${
                        status === "absent" ? "bg-rose-50/40" : "hover:bg-muted/10"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-[11px] font-bold text-muted-foreground flex-shrink-0">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-semibold text-sm">{s.name}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {s.batch} {s.phone ? `· ${s.phone}` : ""}
                          </div>
                        </div>
                      </div>

                      {/* Present / Absent Toggle */}
                      <div className="flex items-center gap-1 bg-muted p-1 rounded-lg flex-shrink-0">
                        <button
                          type="button"
                          className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-all ${
                            status === "present"
                              ? "bg-emerald-600 text-white shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                          onClick={() => handleStatusToggle(s.id, "present")}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Present
                        </button>
                        <button
                          type="button"
                          className={`flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-all ${
                            status === "absent"
                              ? "bg-rose-600 text-white shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                          onClick={() => handleStatusToggle(s.id, "absent")}
                        >
                          <XCircle className="w-3.5 h-3.5" /> Absent
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Footer save reminder */}
            {isDirty && activeStudentsForBatch.length > 0 && (
              <div className="p-3 bg-amber-50 border-t border-amber-200 flex items-center justify-between gap-2">
                <p className="text-xs text-amber-700 font-medium">
                  ⚠️ You have unsaved attendance changes.
                </p>
                <Button
                  size="sm"
                  className="text-xs h-7 px-4 cursor-pointer"
                  style={{ background: "var(--gradient-vibes)" }}
                  disabled={saveAttendance.isPending}
                  onClick={() => saveAttendance.mutate()}
                >
                  {saveAttendance.isPending ? "Saving..." : "Save Now"}
                </Button>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* ── Tab 2: Weekly Class Schedule ─────────────────────────────────── */}
        <TabsContent value="schedule" className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-lg flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-primary" /> Studio Weekly Timetable
            </h2>
            <Button
              size="sm"
              style={{ background: "var(--gradient-vibes)" }}
              onClick={() => {
                setNewSchedule({
                  batch: batchOptions[0] || "",
                  day_of_week: "1",
                  start_time: "17:00",
                  end_time: "18:00",
                  trainer_id: "none",
                });
                setScheduleOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-1.5" /> Add Class Slot
            </Button>
          </div>

          {isLoadingData ? (
            <div className="p-8 text-center text-muted-foreground">Loading schedules...</div>
          ) : (
            <div className="grid md:grid-cols-7 gap-4">
              {groupedSchedules.map((day) => {
                const isToday = day.dayIndex === new Date().getDay();
                return (
                  <Card
                    key={day.dayIndex}
                    className={`p-3 flex flex-col min-h-[200px] border-t-4 transition-all duration-300 ${
                      isToday ? "bg-accent/15 ring-1 ring-primary/20" : ""
                    }`}
                    style={{
                      borderTopColor: isToday
                        ? "var(--vibe-pink)"
                        : day.slots.length > 0
                        ? "var(--vibe-pink)"
                        : "var(--border)",
                    }}
                  >
                    <div className="flex items-center justify-between pb-2 border-b">
                      <span className={`font-bold text-xs uppercase tracking-wider ${isToday ? "text-primary font-extrabold" : "text-muted-foreground"}`}>
                        {day.dayName}
                      </span>
                      {isToday && (
                        <Badge className="text-[9px] px-1 py-0 h-4 bg-primary text-primary-foreground font-semibold uppercase tracking-wider">
                          Today
                        </Badge>
                      )}
                    </div>
                    <div className="flex-1 space-y-2 pt-2">
                      {day.slots.length === 0 ? (
                        <div className="text-[10px] text-muted-foreground italic py-3 text-center">No classes</div>
                      ) : (
                        day.slots.map((slot: any) => (
                          <div
                            key={slot.id}
                            className="p-2 rounded-lg bg-muted/40 border border-border/60 hover:bg-muted transition-all relative group"
                          >
                            <div className="font-semibold text-xs text-foreground truncate pr-4">{slot.batch}</div>
                            {slot.trainer_id && trainerMap.get(slot.trainer_id) && (
                              <div className="text-[10px] text-muted-foreground font-medium truncate mt-0.5">
                                Trainer: {trainerMap.get(slot.trainer_id)}
                              </div>
                            )}
                            <div className="text-[10px] text-muted-foreground flex items-center gap-1 mt-1 font-medium">
                              <Clock className="w-3 h-3" /> {slot.start_time} - {slot.end_time}
                            </div>
                            <button
                              type="button"
                              className="absolute right-1 top-1 p-0.5 rounded hover:bg-destructive/10 text-destructive opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                              onClick={() => {
                                if (confirm("Delete this scheduled class slot?")) {
                                  deleteSchedule.mutate(slot.id);
                                }
                              }}
                              title="Delete slot"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ── Add Schedule Dialog ─────────────────────────────────────────────── */}
      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Weekly Class Slot</DialogTitle>
            <DialogDescription>
              Assign weekly timeslots for registered batches.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddScheduleSubmit} className="space-y-4 pt-2">
            <div className="space-y-1">
              <Label>Class Batch</Label>
              {batchOptions.length > 0 ? (
                <Select
                  value={newSchedule.batch}
                  onValueChange={(v) => setNewSchedule((prev) => ({ ...prev, batch: v }))}
                >
                  <SelectTrigger className="w-full"><SelectValue placeholder="Select batch..." /></SelectTrigger>
                  <SelectContent>
                    {batchOptions.map((b) => (
                      <SelectItem key={b} value={b}>{b}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={newSchedule.batch}
                  onChange={(e) => setNewSchedule((prev) => ({ ...prev, batch: e.target.value }))}
                  placeholder="e.g. Hip Hop - Evening"
                  required
                />
              )}
            </div>

            <div className="space-y-1">
              <Label>Day of the Week</Label>
              <Select
                value={newSchedule.day_of_week}
                onValueChange={(v) => setNewSchedule((prev) => ({ ...prev, day_of_week: v }))}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DAYS_OF_WEEK.map((day, idx) => (
                    <SelectItem key={day} value={String(idx)}>{day}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Assign Trainer</Label>
              <Select
                value={newSchedule.trainer_id}
                onValueChange={(v) => setNewSchedule((prev) => ({ ...prev, trainer_id: v }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select trainer..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No Trainer Assigned</SelectItem>
                  {trainers.map((t: any) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="sched-start">Start Time</Label>
                <Input
                  id="sched-start"
                  type="time"
                  value={newSchedule.start_time}
                  onChange={(e) => setNewSchedule((prev) => ({ ...prev, start_time: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sched-end">End Time</Label>
                <Input
                  id="sched-end"
                  type="time"
                  value={newSchedule.end_time}
                  onChange={(e) => setNewSchedule((prev) => ({ ...prev, end_time: e.target.value }))}
                  required
                />
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setScheduleOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" style={{ background: "var(--gradient-vibes)" }} disabled={addSchedule.isPending}>
                {addSchedule.isPending ? "Adding..." : "Add Class"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
