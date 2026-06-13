import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ChevronLeft, Download, Pencil, Plus, Trash2, MessageCircle, Award, Music, Brain, Target, Share2, ExternalLink, Sparkles } from "lucide-react";
import { formatINR, monthLabel, currentMonth } from "@/lib/format";
import { toast } from "sonner";
import { StudentForm } from "@/components/StudentForm";
import { downloadReceiptPDF } from "@/lib/pdf";
import { computeDues } from "@/lib/dues";

export const Route = createFileRoute("/students/$id")({
  component: StudentDetail,
  head: () => ({ meta: [{ title: "Student — VIBES STUDIO" }] }),
});

function StudentDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const { data: student, isLoading } = useQuery({
    queryKey: ["student", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("*, families(id, name, discount_type, discount_value)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: bills = [] } = useQuery({
    queryKey: ["student-bills", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("bills")
        .select("*")
        .eq("student_id", id)
        .order("payment_date", { ascending: false });
      return data ?? [];
    },
  });

  const { data: attendanceRecords = [] } = useQuery({
    queryKey: ["student-attendance", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("attendance")
        .select("*")
        .eq("student_id", id)
        .order("class_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: reportCards = [] } = useQuery({
    queryKey: ["student-report-cards", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("report_cards")
        .select("*")
        .eq("student_id", id)
        .order("evaluation_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const addReportCard = useMutation({
    mutationFn: async (newCard: any) => {
      const { error } = await supabase.from("report_cards").insert({
        student_id: id,
        ...newCard,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student-report-cards", id] });
      toast.success("Progress report card recorded successfully!");
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to save progress report card"),
  });

  const delReportCard = useMutation({
    mutationFn: async (cardId: string) => {
      const { error } = await supabase.from("report_cards").delete().eq("id", cardId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student-report-cards", id] });
      toast.success("Report card deleted successfully!");
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to delete report card"),
  });

  const handleShareReportCard = async (card: any) => {
    const reportUrl = `${window.location.origin}/report-cards/${card.id}`;
    const stars = (rating: number) => "🌟".repeat(rating) + "☆".repeat(5 - rating);
    const text =
      `💃 *VIBES STUDIO Progress Report* 🕺\n\n` +
      `Dear Parent/Student,\n` +
      `Here is the latest Choreography Progress & Skills Report for *${student.name}* (${student.batch || "Dance Class"}):\n\n` +
      `📅 *Date:* ${card.evaluation_date}\n` +
      `🏆 *Technique:* ${stars(card.technique)}\n` +
      `🎵 *Musicality:* ${stars(card.musicality)}\n` +
      `🧠 *Choreography Memory:* ${stars(card.memory)}\n` +
      `🎯 *Focus & Discipline:* ${stars(card.focus)}\n\n` +
      `✍️ *Teacher's Remarks:* "${card.comments || "Doing great in class! Keep it up!"}"\n\n` +
      `🔗 *View Full Styled Report Card:* ${reportUrl}\n\n` +
      `Keep dancing! ✨💃\n` +
      `📍 VIBES STUDIO\n` +
      `📞 Contact: 9490267816`;

    try {
      await navigator.clipboard.writeText(text);
      toast.success("Progress Report copied to clipboard!");
    } catch (err) {
      console.error("Clipboard copy failed", err);
    }

    const phone = String(student.phone || "").replace(/\D/g, "");
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
  };

  const delStudent = useMutation({
    mutationFn: async () => {
      await supabase.from("bills").delete().eq("student_id", id);
      const { error } = await supabase.from("students").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success("Student deleted");
      navigate({ to: "/students" });
    },
  });

  const delBill = useMutation({
    mutationFn: async (billId: string) => {
      const { error } = await supabase.from("bills").delete().eq("id", billId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student-bills", id] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success("Bill deleted");
    },
  });

  const { data: families = [] } = useQuery({
    queryKey: ["families"],
    queryFn: async () => {
      const { data, error } = await supabase.from("families").select("*").order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const linkStudentToFamily = useMutation({
    mutationFn: async (familyId: string) => {
      const { error } = await supabase
        .from("students")
        .update({ family_id: familyId || null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student", id] });
      qc.invalidateQueries({ queryKey: ["students"] });
      toast.success("Family link updated successfully!");
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to link family group"),
  });

  if (isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>;
  if (!student) return <div className="p-8 text-muted-foreground">Student not found.</div>;

  const totalPaid = bills.reduce((s: number, b: any) => s + Number(b.amount), 0);
  const dues = computeDues(student as any, bills as any);

  const attendanceStats = useMemo(() => {
    const total = attendanceRecords.length;
    const present = attendanceRecords.filter((r: any) => r.status === "present").length;
    const rate = total > 0 ? Math.round((present / total) * 100) : null;
    return { total, present, rate };
  }, [attendanceRecords]);

  const sendWelcomeMessage = () => {
    const phone = String(student.phone || "").replace(/\D/g, "");
    const text =
      `Dear ${student.name}, a very warm welcome to VIBES STUDIO! 💃🕺\n\n` +
      `Thank you so much for joining our family. We are extremely excited to have you dance with us! 🙏✨\n\n` +
      `📍 Location: https://maps.app.goo.gl/KsSVzf8koTTx4d6UA\n` +
      `📞 Contact: 9490267816\n\n` +
      `Let's get dancing!`;
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
  };

  if (editing) {
    return (
      <div className="space-y-4 max-w-3xl">
        <button onClick={() => setEditing(false)} className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="w-4 h-4" /> Back to profile
        </button>
        <h1 className="text-2xl font-bold">Edit Student</h1>
        <StudentForm initial={student as any} />
      </div>
    );
  }

  const baseFee = Number(student.monthly_fee) || 0;
      let actualFee = baseFee;
      if (student.families) {
        const { discount_type, discount_value } = student.families;
        if (discount_type === "percentage" && discount_value) {
          actualFee = Math.max(0, baseFee * (1 - discount_value / 100));
        } else if (discount_type === "flat" && discount_value) {
          actualFee = Math.max(0, baseFee - discount_value);
        }
      }

      const feeDisplay = student.families && student.families.discount_value > 0
        ? `${formatINR(actualFee)} (Discounted)`
        : formatINR(baseFee);

      return (
        <div className="space-y-4">
          <Link to="/students" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="w-4 h-4" /> Back to students
          </Link>

          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold">{student.name}</h1>
              <div className="text-sm text-muted-foreground">
                {student.batch || "—"} · {student.phone || "no phone"} · joined {student.joining_date}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                onClick={sendWelcomeMessage}
                title="Send Welcome WhatsApp Message"
              >
                <MessageCircle className="w-4 h-4 mr-1" /> Welcome
              </Button>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="w-4 h-4 mr-1" /> Edit
              </Button>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" className="text-destructive">
                    <Trash2 className="w-4 h-4 mr-1" /> Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this student?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will also delete all their bill history. This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => delStudent.mutate()}>Delete</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>

          <div className="grid md:grid-cols-4 gap-4">
            <Stat label="Monthly Fee" value={feeDisplay} />
        <Stat label="Total Paid" value={formatINR(totalPaid)} />
        <Stat
          label={dues.unpaidCount > 0 ? `${dues.unpaidCount} Months Due` : "Up to date"}
          value={dues.unpaidCount > 0 ? formatINR(dues.unpaidAmount) : "✓"}
        />
        <Stat
          label="Attendance Rate"
          value={attendanceStats.rate !== null ? `${attendanceStats.rate}%` : "—"}
        />
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">Profile</h2>
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <Info label="Age" value={student.age ?? "—"} />
          <Info label="Phone" value={student.phone || "—"} />
          <Info label="Dance Style / Batch" value={student.batch || "—"} />
          <Info label="Joining Date" value={student.joining_date} />
          <Info
            label="Class Status"
            value={
              <Badge variant={student.status === "continuing" ? "secondary" : "outline"}>
                {student.status === "continuing" ? "Continuing" : "Stopped"}
              </Badge>
            }
          />
          <Info
            label="Admission Fee"
            value={
              <span className="flex items-center gap-2">
                {formatINR(Number(student.admission_fee))}
                <Badge variant={student.admission_paid ? "default" : "destructive"}>
                  {student.admission_paid ? "Paid" : "Due"}
                </Badge>
              </span>
            }
          />
          <Info
            label="Family / Parent Group"
            value={
              student.families ? (
                <span className="flex items-center gap-2 flex-wrap">
                  <Link to="/families/$id" params={{ id: student.families.id }} className="font-bold text-primary hover:underline">
                    {student.families.name}
                  </Link>
                  <Badge variant="secondary" className="bg-purple-50 text-purple-700 border border-purple-100">
                    {student.families.discount_value > 0
                      ? `${student.families.discount_type === "percentage" ? `${student.families.discount_value}%` : `₹${student.families.discount_value}`} Sibling Disc`
                      : "Linked"}
                  </Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10 h-6 px-1.5 py-0 text-xs"
                    onClick={() => linkStudentToFamily.mutate("")}
                    title="Unlink student from family"
                  >
                    Unlink
                  </Button>
                </span>
              ) : (
                <div className="flex items-center gap-2 max-w-xs">
                  <Select value="" onValueChange={(val) => { if (val && val !== "none") linkStudentToFamily.mutate(val); }}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Link to Family Group..." />
                    </SelectTrigger>
                    <SelectContent>
                      {families.map((f: any) => (
                        <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                      ))}
                      {families.length === 0 && (
                        <SelectItem value="none" disabled>No families created yet</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              )
            }
          />
          <div className="md:col-span-2">
            <div className="text-xs text-muted-foreground mb-1">Notes</div>
            <div className="whitespace-pre-wrap">{student.notes || "—"}</div>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Monthly Status</h2>
          <span className="text-xs text-muted-foreground">From joining to today</span>
        </div>
        {dues.months.length === 0 ? (
          <div className="text-sm text-muted-foreground">No months tracked yet.</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {dues.months.map((m) => (
              <div
                key={m.month}
                className={`rounded-md border p-2 text-sm flex items-center justify-between ${m.paid ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200"
                  }`}
              >
                <span>{monthLabel(m.month)}</span>
                <Badge variant={m.paid ? "default" : "destructive"}>{m.paid ? "Paid" : "Due"}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Recent Attendance Records</h2>
          <span className="text-xs text-muted-foreground">Last class sessions marked</span>
        </div>
        {attendanceRecords.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground text-sm">No attendance records tracked yet.</div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {attendanceRecords.map((rec: any) => (
              <div
                key={rec.id}
                className={`rounded-md border p-2 text-sm flex items-center justify-between ${
                  rec.status === "present" ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200"
                }`}
              >
                <span>{rec.class_date}</span>
                <Badge variant={rec.status === "present" ? "default" : "destructive"}>
                  {rec.status === "present" ? "Present" : "Absent"}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-semibold text-lg flex items-center gap-1.5">
              <Award className="w-5 h-5 text-primary" /> Skills & Progress Report Cards
            </h2>
            <p className="text-xs text-muted-foreground">Track dance metrics and share evaluations with parents</p>
          </div>
          <RecordEvaluationDialog studentId={id} onSave={async (data) => { await addReportCard.mutateAsync(data); }} />
        </div>

        {reportCards.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground border border-dashed rounded-lg">
            <Sparkles className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2 pointer-events-none" />
            <p className="text-sm font-medium">No progress evaluations recorded yet.</p>
            <p className="text-xs text-muted-foreground/75 mt-1">Record their first evaluation to track Technique, Musicality, Memory, and Focus.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Display latest evaluation */}
            {(() => {
              const latest = reportCards[0];
              const scoreStars = (val: number) => "★".repeat(val) + "☆".repeat(5 - val);
              return (
                <div className="bg-muted/20 p-5 rounded-xl border border-border space-y-4">
                  <div className="flex justify-between items-start flex-wrap gap-2">
                    <div>
                      <span className="text-xs font-bold text-primary uppercase tracking-wide">Latest Evaluation</span>
                      <h3 className="text-sm font-semibold text-muted-foreground">{latest.evaluation_date}</h3>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                        onClick={() => handleShareReportCard(latest)}
                      >
                        <MessageCircle className="w-4 h-4 mr-1" /> Share
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        asChild
                      >
                        <Link to="/report-cards/$id" params={{ id: latest.id }} target="_blank">
                          <ExternalLink className="w-4 h-4 mr-1" /> View Link
                        </Link>
                      </Button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4 pt-2">
                    <div className="bg-card p-3 rounded-lg border shadow-sm flex flex-col justify-between">
                      <div className="flex items-center gap-1.5 text-amber-600 mb-1">
                        <Award className="w-4 h-4" />
                        <span className="text-xs font-bold uppercase">Technique</span>
                      </div>
                      <span className="text-sm font-mono font-bold text-amber-500">{scoreStars(latest.technique)}</span>
                    </div>

                    <div className="bg-card p-3 rounded-lg border shadow-sm flex flex-col justify-between">
                      <div className="flex items-center gap-1.5 text-sky-600 mb-1">
                        <Music className="w-4 h-4" />
                        <span className="text-xs font-bold uppercase">Musicality</span>
                      </div>
                      <span className="text-sm font-mono font-bold text-sky-500">{scoreStars(latest.musicality)}</span>
                    </div>

                    <div className="bg-card p-3 rounded-lg border shadow-sm flex flex-col justify-between">
                      <div className="flex items-center gap-1.5 text-purple-600 mb-1">
                        <Brain className="w-4 h-4" />
                        <span className="text-xs font-bold uppercase">Memory</span>
                      </div>
                      <span className="text-sm font-mono font-bold text-purple-500">{scoreStars(latest.memory)}</span>
                    </div>

                    <div className="bg-card p-3 rounded-lg border shadow-sm flex flex-col justify-between">
                      <div className="flex items-center gap-1.5 text-emerald-600 mb-1">
                        <Target className="w-4 h-4" />
                        <span className="text-xs font-bold uppercase">Focus</span>
                      </div>
                      <span className="text-sm font-mono font-bold text-emerald-500">{scoreStars(latest.focus)}</span>
                    </div>
                  </div>

                  {latest.comments && (
                    <div className="border-t pt-3">
                      <span className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Teacher Remarks</span>
                      <p className="text-sm italic text-muted-foreground bg-card p-3 rounded border">"{latest.comments}"</p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Display evaluation history log */}
            {reportCards.length > 1 && (
              <div className="space-y-2 border-t pt-4">
                <h3 className="text-sm font-semibold text-muted-foreground">Evaluation History</h3>
                <div className="divide-y border rounded-lg bg-card overflow-hidden">
                  {reportCards.slice(1).map((card: any) => (
                    <div key={card.id} className="p-3 flex items-center justify-between gap-4 hover:bg-muted/10 transition">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm">{card.evaluation_date}</div>
                        <div className="text-xs text-muted-foreground flex gap-3 mt-0.5">
                          <span>Tech: {card.technique}/5</span>
                          <span>Music: {card.musicality}/5</span>
                          <span>Mem: {card.memory}/5</span>
                          <span>Focus: {card.focus}/5</span>
                        </div>
                        {card.comments && (
                          <div className="text-xs text-muted-foreground italic truncate mt-1">"{card.comments}"</div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Share to WhatsApp"
                          onClick={() => handleShareReportCard(card)}
                        >
                          <MessageCircle className="w-4 h-4 text-emerald-600" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="View Link"
                          asChild
                        >
                          <Link to="/report-cards/$id" params={{ id: card.id }} target="_blank">
                            <ExternalLink className="w-4 h-4" />
                          </Link>
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button size="icon" variant="ghost" title="Delete report card">
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete this report card?</AlertDialogTitle>
                              <AlertDialogDescription>This will delete the student's evaluation for {card.evaluation_date}. This cannot be undone.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => delReportCard.mutate(card.id)}>Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Bill / Payment History</h2>
          <AddBillDialog studentId={id} defaultAmount={Number(student.monthly_fee)} />
        </div>
        {bills.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground text-sm">No payments recorded yet.</div>
        ) : (
          <div className="divide-y">
            {bills.map((b: any) => (
              <div key={b.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="font-medium">{monthLabel(b.bill_month)}</div>
                  <div className="text-xs text-muted-foreground">
                    Paid on {b.payment_date}
                    {b.notes ? ` · ${b.notes}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <Badge variant="outline">{b.payment_mode}</Badge>
                  <div className="font-semibold">{formatINR(Number(b.amount))}</div>
                  <Button
                    size="icon"
                    variant="ghost"
                    title="Download receipt PDF"
                    onClick={() => downloadReceiptPDF({ ...b, students: { name: student.name, batch: student.batch } }, student.name)}
                  >
                    <Download className="w-4 h-4" />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="icon" variant="ghost">
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this bill?</AlertDialogTitle>
                        <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => delBill.mutate(b.id)}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-bold mt-1">{value}</div>
    </Card>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground mb-1">{label}</div>
      <div>{value}</div>
    </div>
  );
}

function AddBillDialog({ studentId, defaultAmount }: { studentId: string; defaultAmount: number }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(defaultAmount || 0);
  const [billMonth, setBillMonth] = useState(currentMonth());
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = useState("Cash");
  const [notes, setNotes] = useState("");

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("bills").insert({
        student_id: studentId,
        bill_month: billMonth,
        amount,
        payment_date: paymentDate,
        payment_mode: paymentMode,
        notes: notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["student-bills", studentId] });
      qc.invalidateQueries({ queryKey: ["bills"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success("Bill added");
      setOpen(false);
      setNotes("");
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to add"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button style={{ background: "var(--gradient-vibes)" }}>
          <Plus className="w-4 h-4 mr-1" /> Add Bill
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Payment</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label className="mb-1.5 block">Bill Month</Label>
            <Input type="month" value={billMonth} onChange={(e) => setBillMonth(e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Amount (₹)</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value || 0))} />
          </div>
          <div>
            <Label className="mb-1.5 block">Payment Date</Label>
            <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
          </div>
          <div className="col-span-2">
            <Label className="mb-1.5 block">Payment Mode</Label>
            <Select value={paymentMode} onValueChange={setPaymentMode}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Cash">Cash</SelectItem>
                <SelectItem value="UPI">UPI</SelectItem>
                <SelectItem value="Card">Card</SelectItem>
                <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <Label className="mb-1.5 block">Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={() => add.mutate()} disabled={add.isPending} style={{ background: "var(--gradient-vibes)" }}>
            {add.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RecordEvaluationDialog({ studentId, onSave }: { studentId: string; onSave: (data: any) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [technique, setTechnique] = useState("4");
  const [musicality, setMusicality] = useState("4");
  const [memory, setMemory] = useState("4");
  const [focus, setFocus] = useState("4");
  const [comments, setComments] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        evaluation_date: date,
        technique: parseInt(technique),
        musicality: parseInt(musicality),
        memory: parseInt(memory),
        focus: parseInt(focus),
        comments: comments.trim() || null,
      });
      setOpen(false);
      setComments("");
    } catch (err: any) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const scoreOptions = [
    { value: "5", label: "5 - Exceptional 🏆" },
    { value: "4", label: "4 - Very Strong 🌟" },
    { value: "3", label: "3 - Good progress 😀" },
    { value: "2", label: "2 - Improving 🙂" },
    { value: "1", label: "1 - Needs practice 😕" },
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button style={{ background: "var(--gradient-vibes)" }}>
          <Plus className="w-4 h-4 mr-1" /> Record Evaluation
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Record Skills Evaluation</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div>
              <Label htmlFor="eval-date" className="mb-1.5 block">Evaluation Date</Label>
              <Input
                id="eval-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="technique" className="mb-1.5 block">Technique</Label>
                <Select value={technique} onValueChange={setTechnique}>
                  <SelectTrigger id="technique">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scoreOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="musicality" className="mb-1.5 block">Musicality</Label>
                <Select value={musicality} onValueChange={setMusicality}>
                  <SelectTrigger id="musicality">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scoreOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="memory" className="mb-1.5 block">Choreo Memory</Label>
                <Select value={memory} onValueChange={setMemory}>
                  <SelectTrigger id="memory">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scoreOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="focus" className="mb-1.5 block">Focus & Discipline</Label>
                <Select value={focus} onValueChange={setFocus}>
                  <SelectTrigger id="focus">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {scoreOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="comments" className="mb-1.5 block">Teacher's Remarks</Label>
              <Textarea
                id="comments"
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="e.g. Rahul showed excellent execution of the hip hop routine. Need to focus more on beat synchronization..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving} style={{ background: "var(--gradient-vibes)" }}>
              {saving ? "Saving..." : "Save Evaluation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}